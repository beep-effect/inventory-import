/**
 * The pieces a file travels in: each row in exactly one piece, in order, and a set of pieces that cannot carry the
 * rows refused before anything is stored.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import type { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { UploadChunk, chunkRows, piecesCarry, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow, maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { CatalogMemoryRef } from "@inventory/catalog-domain/Catalog.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { stagingProblem } from "@inventory/catalog-domain/Staging/Staging.rules"
import { abandonedAfter, chunkProblem, savedRows, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogOverTwin } from "./modelOverTwin.ts"
import { as, dana, elena, marcus, stagedTableOf } from "./support.ts"

describe("pieces", () => {
  it("counts acknowledged rows while other pieces are still in flight", () => {
    expect(savedRows({ chunkSizes: [500, 500, 200], acknowledged: [2, 0, 2, 9] })).toBe(700)
  })

  const rows = A.makeBy(1_201, (i) =>
    StagedRow.make({
      rowNumber: i + 2,
      cells: [StagedCell.make({ text: `SKU-${i}`, shown: O.none() })]
    })
  )

  it.prop(
    "splits any file into pieces of at most 500, in order, losing none, that the server accepts as a whole",
    { count: S.Int.check(S.isBetween({ minimum: 1, maximum: 3_000 })) },
    ({ count }) => {
      const file = A.makeBy(count, (i) =>
        StagedRow.make({
          rowNumber: i + 2,
          cells: [StagedCell.make({ text: `SKU-${i}`, shown: O.none() })]
        })
      )
      const pieces = uploadChunks({ rows: file })
      expect(A.every(pieces, (piece) => A.isReadonlyArrayNonEmpty(piece) && piece.length <= chunkRows)).toBe(true)
      expect(A.flatten(pieces)).toEqual(file)
      expect(piecesCarry({ rowCount: count, chunkCount: pieces.length })).toBe(true)
      const chunks = A.map(pieces, (piece, seq) => ({ seq, rows: piece }))
      const check = (sent: typeof chunks) =>
        chunkProblem({ fileName: "items.csv", rowCount: count, chunkCount: pieces.length, chunks: sent })
      expect(check(chunks)).toEqual(O.none())
      // Any one piece missing: the server says so instead of importing part of the file.
      if (chunks.length > 1) expect(check(A.drop(chunks, 1))).not.toEqual(O.none())
    }
  )

  it("splits 1,201 rows into 500, 500 and 201, and refuses a count of pieces that cannot carry them", () => {
    const pieces = uploadChunks({ rows })
    expect(A.map(pieces, (piece) => piece.length)).toEqual([chunkRows, chunkRows, 201])
    expect(piecesCarry({ rowCount: rows.length, chunkCount: 2 })).toBe(false)
    expect(piecesCarry({ rowCount: rows.length, chunkCount: 0 })).toBe(false)
  })

  it("accepts every piece once and in order, and refuses a missing, repeated or overlapping piece", () => {
    const pieces = A.map(uploadChunks({ rows }), (piece, seq) => ({ seq, rows: piece }))
    const check = (chunks: typeof pieces) =>
      chunkProblem({ fileName: "items.csv", rowCount: rows.length, chunkCount: 3, chunks })
    expect(check(pieces)).toEqual(O.none())
    expect(check(A.take(pieces, 2))).toEqual(
      O.some(
        expect.objectContaining({
          kind: "Incomplete",
          problem: 'Part of "items.csv" did not reach the server.',
          todo: "Choose the file again."
        })
      )
    )
    const [first, second, third] = O.getOrThrow(O.all([A.get(pieces, 0), A.get(pieces, 1), A.get(pieces, 2)]))
    expect(check([first, first, third])).not.toEqual(O.none())
    // The second piece carries rows of the first again: the count adds up, the order does not.
    const overlapping = { seq: 1, rows: A.appendAll(A.takeRight(first.rows, 1), A.dropRight(second.rows, 1)) }
    expect(check([first, overlapping, third])).toEqual(
      O.some(expect.objectContaining({ kind: "Incomplete", problem: 'The rows of "items.csv" arrived out of order.' }))
    )
  })
})

describe("staging bounds", () => {
  const fileName = "bounds.csv"
  it.each([
    { rowCount: 0, columnCount: 1, expected: O.some(fileProblem.noRows({ fileName })) },
    {
      rowCount: 3_001,
      columnCount: 1,
      expected: O.some(fileProblem.tooManyRows({ fileName, rows: 3_001, limit: 3_000 }))
    },
    {
      rowCount: 1,
      columnCount: maxColumns + 1,
      expected: O.some(fileProblem.tooManyColumns({ fileName, columns: maxColumns + 1 }))
    },
    { rowCount: 3_000, columnCount: maxColumns, expected: O.none() }
  ])("checks $rowCount rows and $columnCount columns", ({ rowCount, columnCount, expected }) => {
    expect(stagingProblem({ fileName, rowCount, columnCount })).toEqual(expected)
  })
})

const uploadFile = stagedTableOf({ fileName: "pieces.csv", headings: ["sku"], lines: [{ sku: "original" }] })
const { rows: originalRows, ...uploadHead } = uploadFile
const originalPiece = UploadChunk.make({ seq: 0, rows: originalRows })

layer(Layer.merge(catalogOverTwin, SecureRandom.layerWebCrypto))("upload endpoints", (it) => {
  // Breaks when the begin does not check the rows: a browser that sends without reading would have the file stored.
  it.effect(
    "refuses a file of more rows than one import takes in words, and stores nothing of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadKeyReused | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const ref = yield* CatalogMemoryRef
      const held = yield* Ref.get(ref)
      const begin = (rowCount: number) =>
        imports
          .beginUpload({
            payload: {
              key: UploadKey.make(`rows-${rowCount}`),
              head: UploadHead.make(uploadHead),
              rowCount,
              chunkCount: Math.ceil(rowCount / chunkRows)
            }
          })
          .pipe(as(marcus))
      const refused = yield* begin(3_001)
      assertFailure(refused, fileProblem.tooManyRows({ fileName: uploadHead.fileName, rows: 3_001, limit: 3_000 }))
      const after = yield* Ref.get(ref)
      expect(after.uploads).toEqual(held.uploads)
      yield* Effect.flatMap(begin(3_000), Effect.fromResult)
    })
  )

  // Breaks when only the begin checks the rows: an upload begun under a higher limit would be staged under this one.
  it.effect(
    "refuses to finish an upload of more rows than one import takes, in the words of the begin",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadNotFound | StorageUnavailable | Cause.NoSuchElementError,
      Effect.Services<typeof importsEndpoints> | ImportStore
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const rows = A.makeBy(3_001, (i) =>
        StagedRow.make({ rowNumber: i + 2, cells: [StagedCell.make({ text: `SKU-${i}`, shown: O.none() })] })
      )
      const pieces = uploadChunks({ rows })
      const begun = yield* store.beginUpload(StagedHead.make(uploadHead), marcus, UploadKey.make("begun-before"), {
        rowCount: rows.length,
        chunkCount: pieces.length
      })
      const id = yield* Effect.fromResult(begun)
      const pending = yield* Effect.flatMap(store.findUpload(id, marcus), Effect.fromOption)
      yield* Effect.forEach(pieces, (piece, seq) => store.putChunk(pending, marcus, seq, piece), {
        concurrency: 1,
        discard: true
      })
      const done = yield* imports.finishUpload({ params: { id } }).pipe(as(marcus))
      assertFailure(done, fileProblem.tooManyRows({ fileName: uploadHead.fileName, rows: 3_001, limit: 3_000 }))
    })
  )

  it.effect(
    "refuses a complete sequence of pieces with fewer rows than declared",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadKeyReused | UploadNotFound | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const ref = yield* CatalogMemoryRef
      const start = yield* imports
        .beginUpload({
          payload: {
            key: UploadKey.make("short-upload"),
            head: UploadHead.make(uploadHead),
            rowCount: 2,
            chunkCount: 1
          }
        })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const request = { params: { id: start.id } }
      yield* imports
        .putChunk({ ...request, payload: originalPiece })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const done = yield* imports.finishUpload(request).pipe(as(marcus))
      expect(done).toEqual(Result.fail(fileProblem.Incomplete({ fileName: uploadHead.fileName, how: "Missing" })))
      const open = yield* imports.open().pipe(as(marcus))
      expect(A.some(open.imports, (view) => view.id === start.id)).toBe(false)
      const state = yield* Ref.get(ref)
      expect(A.filter(state.activity, (line) => line.action === "UploadedAFile")).toEqual([])
    })
  )

  it.effect(
    "retries begin, piece and finish with one import and the first accepted piece",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadKeyReused | UploadNotFound | ImportNotFound | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const ref = yield* CatalogMemoryRef
      const payload = {
        key: UploadKey.make("retried-upload"),
        head: UploadHead.make(uploadHead),
        rowCount: 1,
        chunkCount: 1
      }
      const begin = imports.beginUpload({ payload }).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const first = yield* begin
      const retried = yield* begin
      expect(retried).toEqual(first)
      const request = { params: { id: first.id } }
      const changed = stagedTableOf({ fileName: uploadHead.fileName, headings: ["sku"], lines: [{ sku: "changed" }] })
      yield* imports
        .putChunk({ ...request, payload: originalPiece })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      yield* imports
        .putChunk({ ...request, payload: UploadChunk.make({ seq: 0, rows: changed.rows }) })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const finish = imports.finishUpload(request).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect((yield* finish).id).toBe(first.id)
      expect((yield* finish).id).toBe(first.id)
      expect((yield* imports.table(request).pipe(as(marcus))).rows).toEqual(originalRows)
      const state = yield* Ref.get(ref)
      expect(A.filter(state.activity, (line) => line.action === "UploadedAFile")).toHaveLength(1)
    })
  )

  it.effect(
    "only the uploader can change, discard or finish the pending upload",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | FileProblem
      | Forbidden
      | UploadKeyReused
      | UploadNotFound
      | ImportNotFound
      | Result.Result<{ readonly seq: number; readonly rows: number }, FileProblem>
      | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const start = yield* imports
        .beginUpload({
          payload: {
            key: UploadKey.make("owned-upload"),
            head: UploadHead.make(uploadHead),
            rowCount: 1,
            chunkCount: 1
          }
        })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const request = { params: { id: start.id } }
      yield* Effect.forEach(
        [dana, elena],
        Effect.fnUntraced(function* (
          member: Member
        ): Effect.fn.Return<
          void,
          Forbidden | Result.Result<{ readonly seq: number; readonly rows: number }, FileProblem> | StorageUnavailable
        > {
          const refused = yield* imports.putChunk({ ...request, payload: originalPiece }).pipe(as(member), Effect.flip)
          expect(UploadNotFound.is(refused)).toBe(true)
          const discarded = yield* imports.discardUpload(request).pipe(as(member))
          expect(discarded).toEqual(uploadDiscard(false))
        }),
        { concurrency: 1, discard: true }
      )
      yield* imports
        .putChunk({ ...request, payload: originalPiece })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const ref = yield* CatalogMemoryRef
      const before = yield* Ref.get(ref)
      for (const member of [dana, elena]) {
        const refused = yield* imports.finishUpload(request).pipe(as(member), Effect.result)
        expect(Result.isFailure(refused) && UploadNotFound.is(refused.failure)).toBe(true)
        const state = yield* Ref.get(ref)
        expect(state.drafts).toEqual(before.drafts)
        expect(state.activity).toEqual(before.activity)
      }
      yield* imports.finishUpload(request).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect((yield* imports.table(request).pipe(as(marcus))).rows).toEqual(originalRows)
    })
  )
})

layer(Layer.merge(catalogOverTwin, SecureRandom.layerWebCrypto), { buildPerTest: true })("pending uploads", (it) => {
  it.effect(
    "refuses an undeclared piece and still finishes with the declared piece",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadKeyReused | UploadNotFound | ImportNotFound | StorageUnavailable,
      Effect.Services<typeof importsEndpoints>
    > {
      const imports = yield* importsEndpoints
      const start = yield* imports
        .beginUpload({
          payload: { key: UploadKey.make("one-piece"), head: UploadHead.make(uploadHead), rowCount: 1, chunkCount: 1 }
        })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const request = { params: { id: start.id } }
      const refused = yield* imports
        .putChunk({ ...request, payload: UploadChunk.make(Struct.assign(originalPiece, { seq: 1 })) })
        .pipe(as(marcus))
      expect(refused).toEqual(Result.fail(fileProblem.Incomplete({ fileName: uploadHead.fileName, how: "Unsent" })))
      yield* imports
        .putChunk({ ...request, payload: originalPiece })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      yield* imports.finishUpload(request).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect((yield* imports.table(request).pipe(as(marcus))).rows).toEqual(originalRows)
    })
  )

  it.effect(
    "keeps a pending upload through later begins, past the hour too: a begin deletes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | FileProblem
      | Forbidden
      | UploadKeyReused
      | UploadNotFound
      | Result.Result<{ readonly seq: number; readonly rows: number }, FileProblem>
      | StorageUnavailable,
      Effect.Services<typeof importsEndpoints>
    > {
      const imports = yield* importsEndpoints
      type Begun = Effect.Effect<
        Result.Result.Success<Effect.Success<ReturnType<typeof imports.beginUpload>>>,
        | Effect.Error<ReturnType<typeof imports.beginUpload>>
        | Result.Result.Failure<Effect.Success<ReturnType<typeof imports.beginUpload>>>
      >
      const begin: {
        (key: string): (member: Member) => Begun
        (member: Member, key: string): Begun
      } = dual(2, (member: Member, key: string): Begun =>
        imports
          .beginUpload({
            payload: { key: UploadKey.make(key), head: UploadHead.make(uploadHead), rowCount: 1, chunkCount: 1 }
          })
          .pipe(as(member), Effect.flatMap(Effect.fromResult))
      )
      const first = yield* begin(marcus, "first-pending")
      const other = yield* begin(elena, "other-pending")
      type Put = Effect.Effect<
        Effect.Success<ReturnType<typeof imports.putChunk>>,
        Effect.Error<ReturnType<typeof imports.putChunk>>
      >
      const put: {
        (id: typeof first.id): (member: Member) => Put
        (member: Member, id: typeof first.id): Put
      } = dual(2, (member: Member, id: typeof first.id): Put =>
        imports.putChunk({ params: { id }, payload: originalPiece }).pipe(as(member))
      )
      yield* TestClock.adjust(abandonedAfter)
      yield* begin(marcus, "cutoff-pending")
      const atCutoff = yield* put(marcus, first.id).pipe(Effect.flatMap(Effect.fromResult))
      expect(atCutoff).toEqual({ seq: 0, rows: 1 })
      yield* TestClock.adjust("1 millis")
      yield* begin(marcus, "past-cutoff-pending")
      const pastCutoff = yield* put(marcus, first.id).pipe(Effect.flatMap(Effect.fromResult))
      expect(pastCutoff).toEqual({ seq: 0, rows: 1 })
      const stillPending = yield* put(elena, other.id).pipe(Effect.flatMap(Effect.fromResult))
      expect(stillPending).toEqual({ seq: 0, rows: 1 })
    })
  )
})
