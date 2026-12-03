/**
 * D1 pending uploads are visible only to the member who staged them.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import { ActedWrite, DraftWrite, StagedWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { HistoryRow } from "@inventory/catalog-domain/Draft/values/HistoryRow.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { MemberId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { databaseServices, editor } from "./support/database.ts"
import { head } from "./support/imports.ts"

const fixture = DraftStoreD1.pipe(Layer.merge(ImportStoreD1), Layer.provideMerge(databaseServices))
layer(fixture)("D1 draft comparison", (it) => {
  it.effect(
    "returns ordered upload pieces and the full pending file only to its owner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | ImportStore> {
      const drafts = yield* DraftStore
      const imports = yield* ImportStore
      const heading = StagedHead.make({
        ...head,
        columns: [StagedColumn.make({ index: 0, letter: "A", label: "Supplier's private reference" })]
      })
      const first = StagedRow.make({
        rowNumber: 2,
        cells: [StagedCell.make({ text: "Équerre", shown: O.none() })]
      })
      const second = StagedRow.make({
        rowNumber: 3,
        cells: [StagedCell.make({ text: "Fastener", shown: O.none() })]
      })
      const key = UploadKey.make("10000000-0000-4000-8000-000000000008")
      const begun = yield* imports.beginUpload(heading, editor, key, { rowCount: 2, chunkCount: 2 })
      assertTrue(Result.isSuccess(begun), "the fixture upload must start")
      const found = yield* imports.findUpload(begun.success, editor)
      assertTrue(O.isSome(found), "the owner must find the upload")
      const upload = found.value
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
      expect(own.table).toEqual(StagedTable.make({ ...heading, rows: [first, second] }))
      expect(other).toEqual({
        table: { fileName: "", kind: "csv", sheet: O.none(), headerRowNumber: 1, columns: [], rows: [], notes: [] },
        storedItems: [],
        createdIds: [],
        suggestions: []
      })
    })
  )
  it.effect(
    "binds the same UTC timestamp and journal JSON across draft, decision and activity writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      DraftStore | ImportStore | SqlClient.SqlClient
    > {
      const drafts = yield* DraftStore
      const imports = yield* ImportStore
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
      const activity = DraftUploadActivity.make({ by: editor.id, action: "Uploaded a file", detail })
      const start = DraftStart.make({ organizationId, fileName: head.fileName, needsAtStart: 1, activity })
      const decision = DecisionRow.make({
        row,
        decision: decisionFromFlags({ accepted: ["uom"] }),
        by: editor.id,
        holds: 1
      })
      const emptyLists = { decisions: [], history: [], cleared: [], decisionHistory: [], takenBack: [] }
      const before = yield* imports.decisions(importId, organizationId)
      expect(before.saves).toBe(0)
      yield* drafts.write([
        DraftWrite.make({
          ...emptyLists,
          importId,
          place: InputPlace.make({ stream, seq: 1 }),
          at: DraftPlace.make({ change: 0, standing: "open" }),
          kind: StagedWrite.make({ start, fromUpload: false }),
          facts: [first]
        }),
        DraftWrite.make({
          ...emptyLists,
          importId,
          place: InputPlace.make({ stream, seq: 2 }),
          kind: ActedWrite.make({}),
          at: DraftPlace.make({ change: 1, standing: "open" }),
          facts: [second],
          decisions: [decision],
          history: [act]
        })
      ])
      const after = yield* imports.decisions(importId, organizationId)
      expect(after.saves).toBe(0)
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
      const actJson = yield* S.encodeEffect(S.fromJsonString(HistoryRow))(act)
      expect(journal).toEqual([
        { kind: "fact", payload: firstJson },
        { kind: "fact", payload: secondJson },
        { kind: "act", payload: actJson }
      ])
      const facts = yield* drafts.facts(importId)
      expect(facts).toEqual([first, second])
    })
  )
})
