/**
 * The pieces a file travels in: each row in exactly one piece, in order, and a set of pieces that cannot carry the
 * rows refused before anything is stored.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { UnknownValue } from "@beep/schema/Wire"

import type { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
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
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import type { Pieces } from "@inventory/catalog-domain/Staging/Pieces.rules"
import { textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
import { stagingProblem } from "@inventory/catalog-domain/Staging/Staging.rules"
import {
  abandonedAfter,
  chunkProblem,
  fitsStored,
  maxChunkBytes,
  maxChunkChars,
  savedRows,
  uploadChunks
} from "@inventory/catalog-domain/Staging/Upload.rules"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogOverTwin } from "./modelOverTwin.ts"
import { as, dana, elena, marcus, stagedTableOf } from "./support.ts"

// Rows in their wire form, the form a piece is measured and sent in.
const shortRows = (count: number): ReadonlyArray<StagedRow.Encoded> =>
  A.makeBy(count, (i) => ({ rowNumber: i + 2, cells: [{ text: `SKU-${i}` }] }))

/** Rows alike, one after another: how many, and how much text each holds. No row of them is too long to store alone. */
class RowRun extends S.Opaque<RowRun, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Int.check(S.isBetween({ minimum: 1, maximum: 40 })),
    cells: S.Int.check(S.isBetween({ minimum: 1, maximum: 20 })),
    chars: S.Literals([4, 3_000, 32_000]),
    // literal-case: exact cell characters, of one byte and of three
    char: S.Literals(["a", "€"])
  })
) {}
const rowsOf = (runs: ReadonlyArray<RowRun>): ReadonlyArray<StagedRow.Encoded> =>
  A.map(
    A.flatMap(runs, ({ count, cells, chars, char }) =>
      A.makeBy(count, () => A.makeBy(cells, () => ({ text: Str.repeat(chars)(char) })))
    ),
    (cells, i) => ({ rowNumber: i + 2, cells })
  )

const cut = Effect.fnUntraced(function* (
  rows: ReadonlyArray<StagedRow.Encoded>
): Effect.fn.Return<Pieces<StagedRow.Encoded>, S.SchemaError | Cause.NoSuchElementError> {
  const pieces = yield* uploadChunks({ rows })
  return yield* Effect.fromOption(pieces)
})

/** The size of a piece as it is stored, measured on its whole text. */
const storedSize = (rows: ReadonlyArray<StagedRow.Encoded>) =>
  Effect.map(UnknownValue.FromJson.encodeEffect(rows), textSize)

