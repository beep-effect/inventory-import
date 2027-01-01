/**
 * D1 pending uploads are visible only to the member who staged them.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow, maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { reviewDraft } from "@inventory/catalog-domain/Draft/DraftReview.rules"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { DraftActivity } from "@inventory/catalog-domain/Draft/values/DraftActivity.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import {
  ActedWrite,
  DraftWrite,
  RemovedWrite,
  StagedWrite
} from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { HistoryRow } from "@inventory/catalog-domain/Draft/values/HistoryRow.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { storedPageOf } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
import { ActionNotice } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { CellMarker } from "@inventory/catalog-domain/Review/values/ReviewTable.value"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { MemberId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { databaseServices } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { head } from "./support/imports.ts"

/** The columns of a file with a second column of codes, which a person may choose for the SKU. */
const labels = ["sku", "Alt code", "name", "category", "uom", "unit_cost", "quantity_on_hand"] as const
const cellOf = (text: string) => StagedCell.make({ text, shown: O.none() })
const namingRow = (input: { readonly rowNumber: number; readonly sku: StagedCell; readonly alt: string }) =>
  StagedRow.make({
    rowNumber: input.rowNumber,
    cells: [input.sku, ...A.map([input.alt, "Oak Crate", "packaging", "EA", "99.00", "10"], (text) => cellOf(text))]
  })
const namingRows = [
  namingRow({ rowNumber: 2, sku: cellOf("AAA-0001"), alt: "BBB-0001" }),
  // A number with a format of its own: the person sees FMT-0123, and the review reads what they see.
  namingRow({ rowNumber: 3, sku: StagedCell.make({ text: "123", shown: O.some("FMT-0123") }), alt: "" }),
  namingRow({ rowNumber: 4, sku: cellOf("NEW-0004"), alt: "" }),
  namingRow({ rowNumber: 5, sku: cellOf("OWN-0005"), alt: "" })
]

/** An upload the editor has begun, with none of its pieces sent. */
const begunUpload = Effect.fnUntraced(function* (input: {
  readonly heading: StagedHead
  readonly key: UploadKey
  readonly rowCount: number
  readonly chunkCount: number
}): Effect.fn.Return<Upload, StorageUnavailable, ImportStore> {
  const imports = yield* ImportStore
  const { heading, key, rowCount, chunkCount } = input
  const begun = yield* imports.beginUpload(heading, editor, key, { rowCount, chunkCount })
  assertTrue(Result.isSuccess(begun), "the fixture upload must start")
  const found = yield* imports.findUpload(begun.success, editor)
  assertTrue(O.isSome(found), "the owner must find the upload")
  return found.value
})

/** The file sent up by the editor, its staging not projected yet. */
const namingUpload = Effect.gen(function* () {
  const imports = yield* ImportStore
  const heading = StagedHead.make(
    Struct.assign(head, {
      columns: A.map(labels, (label, index) =>
        StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
      )
    })
  )
  const key = UploadKey.make("10000000-0000-4000-8000-000000000021")
  const upload = yield* begunUpload({ heading, key, rowCount: namingRows.length, chunkCount: 1 })
  const put = yield* imports.putChunk(upload, editor, 0, namingRows)
  assertSuccess(put, undefined)
  return upload.id
})

/** The items stored when the review is read: OWN-0005 by the import itself, the others by an earlier one. */
const storeItems = Effect.fnUntraced(function* (
  importId: ImportId
): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, ItemRowStore> {
  const rows = yield* ItemRowStore
  const earlier = ImportId.make("10000000-0000-4000-8000-000000000022")
  const writes = yield* Effect.forEach(
    ["AAA-0001", "BBB-0001", "FMT-0123", "TYP-0001", "UNR-0001", "OWN-0005"],
    Effect.fnUntraced(function* (sku): Effect.fn.Return<ItemRowWrite, S.SchemaError> {
      const fields = yield* encodeFields({
        sku,
        name: "Oak Crate",
        description: null,
        category: "Packaging",
        uom: "EA",
        unitCost: "12.50",
        quantityOnHand: 10,
        reorderPoint: null,
        stocking: { kind: "Active" },
        lotTracked: false,
        tags: [],
        firstReceivedOn: null,
        dimensions: null,
        vendors: []
      })
      const item = `${editor.organizationId}/${sku}`
      return ItemRowWrite.cases.Created.make({
        place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
        row: ItemRow.make({
          item,
          organizationId: editor.organizationId,
          createdBy: editor.id,
          importId: sku === "OWN-0005" ? importId : earlier,
          confirm: "confirm-1",
          row: 5,
          part: 0,
          fields,
          version: "v1"
        }),
        at: DateTime.makeUnsafe("2026-11-29T12:00:00Z")
      })
    }),
    { concurrency: 1 }
  )
  yield* rows.write(writes, editor.organizationId)
})

