import { expect, layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { maxChunkChars, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import { MemberId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { stores } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { head } from "./support/imports.ts"
import { uploadAttemptsContract } from "./support/uploadAttemptsContract.ts"

const valueBytes = 2_000_000
const encoder = new TextEncoder()
const longText = Str.repeat(32_000)("a")
const longColumns = A.makeBy(46, (index) => StagedColumn.make({ index, letter: "A", label: longText }))
const longCells = A.makeBy(46, () => StagedCell.make({ text: longText, shown: O.none() }))
const headAt = (last: string) =>
  StagedHead.make(
    Struct.assign(head, {
      fileName: "headings.csv",
      columns: [...longColumns, StagedColumn.make({ index: 46, letter: "A", label: last })]
    })
  )
const rowsAt = (last: string) => [
  StagedRow.make({ rowNumber: 2, cells: [...longCells, StagedCell.make({ text: last, shown: O.none() })] })
]
const encodeRows = S.encodeEffect(StagedRow.pipe(S.Array, S.fromJsonString))

// Twenty cells or headings of 32,000 "€" (a cell holds at most 32,767 characters): 1,920,000 bytes in 640,000
// characters, and a last one that brings the value to the bytes a test asks for.
const euroText = Str.repeat(32_000)("€")
/** Text that brings a value of `usedBytes` bytes to exactly D1's byte limit: "€" (three bytes) then "a". */
const euroFiller = (usedBytes: number) =>
  `${Str.repeat(Math.floor((valueBytes - usedBytes) / 3))("€")}${Str.repeat((valueBytes - usedBytes) % 3)("a")}`
const euroRows = (last: string) => [
  StagedRow.make({
    rowNumber: 2,
    cells: [
      ...A.makeBy(20, () => StagedCell.make({ text: euroText, shown: O.none() })),
      StagedCell.make({ text: last, shown: O.none() })
    ]
  })
]
const euroHead = (last: string) =>
  StagedHead.make(
    Struct.assign(head, {
      fileName: "euro-headings.csv",
      columns: [
        ...A.makeBy(20, (index) => StagedColumn.make({ index, letter: "A", label: euroText })),
        StagedColumn.make({ index: 20, letter: "A", label: last })
      ]
    })
  )

const otherMember = Member.make(
  Struct.assign(editor, { id: MemberId.make("mem_dana"), name: "Dana Whitfield", role: "admin" } as const)
)

layer(stores)("D1 staged uploads", (it) => {
  uploadAttemptsContract(it)

  it.effect(
    "keeps the first upload for a member's key and lets another member use it independently",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const key = UploadKey.make("10000000-0000-4000-8000-000000000005")
      const different = StagedHead.make(
        Struct.assign(head, {
          fileName: "other-headings.csv",
          columns: [StagedColumn.make({ index: 0, letter: "A", label: "Name" })]
        })
      )
      const original = yield* store.beginUpload(head, editor, key, { rowCount: 1, chunkCount: 1 })
      const retry = yield* store.beginUpload(different, editor, key, { rowCount: 2, chunkCount: 2 })
      const other = yield* store.beginUpload(different, otherMember, key, { rowCount: 2, chunkCount: 2 })
      assertTrue(Result.isSuccess(original), "the original upload must start")
      assertTrue(Result.isSuccess(other), "the other member's upload must start")
      assertSuccess(retry, original.success)
      expect(other.success).not.toBe(original.success)
      const stored = yield* sql`SELECT id, headJson, rowCount, chunkCount FROM importUpload
        WHERE organizationId = ${editor.organizationId} AND requestKey = ${key} ORDER BY actorId DESC`
      const originalJson = yield* StagedHeadJson.encodeEffect(head)
      const differentJson = yield* StagedHeadJson.encodeEffect(different)
      expect(stored).toEqual([
        { id: original.success, headJson: originalJson, rowCount: 1, chunkCount: 1 },
        { id: other.success, headJson: differentJson, rowCount: 2, chunkCount: 2 }
      ])
    })
  )

  it.effect(
    "keeps an owner's staged chunk when another member tries to discard its upload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ImportStore> {
      const store = yield* ImportStore
      const begun = yield* store.beginUpload(head, editor, UploadKey.make("10000000-0000-4000-8000-000000000006"), {
        rowCount: 1,
        chunkCount: 1
      })
      assertTrue(Result.isSuccess(begun), "the upload must start")
      const upload = yield* store.findUpload(begun.success, editor)
      assertTrue(O.isSome(upload), "the owner's upload must exist")
      const rows = [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "ABC-123", shown: O.none() })] })]
      const staged = yield* store.putChunk(upload.value, editor, 0, rows)
      const discarded = yield* store.discardUpload(begun.success, otherMember)
      const finished = yield* store.finishUpload(upload.value, editor, 0)
      assertSuccess(staged, undefined)
      expect(discarded).toBe(false)
      expect(finished).toBe(true)
      const draft = yield* store.find(begun.success, editor.organizationId)
      assertTrue(O.isSome(draft), "the finished upload must have a draft")
      const table = yield* store.table(draft.value, editor.organizationId)
      expect(table.rows).toEqual(rows)
    })
  )

  it.effect(
    "stores headings at the character limit and refuses one more without inserting the upload",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const empty = yield* StagedHeadJson.encodeEffect(headAt(""))
      const filler = Str.repeat(maxChunkChars - empty.length)("a")
      const exact = headAt(filler)
      const over = headAt(`${filler}a`)
      const encoded = yield* StagedHeadJson.encodeEffect(exact)
      expect(encoded.length).toBe(maxChunkChars)
      const accepted = yield* store.beginUpload(exact, editor, UploadKey.make("10000000-0000-4000-8000-000000000001"), {
        rowCount: 1,
        chunkCount: 1
      })
      assertTrue(Result.isSuccess(accepted), "headings at the limit must be stored")
      const refused = yield* store.beginUpload(over, editor, UploadKey.make("10000000-0000-4000-8000-000000000002"), {
        rowCount: 1,
        chunkCount: 1
      })
      assertFailure(refused, fileProblem.tooLong({ fileName: over.fileName, sheet: over.sheet, part: "Headings" }))
      const stored = yield* sql`SELECT id, headJson FROM importUpload
      WHERE organizationId = ${editor.organizationId} AND fileName = ${over.fileName}`
      expect(A.map(stored, (row) => row.id)).toEqual([accepted.success])
      expect(A.every(stored, (row) => row.headJson === encoded)).toBe(true)
    })
  )

  it.effect(
    "stores cells at the character limit and refuses one more without counting or persisting it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const begun = yield* store.beginUpload(head, editor, UploadKey.make("10000000-0000-4000-8000-000000000003"), {
        rowCount: 2,
        chunkCount: 2
      })
      assertTrue(Result.isSuccess(begun), "the chunk fixture must start")
      const upload = yield* store.findUpload(begun.success, editor)
      assertTrue(O.isSome(upload), "the chunk fixture must exist")
      const empty = yield* encodeRows(rowsAt(""))
      const filler = Str.repeat(maxChunkChars - empty.length)("a")
      const exact = rowsAt(filler)
      const encoded = yield* encodeRows(exact)
      expect(encoded.length).toBe(maxChunkChars)
      const accepted = yield* store.putChunk(upload.value, editor, 0, exact)
      assertSuccess(accepted, undefined)
      const refused = yield* store.putChunk(upload.value, editor, 1, rowsAt(`${filler}a`))
      assertFailure(refused, fileProblem.tooLong({ fileName: head.fileName, sheet: O.none(), part: "Cells" }))
      const chunks = yield* sql`SELECT seq, rowCount, length(rowsJson) AS chars FROM importUploadChunk
      WHERE organizationId = ${editor.organizationId} AND uploadId = ${upload.value.id}`
      expect(chunks).toEqual([{ seq: 0, rowCount: 1, chars: maxChunkChars }])
    })
  )

  // Breaks when rows are cut by 500 alone: 500 of these pass the characters of one stored value.
  it.effect(
    "stores a file of 200 filled columns in uneven pieces and reads every row back in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | StorageUnavailable | FileProblem | Cause.NoSuchElementError,
      ImportStore
    > {
      const store = yield* ImportStore
      const rows = A.makeBy(1_100, (index) =>
        StagedRow.make({
          rowNumber: index + 2,
          cells: A.makeBy(200, (column) => StagedCell.make({ text: `${1_000 + index + column}`, shown: O.none() }))
        })
      )
      const wire = yield* S.encodeEffect(StagedRow.Collection)(rows)
      const cut = yield* uploadChunks({ rows: wire })
      const pieces = yield* Effect.fromOption(cut)
      expect(A.every(pieces, (piece) => piece.length < 500)).toBe(true)
      const begun = yield* store.beginUpload(head, editor, UploadKey.make("10000000-0000-4000-8000-000000000021"), {
        rowCount: rows.length,
        chunkCount: pieces.length
      })
      const id = yield* Effect.fromResult(begun)
      const upload = yield* store.findUpload(id, editor).pipe(Effect.flatMap(Effect.fromOption))
      yield* Effect.forEach(
        pieces,
        Effect.fnUntraced(function* (piece, seq): Effect.fn.Return<
          void,
          S.SchemaError | StorageUnavailable | FileProblem
        > {
          const decoded = yield* S.decodeEffect(StagedRow.Collection)(piece)
          yield* Effect.flatMap(store.putChunk(upload, editor, seq, decoded), Effect.fromResult)
        }),
        { concurrency: 1, discard: true }
      )
      const stored = yield* store.uploadChunks(upload, editor)
      expect(A.map(stored, (chunk) => chunk.rows.length)).toEqual(A.map(pieces, (piece) => piece.length))
      const finished = yield* store.finishUpload(upload, editor, 0)
      expect(finished).toBe(true)
      const draft = yield* store.find(id, editor.organizationId).pipe(Effect.flatMap(Effect.fromOption))
      const table = yield* store.table(draft, editor.organizationId)
      expect(table.rows).toEqual(rows)
    })
  )

  // D1 holds at most 2,000,000 bytes of UTF-8 in a value. A "€" is one character and three bytes, so a piece of them
  // stays far under the character limit and still passes D1's: that piece is the person's sentence, not a 500.
  it.effect(
    "stores cells at D1's byte limit and refuses one byte more with the sentence, under the character limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable | FileProblem | Cause.NoSuchElementError,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const begun = yield* store.beginUpload(head, editor, UploadKey.make("10000000-0000-4000-8000-000000000011"), {
        rowCount: 2,
        chunkCount: 2
      })
      const id = yield* Effect.fromResult(begun)
      const upload = yield* store.findUpload(id, editor).pipe(Effect.flatMap(Effect.fromOption))
      const empty = yield* encodeRows(euroRows(""))
      const exact = euroRows(euroFiller(encoder.encode(empty).byteLength))
      const encoded = yield* encodeRows(exact)
      expect(encoder.encode(encoded).byteLength).toBe(valueBytes)
      expect(encoded.length).toBeLessThan(maxChunkChars)
      const accepted = yield* store.putChunk(upload, editor, 0, exact)
      assertSuccess(accepted, undefined)
      const over = euroRows(`${euroFiller(encoder.encode(empty).byteLength)}a`)
      expect((yield* encodeRows(over)).length).toBeLessThan(maxChunkChars)
      const refused = yield* store.putChunk(upload, editor, 1, over)
      assertFailure(refused, fileProblem.tooLong({ fileName: head.fileName, sheet: O.none(), part: "Cells" }))
      const chunks = yield* sql`SELECT seq FROM importUploadChunk
      WHERE organizationId = ${editor.organizationId} AND uploadId = ${upload.id}`
      expect(chunks).toEqual([{ seq: 0 }])
    })
  )

  it.effect(
    "stores headings at D1's byte limit and refuses one byte more with the sentence, under the character limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable | FileProblem,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const empty = yield* StagedHeadJson.encodeEffect(euroHead(""))
      const exact = euroHead(euroFiller(encoder.encode(empty).byteLength))
      const encoded = yield* StagedHeadJson.encodeEffect(exact)
      expect(encoder.encode(encoded).byteLength).toBe(valueBytes)
      expect(encoded.length).toBeLessThan(maxChunkChars)
      const accepted = yield* store.beginUpload(exact, editor, UploadKey.make("10000000-0000-4000-8000-000000000012"), {
        rowCount: 1,
        chunkCount: 1
      })
      const acceptedId = yield* Effect.fromResult(accepted)
      const over = euroHead(`${euroFiller(encoder.encode(empty).byteLength)}a`)
      const refused = yield* store.beginUpload(over, editor, UploadKey.make("10000000-0000-4000-8000-000000000013"), {
        rowCount: 1,
        chunkCount: 1
      })
      assertFailure(refused, fileProblem.tooLong({ fileName: over.fileName, sheet: over.sheet, part: "Headings" }))
      const stored = yield* sql`SELECT id FROM importUpload
      WHERE organizationId = ${editor.organizationId} AND fileName = ${over.fileName}`
      expect(A.map(stored, (row) => row.id)).toEqual([acceptedId])
    })
  )

  it.effect(
    "keeps the first valid copy of a sequence and records one upload activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ImportStore | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const file = StagedHead.make(Struct.assign(head, { fileName: "retry.csv" }))
      const begun = yield* store.beginUpload(file, editor, UploadKey.make("10000000-0000-4000-8000-000000000004"), {
        rowCount: 1,
        chunkCount: 1
      })
      assertTrue(Result.isSuccess(begun), "the retry fixture must start")
      const upload = yield* store.findUpload(begun.success, editor)
      assertTrue(O.isSome(upload), "the retry fixture must exist")
      const first = [
        StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: 'Métrique "α"', shown: O.none() })] })
      ]
      const retry = [
        StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "second copy", shown: O.none() })] })
      ]
      const firstWrite = yield* store.putChunk(upload.value, editor, 0, first)
      const secondWrite = yield* store.putChunk(upload.value, editor, 0, retry)
      assertSuccess(firstWrite, undefined)
      assertSuccess(secondWrite, undefined)
      const finished = yield* store.finishUpload(upload.value, editor, 0)
      expect(finished).toBe(true)
      const draft = yield* store.find(begun.success, editor.organizationId)
      assertTrue(O.isSome(draft), "the finished upload must have a draft")
      const table = yield* store.table(draft.value, editor.organizationId)
      expect([table.rows, draft.value.rowCount]).toEqual([first, 1])
      const encoded = yield* encodeRows(first)
      const chunks = yield* sql`SELECT rowsJson FROM importChunk WHERE organizationId = ${editor.organizationId}
      AND importId = ${draft.value.id}`
      expect(chunks).toEqual([{ rowsJson: encoded }])
      const activity = yield* sql`SELECT detail FROM activity WHERE organizationId = ${editor.organizationId}
      AND action = 'Uploaded' AND json_extract(fact, '$.fileName') = 'retry.csv'`
      expect(activity).toHaveLength(1)
    })
  )
})