describe("pieces", () => {
  it("counts acknowledged rows while other pieces are still in flight", () => {
    expect(savedRows({ chunkSizes: [500, 500, 200], acknowledged: [2, 0, 2, 9] })).toBe(700)
  })

  const rows = shortRows(1_201)

  // Breaks when rows are cut by 500 alone (a piece too long to store), or when a piece ends before it must.
  it.effect.prop(
    "cuts rows of any length in order, none lost, each piece as full as one stored value and 500 rows allow",
    [Arbitrary.array(Arbitrary.schema(RowRun), { minLength: 1, maxLength: 5 })],
    Effect.fnUntraced(function* ([runs]): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const file = rowsOf(runs)
      const pieces = yield* cut(file)
      expect(A.flatten(pieces)).toEqual(file)
      const sizes = yield* Effect.forEach(pieces, storedSize, { concurrency: 1 })
      expect(A.every(pieces, ({ length }) => Num.between(length, { minimum: 1, maximum: chunkRows }))).toBe(true)
      expect(A.every(sizes, fitsStored)).toBe(true)
      const fuller = A.zipWith(pieces, A.drop(pieces, 1), (piece, next) => A.append(piece, A.headNonEmpty(next)))
      const fullerSizes = yield* Effect.forEach(fuller, storedSize, { concurrency: 1 })
      expect(A.some(A.zip(fuller, fullerSizes), ([piece, size]) => piece.length <= chunkRows && fitsStored(size))).toBe(
        false
      )
      const chunks = A.map(pieces, (piece, seq) => ({ seq, rows: piece }))
      const sent = { fileName: "wide.csv", rowCount: file.length, chunkCount: pieces.length, chunks }
      expect(piecesCarry(sent)).toBe(true)
      expect(chunkProblem(sent)).toEqual(O.none())
    }),
    { arbitrary: { runs: 30 } }
  )

  // Breaks when only the characters are counted: these rows hold half the characters allowed, and too many bytes.
  it.effect(
    "cuts rows of three-byte characters by their bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const file = rowsOf([RowRun.make({ count: 24, cells: 1, chars: 32_000, char: "€" })])
      const whole = yield* storedSize(file)
      expect(whole.chars).toBeLessThan(maxChunkChars)
      expect(whole.bytes).toBeGreaterThan(maxChunkBytes)
      const pieces = yield* cut(file)
      expect(A.map(pieces, ({ length }) => length)).toEqual([20, 4])
    })
  )

  it.effect.each([
    { name: "characters", char: "a", most: maxChunkChars, cells: 46 },
    { name: "bytes", char: "€", most: maxChunkBytes, cells: 20 }
  ] as const)(
    "takes a row that alone holds every one of the $name allowed, and no file with a row of one more",
    Effect.fnUntraced(function* ({ char, most, cells }): Effect.fn.Return<void, S.SchemaError> {
      const short = shortRows(1)
      const long = (last: string) => [
        {
          rowNumber: 3,
          cells: A.append(
            A.makeBy(cells, () => ({ text: Str.repeat(32_000)(char) })),
            { text: last }
          )
        }
      ]
      const { chars, bytes } = yield* storedSize(long(""))
      const filler = Str.repeat(most - (char === "a" ? chars : bytes))("a")
      const exact = yield* uploadChunks({ rows: A.appendAll(short, long(filler)) })
      assertSome(
        O.map(exact, (pieces) => A.map(pieces, ({ length }) => length)),
        [1, 1]
      )
      const over = yield* uploadChunks({ rows: A.appendAll(short, long(`${filler}a`)) })
      assertNone(over)
    })
  )

  it.effect.prop(
    "splits any file of short rows into pieces of at most 500, in order, losing none, that the server accepts as a whole",
    { count: S.Int.check(S.isBetween({ minimum: 1, maximum: 3_000 })) },
    Effect.fnUntraced(function* ({ count }): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const file = shortRows(count)
      const pieces = yield* cut(file)
      expect(pieces).toEqual(A.chunksOf(file, chunkRows))
      expect(piecesCarry({ rowCount: count, chunkCount: pieces.length })).toBe(true)
      const chunks = A.map(pieces, (piece, seq) => ({ seq, rows: piece }))
      const check = (sent: typeof chunks) =>
        chunkProblem({ fileName: "items.csv", rowCount: count, chunkCount: pieces.length, chunks: sent })
      expect(check(chunks)).toEqual(O.none())
      // Any one piece missing: the server says so instead of importing part of the file.
      if (chunks.length > 1) expect(check(A.drop(chunks, 1))).not.toEqual(O.none())
    })
  )

  it.effect(
    "splits 1,201 rows into 500, 500 and 201, and refuses a count of pieces that cannot carry them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const pieces = yield* cut(rows)
      expect(A.map(pieces, (piece) => piece.length)).toEqual([chunkRows, chunkRows, 201])
      expect(piecesCarry({ rowCount: rows.length, chunkCount: 2 })).toBe(false)
      expect(piecesCarry({ rowCount: rows.length, chunkCount: 0 })).toBe(false)
    })
  )

  it("accepts every piece once and in order, and refuses a missing, repeated or overlapping piece", () => {
    const pieces = A.map(A.chunksOf(rows, chunkRows), (piece, seq) => ({ seq, rows: piece }))
    const check = (chunks: ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow.Encoded> }>) =>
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
    { rowCount: 0, columnCount: 1, expected: O.some(fileProblem.noRows({ fileName, sheet: O.none() })) },
    {
      rowCount: 3_001,
      columnCount: 1,
      expected: O.some(fileProblem.tooManyRows({ fileName, sheet: O.none(), rows: 3_001, limit: 3_000 }))
    },
    {
      rowCount: 1,
      columnCount: maxColumns + 1,
      expected: O.some(fileProblem.tooManyColumns({ fileName, sheet: O.none(), columns: maxColumns + 1 }))
    },
    { rowCount: 3_000, columnCount: maxColumns, expected: O.none() }
  ])("checks $rowCount rows and $columnCount columns", ({ rowCount, columnCount, expected }) => {
    expect(stagingProblem({ fileName, rowCount, columnCount })).toEqual(expected)
  })

  // Breaks when the sheet a count is of does not reach the sentence.
  it("names the sheet that is empty, too long or too wide", () => {
    const sheet = O.some("Movements")
    const said = (counts: { readonly rowCount: number; readonly columnCount: number }) =>
      O.map(stagingProblem({ fileName: "stock.xlsx", sheet, ...counts }), ({ problem }) => problem)
    const named = O.some(expect.stringContaining('The sheet "Movements" of "stock.xlsx" has'))
    expect(said({ rowCount: 0, columnCount: 1 })).toEqual(named)
    expect(said({ rowCount: 3_001, columnCount: 1 })).toEqual(named)
    expect(said({ rowCount: 1, columnCount: maxColumns + 1 })).toEqual(named)
  })
})