/**
 * Every review a press can be made on here: the SKU read from its own column or the second one, a code typed in row 4
 * that is new, stored under a cell or stored elsewhere, and each answer for the items already there.
 */
const pressesOf = (file: O.Option<StagedTable>) => {
  const table = O.getOrThrow(file)
  const matched = (input: { readonly matching: number; readonly column: ReadonlyArray<number> }) =>
    DraftFact.cases.Matched.make({
      matching: input.matching,
      change: input.matching,
      columns: O.getOrThrow(
        ColumnsText.encodeOption(
          fieldColumnsOf(
            matchColumns({
              table,
              choices: A.map(input.column, (index) =>
                MappingChoice.make({ field: "sku", column: O.some(index), by: "Person", at: 1 })
              )
            })
          )
        )
      )
    })
  const staged = matched({ matching: 0, column: [] })
  return A.flatMap([[staged], [staged, matched({ matching: 1, column: [1] })]], (facts) =>
    A.flatMap([{}, { sku: "TYP-0001" }, { sku: "aaa-0001" }, { sku: "NEW-0009" }], (edits) =>
      A.map(["Undecided", "Keep", "Replace"] as const, (stored) => ({
        facts,
        written: DraftRead.make({
          decisions: A.map(namingRows, ({ rowNumber }) =>
            DecisionRow.make({
              row: RowId.make(`row-${rowNumber}`),
              decision: RowDecision.fromFlags(rowNumber === 4 ? { edits } : { stored }),
              by: editor.id,
              holds: 1
            })
          ),
          takenBack: [],
          place: DraftPlace.make({ change: 2, standing: "Open" }),
          start: O.none()
        })
      }))
    )
  )
}

const encodeFields = S.encodeEffect(S.fromJsonString(S.toEncoded(ItemFields)))