const uploadFile = stagedTableOf({ fileName: "pieces.csv", headings: ["sku"], lines: [{ sku: "original" }] })
const { rows: originalRows, ...uploadHead } = uploadFile
/** The head of one sheet of a workbook, so that a refusal has a sheet to name. */
const sheetHead = Struct.assign(uploadHead, {
  fileName: "pieces.xlsx",
  kind: "Xlsx" as const,
  sheet: O.some("Movements")
})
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
              head: UploadHead.make(sheetHead),
              rowCount,
              chunkCount: Math.ceil(rowCount / chunkRows)
            }
          })
          .pipe(as(marcus))
      const refused = yield* begin(3_001)
      assertFailure(
        refused,
        fileProblem.tooManyRows({ fileName: sheetHead.fileName, sheet: sheetHead.sheet, rows: 3_001, limit: 3_000 })
      )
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
      const pieces = A.chunksOf(rows, chunkRows)
      const begun = yield* store.beginUpload(StagedHead.make(sheetHead), marcus, UploadKey.make("begun-before"), {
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
      assertFailure(
        done,
        fileProblem.tooManyRows({ fileName: sheetHead.fileName, sheet: sheetHead.sheet, rows: 3_001, limit: 3_000 })
      )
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

/** The rows each staging was given, in order, as the store's read gave them. */
interface StagedRowsSeenShape {
  readonly rows: Ref.Ref<ReadonlyArray<StagedTable["rows"]>>
}

class StagedRowsSeen extends Context.Service<StagedRowsSeen, StagedRowsSeenShape>()(
  "@inventory/catalog-domain/test/Upload.test/StagedRowsSeen"
) {}

const seeingStage = Layer.effectContext(
  Effect.gen(function* () {
    const inner = yield* StageUpload
    const rows = yield* Ref.make<ReadonlyArray<StagedTable["rows"]>>([])
    const stage: StageUploadShape["stage"] = (staging) =>
      Effect.andThen(Ref.update(rows, A.append(staging.table.rows)), inner.stage(staging))
    return Context.make(StageUpload, StageUpload.of({ stage })).pipe(
      Context.add(StagedRowsSeen, StagedRowsSeen.of({ rows }))
    )
  })
)

layer(Layer.merge(Layer.provideMerge(seeingStage, catalogOverTwin), SecureRandom.layerWebCrypto))(
  "the finish of an upload",
  (it) => {
    // Breaks when the finish builds the table with `StagedTable.make`: every row and cell would be in memory twice.
    it.effect(
      "stages the rows the store read, without building them again",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadKeyReused | UploadNotFound | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ImportStore | StagedRowsSeen
      > {
        const imports = yield* importsEndpoints
        const store = yield* ImportStore
        const start = yield* imports
          .beginUpload({
            payload: { key: UploadKey.make("one-copy"), head: UploadHead.make(uploadHead), rowCount: 1, chunkCount: 1 }
          })
          .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
        const request = { params: { id: start.id } }
        yield* imports
          .putChunk({ ...request, payload: originalPiece })
          .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
        const pending = yield* store.findUpload(start.id, marcus)
        const upload = yield* Effect.fromOption(pending).pipe(Effect.orDie)
        const pieces = yield* store.uploadChunks(upload, marcus)
        yield* imports.finishUpload(request).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
        const seen = yield* StagedRowsSeen
        const stagings = yield* Ref.get(seen.rows)
        const staged = A.flatten(stagings)
        const read = A.flatMap(pieces, (piece) => piece.rows)
        expect(staged).toHaveLength(1)
        expect(staged[0]).toBe(read[0])
      })
    )
  }
)