const fixture = DraftStoreD1.pipe(
  Layer.merge(ImportStoreD1),
  Layer.merge(ItemRowStoreD1),
  Layer.provideMerge(databaseServices)
)
layer(fixture)("D1 draft comparison", (it) => {
  it.effect(
    "returns ordered upload pieces and the full pending file only to its owner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | ImportStore> {
      const drafts = yield* DraftStore
      const imports = yield* ImportStore
      const heading = StagedHead.make(
        Struct.assign(head, {
          columns: [StagedColumn.make({ index: 0, letter: "A", label: "Supplier's private reference" })]
        })
      )
      const first = StagedRow.make({
        rowNumber: 2,
        cells: [StagedCell.make({ text: "Équerre", shown: O.none() })]
      })
      const second = StagedRow.make({
        rowNumber: 3,
        cells: [StagedCell.make({ text: "Fastener", shown: O.none() })]
      })
      const key = UploadKey.make("10000000-0000-4000-8000-000000000008")
      const upload = yield* begunUpload({ heading, key, rowCount: 2, chunkCount: 2 })
      const laterPiece = yield* imports.putChunk(upload, editor, 1, [second])
      const earlierPiece = yield* imports.putChunk(upload, editor, 0, [first])
      assertSuccess(laterPiece, undefined)
      assertSuccess(earlierPiece, undefined)
      const pieces = yield* imports.uploadChunks(upload, editor)
      expect(pieces).toEqual([
        { seq: 0, rows: [first] },
        { seq: 1, rows: [second] }
      ])

      const organizationId = editor.organizationId
      const own = yield* drafts.compared({ importId: upload.id, staging: O.some({ organizationId, by: editor.id }) })
      const other = yield* drafts.compared({
        importId: upload.id,
        staging: O.some({ organizationId, by: MemberId.make("mem_dana") })
      })
      expect(O.map(own.table, ({ rows }) => A.map(rows, (row) => [row.rowNumber, ...row.cells]))).toEqual(
        O.some([
          [2, CellMarker.Enum.Filled],
          [3, CellMarker.Enum.Filled]
        ])
      )
      const full = yield* drafts.comparedInFull({
        importId: upload.id,
        staging: O.some({ organizationId, by: editor.id })
      })
      expect(full.table).toEqual(O.some(StagedTable.make(Struct.assign(heading, { rows: [first, second] }))))
      expect(other).toEqual({
        table: O.none(),
        storedItems: [],
        versioned: [],
        takenKeys: [],
        createdIds: [],
        suggestions: []
      })
    })
  )
  // Breaks when a read takes the stored rows without `StagedRow`'s checks: the table is made from them as they are.
  it.effect.each([
    ["a row numbered 0", `[{"rowNumber":0,"cells":[{"text":"A-1"}]}]`],
    [
      "one cell too many",
      `[{"rowNumber":2,"cells":[${A.join(
        A.makeBy(maxColumns + 1, () => `{"text":""}`),
        ","
      )}]}]`
    ],
    ["a cell past 32,767 characters", `[{"rowNumber":2,"cells":[{"text":"${Str.repeat(32_768)("a")}"}]}]`],
    ["a cell without its text", `[{"rowNumber":2,"cells":[{"shown":"A-1"}]}]`]
  ] as const)(
    "refuses a stored piece with %s, in the upload and in the import",
    Effect.fnUntraced(function* ([, rowsJson]): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable | Cause.NoSuchElementError,
      DraftStore | ImportStore | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const drafts = yield* DraftStore
      const imports = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const sql = yield* SqlClient.SqlClient
      const organizationId = editor.organizationId
      const key = yield* random.uuidV4()
      const upload = yield* begunUpload({ heading: head, key: UploadKey.make(key), rowCount: 1, chunkCount: 1 })
      const good = StagedRow.make({ rowNumber: 2, cells: [cellOf("A-1")] })
      const put = yield* imports.putChunk(upload, editor, 0, [good])
      assertSuccess(put, undefined)
      const pending = drafts.compared({
        importId: upload.id,
        staging: O.some({ organizationId, by: editor.id })
      })
      const read = yield* pending
      expect(O.map(read.table, (table) => table.rows)).toEqual(O.some([good]))

      yield* sql`UPDATE importUploadChunk SET rowsJson = ${rowsJson} WHERE uploadId = ${upload.id}`
      const ownSchema = (step: string) => `${step}: its request or the stored rows failed their own Schema`
      const pieces = yield* imports.uploadChunks(upload, editor).pipe(Effect.catchDefect(Effect.succeed))
      expect(pieces).toMatchObject({ message: ownSchema("Imports.uploadChunks") })
      const compared = yield* pending.pipe(Effect.catchDefect(Effect.succeed))
      expect(compared).toBeInstanceOf(Error)

      const finished = yield* imports.finishUpload(upload, editor, 0)
      expect(finished).toBe(true)
      const found = yield* imports.find(upload.id, organizationId)
      const draft = yield* Effect.fromOption(found)
      const table = yield* imports.table(draft, organizationId).pipe(Effect.catchDefect(Effect.succeed))
      expect(table).toMatchObject({ message: ownSchema("Imports.table") })
      const json = yield* imports.tableJson(draft, organizationId).pipe(Effect.catchDefect(Effect.succeed))
      expect(json).toMatchObject({ message: ownSchema("Imports.tableJson") })
    })
  )
  it.effect(
    "binds the same UTC timestamp and journal JSON across draft, decision and activity writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      DraftStore | SqlClient.SqlClient
    > {
      const drafts = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const at = "2026-11-30T12:00:00.123Z"
      yield* DateTime.makeUnsafe(at).pipe(DateTime.toEpochMillis, TestClock.setTime)
      const organizationId = editor.organizationId
      const importId = ImportId.make("10000000-0000-4000-8000-000000000009")
      const stream = `Import/${importId}`
      const row = RowId.make("row-2")
      const first = DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: "[]" })
      const second = DraftFact.cases.Counted.make({ group: false, change: 1, redoes: O.none() })
      const detail = "Fixture draft timestamp"
      const act = HistoryRow.make({
        change: 1,
        step: "own",
        row,
        label: "Accept UOM",
        holds: O.some(1),
        by: editor.id,
        actor: editor.id,
        flags: '{"accepted":["uom"]}',
        madeOn: 0
      })
      const notice = O.some(ActionNotice.cases.ActionAccepted.make({ count: 1 }))
      const recorded = DraftFact.cases.Own.make(Struct.assign(act, { act: act.change, redoes: O.none(), notice }))
      const entry = DecisionStep.cases.Row.make({
        row,
        change: act.change,
        step: act.step,
        flags: act.flags,
        label: act.label,
        notice,
        inForce: true,
        undone: false,
        undoneAt: 0,
        redo: false
      })
      const activity = DraftUploadActivity.make({ by: editor.id, action: "UploadedAFile", detail })
      const start = DraftStart.make({ organizationId, fileName: head.fileName, needsAtStart: 1, activity })
      const decision = DecisionRow.make({
        row,
        decision: RowDecision.fromFlags({ accepted: ["uom"] }),
        by: editor.id,
        holds: 1
      })
      const emptyLists = { decisions: [], history: [], cleared: [], decisionHistory: O.some([]), takenBack: [] }
      yield* drafts.write([
        DraftWrite.make({
          ...emptyLists,
          importId,
          place: InputPlace.make({ stream, seq: 1 }),
          at: DraftPlace.make({ change: 0, standing: "Open" }),
          kind: StagedWrite.make({ start, fromUpload: false }),
          facts: [first]
        }),
        DraftWrite.make({
          ...emptyLists,
          importId,
          place: InputPlace.make({ stream, seq: 2 }),
          kind: ActedWrite.make({}),
          at: DraftPlace.make({ change: 1, standing: "Open" }),
          facts: [second, recorded],
          decisions: [decision],
          history: [act],
          decisionHistory: O.some([DecisionHistory.make({ by: editor.id, entry, under: O.none() })])
        })
      ])
      const read = yield* drafts.read(importId)
      expect(read.start).toEqual(O.some(start))
      expect(read.decisions).toEqual([decision])
      const timestamps = yield* sql`SELECT d.createdAt AS draft, r.updatedAt AS decision, a.createdAt AS activity
        FROM importDraft d JOIN importDecision r ON r.organizationId = d.organizationId AND r.importId = d.id
        JOIN activity a ON a.organizationId = d.organizationId AND a.detail = ${detail}
        WHERE d.organizationId = ${organizationId} AND d.id = ${importId}`
      expect(timestamps).toEqual([{ draft: at, decision: at, activity: at }])
      const journal = yield* sql`SELECT kind, payload FROM importDraftFact
        WHERE organizationId = ${organizationId} AND importId = ${importId} ORDER BY rowid`
      const firstJson = yield* S.encodeEffect(S.fromJsonString(DraftFact))(first)
      const secondJson = yield* S.encodeEffect(S.fromJsonString(DraftFact))(second)
      const recordedJson = yield* S.encodeEffect(S.fromJsonString(DraftFact))(recorded)
      const actJson = yield* S.encodeEffect(S.fromJsonString(HistoryRow))(act)
      expect(journal).toEqual([
        { kind: "Fact", payload: firstJson },
        { kind: "Fact", payload: secondJson },
        { kind: "Fact", payload: recordedJson },
        { kind: "Act", payload: actJson }
      ])
      const facts = yield* drafts.facts(importId)
      expect(facts).toEqual([first, second, recorded])
      const steps = yield* drafts.mySteps(importId, editor.id, 2, 10)
      expect(steps).toEqual([entry])
    })
  )
  it.effect(
    "writes, clears and takes back more rows than one piece holds, each under its own maker, and once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      DraftStore | SqlClient.SqlClient
    > {
      const drafts = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const organizationId = editor.organizationId
      const importId = ImportId.make("10000000-0000-4000-8000-000000000010")
      const stream = `Import/${importId}`
      // Two more than a piece holds: each list is cut in two, the rows cleared too, which are all but the first. Every
      // row has four digits, so their order as text is the file's.
      const rows = A.makeBy(chunkRows + 2, (n) => RowId.make(`row-${1000 + n}`))
      const decisions = A.map(rows, (row, n) =>
        DecisionRow.make({
          row,
          decision: RowDecision.fromFlags(n % 2 === 0 ? { out: true } : { edits: { name: `Équerre "${n}"` } }),
          by: n % 2 === 0 ? editor.id : "mem_dana",
          holds: n + 1
        })
      )
      // Handed in the reverse of their rows' order, which is the order they must be read back in.
      const takenBack = A.map(A.reverse(rows), (rowId) =>
        TakenBack.make({ rowId, field: "unitCost", kind: "Accept", matching: 1, group: O.none() })
      )
      const activity = DraftUploadActivity.make({ by: editor.id, action: "UploadedAFile", detail: "Fixture pieces" })
      const start = DraftStart.make({ organizationId, fileName: head.fileName, needsAtStart: 0, activity })
      const emptyLists = {
        decisions: [],
        history: [],
        cleared: [],
        decisionHistory: O.some([]),
        takenBack: [],
        facts: []
      }
      const acted = { ...emptyLists, importId, kind: ActedWrite.make({}) }
      const decided = DraftWrite.make({
        ...acted,
        place: InputPlace.make({ stream, seq: 2 }),
        at: DraftPlace.make({ change: 1, standing: "Open" }),
        decisions
      })
      const cleared = DraftWrite.make({
        ...acted,
        place: InputPlace.make({ stream, seq: 3 }),
        at: DraftPlace.make({ change: 2, standing: "Open" }),
        cleared: A.drop(rows, 1),
        takenBack
      })
      yield* drafts.write([
        DraftWrite.make({
          ...emptyLists,
          importId,
          place: InputPlace.make({ stream, seq: 1 }),
          at: DraftPlace.make({ change: 0, standing: "Open" }),
          kind: StagedWrite.make({ start, fromUpload: false })
        }),
        decided
      ])
      const byRow = A.sort(Order.mapInput(Order.String, (one: DecisionRow) => one.row))
      const written = yield* drafts.read(importId)
      expect(byRow(written.decisions)).toEqual(decisions)
      // Each row is named from the member record of whoever decided it.
      const names = yield* sql`SELECT decidedById, decidedByName, COUNT(*) AS n FROM importDecision
        WHERE organizationId = ${organizationId} AND importId = ${importId}
        GROUP BY decidedById, decidedByName ORDER BY decidedById`
      expect(names).toEqual([
        { decidedById: "mem_dana", decidedByName: "Dana Whitfield", n: chunkRows / 2 + 1 },
        { decidedById: "mem_marcus", decidedByName: "Marcus Oyelaran", n: chunkRows / 2 + 1 }
      ])

      yield* drafts.write([cleared])
      const after = yield* drafts.read(importId)
      expect(after.decisions).toEqual(A.take(decisions, 1))
      expect(after.takenBack).toEqual(takenBack)
      // Handed again, neither write does anything: the rows cleared since do not come back.
      yield* drafts.write([decided, cleared])
      const again = yield* drafts.read(importId)
      expect(again).toEqual(after)
    })
  )
  it.effect(
    "writes one call whole or not at all, a history longer than a piece in its order, and names what is not written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore> {
      const drafts = yield* DraftStore
      const organizationId = editor.organizationId
      const importId = ImportId.make("10000000-0000-4000-8000-000000000011")
      const at = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
      const ofGroup = InputPlace.make({ stream: `Group/${importId}/g1`, seq: 1 })
      const activity = DraftUploadActivity.make({ by: editor.id, action: "UploadedAFile", detail: "Fixture backlog" })
      const start = DraftStart.make({ organizationId, fileName: head.fileName, needsAtStart: 0, activity })
      const steps = A.makeBy(chunkRows + 2, (n) =>
        DecisionStep.cases.Row.make({
          row: RowId.make(`row-${n + 2}`),
          change: n + 1,
          step: `leave-out-${n + 1}`,
          flags: '{"out":true}',
          label: `Équerre "${n}"`,
          inForce: true,
          undone: false,
          undoneAt: 0,
          redo: false
        })
      )
      const historyBy = (by: string) =>
        O.some(A.map(steps, (entry) => DecisionHistory.make({ by, entry, under: O.none() })))
      const row = RowId.make("row-2")
      const decided = DecisionRow.make({
        row,
        decision: RowDecision.fromFlags({ out: true }),
        by: editor.id,
        holds: 1
      })
      const acted = (seq: number) => ({
        importId,
        kind: ActedWrite.make({}),
        place: at(seq),
        at: DraftPlace.make({ change: seq - 1, standing: "Open" }),
        facts: [],
        decisions: [decided],
        cleared: [],
        history: [],
        takenBack: []
      })
      const places = [at(1), at(2), at(3), at(4), ofGroup]
      const unread = yield* drafts.unwritten({ importId, places })
      expect(unread).toEqual(places)
      yield* drafts.write([
        DraftWrite.make({
          ...acted(1),
          decisions: [],
          kind: StagedWrite.make({ start, fromUpload: false }),
          decisionHistory: O.none()
        }),
        DraftWrite.make({ ...acted(2), decisionHistory: historyBy(editor.id) })
      ])
      const read = yield* drafts.mySteps(importId, editor.id, Infinity, Infinity)
      expect(read).toEqual(A.reverse(steps))
      const left = yield* drafts.unwritten({ importId, places })
      expect(left).toHaveLength(3)
      expect(left).toEqual(expect.arrayContaining([at(3), at(4), ofGroup]))
      // The second write names a member nobody has, which D1 refuses: the first, sound by itself, is not made either.
      const refused = yield* drafts
        .write([
          DraftWrite.make({ ...acted(3), decisions: [], cleared: [row], decisionHistory: O.none() }),
          DraftWrite.make({ ...acted(4), decisionHistory: historyBy("mem_nobody") })
        ])
        .pipe(Effect.flip, Effect.orDie)
      expect(refused).toEqual(StorageUnavailable.make({ during: "Write" }))
      const after = yield* drafts.read(importId)
      expect(after.decisions).toEqual([decided])
      expect(after.place.change).toBe(1)
      const still = yield* drafts.unwritten({ importId, places })
      expect(still).toHaveLength(3)
      // A write that brings no history leaves the one there.
      yield* drafts.write([DraftWrite.make({ ...acted(3), decisionHistory: O.none() })])
      const kept = yield* drafts.mySteps(importId, editor.id, Infinity, Infinity)
      expect(kept).toHaveLength(steps.length)
    })
  )
  it.effect(
    "only marks a group's rows that come after the import's removal, in the removal's call and in a later one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      DraftStore | SqlClient.SqlClient
    > {
      const drafts = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const organizationId = editor.organizationId
      const importId = ImportId.make("10000000-0000-4000-8000-000000000013")
      const activity = DraftUploadActivity.make({ by: editor.id, action: "UploadedAFile", detail: "Fixture removed" })
      const start = DraftStart.make({ organizationId, fileName: head.fileName, needsAtStart: 0, activity })
      const row = RowId.make("row-2")
      const act = HistoryRow.make({
        change: 1,
        step: "after",
        row,
        label: "Leave out",
        holds: O.some(1),
        by: editor.id,
        actor: editor.id,
        flags: '{"out":true}',
        madeOn: 0
      })
      const entry = DecisionStep.cases.Row.make({
        row,
        change: 1,
        step: "after",
        flags: '{"out":true}',
        label: "Leave out",
        inForce: true,
        undone: false,
        undoneAt: 0,
        redo: false
      })
      const ofImport = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
      const ofGroup = (id: string) => InputPlace.make({ stream: `Group/${importId}/${id}`, seq: 1 })
      const write = {
        importId,
        facts: [],
        decisions: [],
        cleared: [],
        history: [],
        takenBack: [],
        decisionHistory: O.none(),
        at: DraftPlace.make({ change: 1, standing: "Removed" })
      }
      const late = (id: string) =>
        DraftWrite.make({
          ...write,
          place: ofGroup(id),
          kind: ActedWrite.make({}),
          facts: [DraftFact.cases.Counted.make({ group: true, change: 1, redoes: O.none() })],
          decisions: [
            DecisionRow.make({ row, decision: RowDecision.fromFlags({ out: true }), by: editor.id, holds: 1 })
          ],
          history: [act],
          takenBack: [TakenBack.make({ rowId: row, field: "unitCost", kind: "Accept", matching: 1, group: O.none() })],
          decisionHistory: O.some([DecisionHistory.make({ by: editor.id, entry, under: O.none() })])
        })
      yield* drafts.write([
        DraftWrite.make({ ...write, place: ofImport(1), kind: StagedWrite.make({ start, fromUpload: false }) }),
        DraftWrite.make({
          ...write,
          place: ofImport(2),
          kind: RemovedWrite.make({
            activity: DraftActivity.make({ by: editor.id, action: "RemovedAnImport", detail: "Fixture removal" })
          })
        }),
        late("same-call")
      ])
      yield* drafts.write([late("later-call")])
      const places = [ofImport(1), ofImport(2), ofGroup("same-call"), ofGroup("later-call")]
      const left = yield* drafts.unwritten({ importId, places })
      expect(left).toEqual([])
      const kept = yield* sql`SELECT
        (SELECT COUNT(*) FROM importDraft WHERE id = ${importId}) AS drafts,
        (SELECT COUNT(*) FROM importDraftFact WHERE importId = ${importId}) AS facts,
        (SELECT COUNT(*) FROM importDecision WHERE importId = ${importId}) AS decisions,
        (SELECT COUNT(*) FROM importDecisionHistory WHERE importId = ${importId}) AS steps,
        (SELECT COUNT(*) FROM importDraftTakenBack WHERE importId = ${importId}) AS parts`
      expect(kept).toEqual([{ drafts: 0, facts: 0, decisions: 0, steps: 0, parts: 0 }])
    })
  )
  it.effect(
    "answers items and keys a review, its plan and its digest read as all the items, and pages that hold each once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | StorageUnavailable,
      DraftStore | ImportStore | ItemRowStore
    > {
      const drafts = yield* DraftStore
      const imports = yield* ImportStore
      const { organizationId } = editor
      const importId = yield* namingUpload
      yield* storeItems(importId)
      const mine = { importId, staging: O.some({ organizationId, by: editor.id }) }
      const full = yield* drafts.comparedInFull(mine)
      const presses = pressesOf(full.table)
      // The staging is not projected, so no matching is stored: the presses' own are named.
      const matchings = A.map(
        A.filter(
          A.flatMap(presses, ({ facts }) => facts),
          DraftFact.guards.Matched
        ),
        (fact) => fact.columns
      )
      const given = yield* drafts.compared({ ...mine, matchings })
      // Under a cell of any column, a code shown as FMT-0123 and the import's own item among them; the others by key.
      expect(A.sort(A.map(given.storedItems, skuKey), Order.String)).toEqual([
        "AAA-0001",
        "BBB-0001",
        "FMT-0123",
        "OWN-0005"
      ])
      expect(given.takenKeys).toEqual(["TYP-0001", "UNR-0001"])
      expect(given.createdIds).toEqual(["row-5"])

      const all = yield* imports.items(organizationId)
      const whole = {
        ...full,
        storedItems: A.map(all, fieldsOf),
        versioned: A.map(all, (stored) => VersionedItem.make({ stored, version: O.none() })),
        takenKeys: []
      }
      yield* Effect.forEach(
        presses,
        Effect.fnUntraced(function* (press): Effect.fn.Return<void> {
          const [asGiven, asWhole] = A.map([given, whole], (compared) => ({
            compared,
            reviewed: reviewDraft({ ...press, compared })
          }))
          assertDefined(asGiven)
          assertDefined(asWhole)
          expect(asGiven.reviewed).toEqual(asWhole.reviewed)
          const digests = yield* Effect.forEach(
            [asGiven, asWhole],
            ({ compared, reviewed }) =>
              digestOf(
                confirmPicture({
                  rows: reviewed.current.rows,
                  storedItems: A.map(compared.versioned, ({ stored }) => stored)
                })
              ),
            { concurrency: 1 }
          )
          expect(A.dedupe(digests)).toHaveLength(1)
        }),
        { concurrency: 1, discard: true }
      )

      const named = yield* drafts.itemsNamed(mine)
      assertSome(
        O.map(named, () => "a file"),
        "a file"
      )
      const pageAfter = (after: O.Option<string>) =>
        storedPageOf({ ...O.getOrThrow(named), after, bytes: 1_000_000, take: 3, atOnce: 2 })
      const first = yield* pageAfter(O.none())
      const second = yield* pageAfter(first.itemsAfter)
      expect(second.itemsAfter).toEqual(O.none())
      expect([...A.map([...first.items, ...second.items], skuKey), ...given.takenKeys]).toEqual(
        A.sort(A.map(all, skuKey), Order.String)
      )
      // Another member's pending file is no file, which is not a file that names nothing.
      const other = { importId, staging: O.some({ organizationId, by: MemberId.make("mem_dana") }) }
      const theirs = yield* drafts.itemsNamed(other)
      expect(theirs).toEqual(O.none())
    })
  )
})
