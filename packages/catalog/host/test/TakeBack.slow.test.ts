import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { editor, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

layer(stores)("D1 take-back", (it) => {
  it.effect(
    "keeps a reopened replacement-only import and restores both links without a false failure activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const sql = yield* SqlClient.SqlClient
      const original = ItemFields.make({
        sku: "ABC-0010",
        name: "Original shelf",
        description: O.some("Original description"),
        category: "components",
        uom: "EA",
        unitCost: BigDecimal.fromStringUnsafe("2"),
        quantityOnHand: 4,
        reorderPoint: O.none(),
        stocking: active,
        lotTracked: false,
        tags: [],
        firstReceivedOn: O.none(),
        dimensions: O.none(),
        vendors: []
      })
      const initial = yield* startDraft
      const replacement = yield* startDraft
      const itemId = ItemId.make("00000000-0000-4000-8000-000000000010")
      yield* confirm({
        draft: initial,
        itemIds: [itemId],
        rows: [
          PlannedRow.cases.ready.make({
            rowNumber: 2,
            part: 0,
            sku: original.sku,
            name: original.name,
            item: original,
            changes: []
          })
        ]
      })
      const before = yield* store.items(editor.organizationId)
      const old = A.head(before)
      assertTrue(O.isSome(old), "the original item must exist")
      const first = ItemFields.make({
        ...original,
        name: "First replacement",
        quantityOnHand: 8,
        description: O.none()
      })
      const second = ItemFields.make({ ...original, name: "Second replacement", quantityOnHand: 16, lotTracked: true })
      const firstConfirm = yield* confirm({
        draft: replacement,
        itemIds: [],
        rows: [
          PlannedRow.cases.update.make({
            rowNumber: 2,
            part: 0,
            sku: first.sku,
            name: first.name,
            item: first,
            changes: []
          })
        ]
      })
      const firstDraft = yield* store.find(replacement, editor.organizationId)
      assertTrue(O.isSome(firstDraft), "the first replacement draft must exist")
      yield* store.reopen(firstDraft.value, editor)
      const secondConfirm = yield* confirm({
        draft: replacement,
        itemIds: [],
        rows: [
          PlannedRow.cases.update.make({
            rowNumber: 3,
            part: 0,
            sku: second.sku,
            name: second.name,
            item: second,
            changes: []
          })
        ]
      })
      const replaced = yield* store.items(editor.organizationId)
      expect(A.map(replaced, ({ id, name, revision }) => [id, name, revision])).toEqual([
        [itemId, second.name, old.value.revision + 2]
      ])

      const confirmed = yield* store.find(replacement, editor.organizationId)
      assertTrue(O.isSome(confirmed), "the replacement draft must exist")
      yield* store.reopen(confirmed.value, editor)
      const reopened = yield* store.find(replacement, editor.organizationId)
      assertTrue(O.isSome(reopened), "the reopened replacement must exist")
      expect(reopened.value.status).toBe("open")
      const removed = yield* store.remove(reopened.value, editor)
      expect(removed).toBe(false)
      const removalLines = yield* sql`SELECT id FROM activity WHERE organizationId = ${editor.organizationId}
        AND action = 'Removed an import'`
      expect(removalLines).toEqual([])

      const takeBack = yield* random.uuidV4()
      const line = yield* audit("Took back an import")
      const outcome = yield* store.takeBack(
        TakeBackWrite.make({
          draft: replacement,
          fileName: head.fileName,
          takeBack,
          confirms: [firstConfirm, secondConfirm],
          audit: line
        })
      )
      expect(TookBack.guards.tookBack(outcome)).toBe(true)
      const failureLine = yield* audit(failedAction.takeBack)
      const wroteFailure = yield* store.failed(
        FailedWrite.cases.takeBack.make({
          draft: replacement,
          takeBack,
          line: failureLine
        })
      )
      expect(wroteFailure).toBe(false)
      const takeBackLines = yield* sql`SELECT id, action FROM activity WHERE organizationId = ${editor.organizationId}
        AND action IN (${line.action}, ${failureLine.action})`
      expect(takeBackLines).toEqual([{ id: line.id, action: line.action }])
      const after = yield* store.items(editor.organizationId)
      expect(after).toEqual(before)
      const history = yield* store.history(replacement, editor.organizationId)
      const reversed = A.filter(history, ImportEvent.guards.TakenBack)
      expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[0, 2, 0]])
      const rows = yield* store.outcomes(replacement, editor.organizationId)
      expect(A.map(A.filter(rows, RowOutcome.guards.takenBack), ({ rowNumber }) => rowNumber)).toEqual([2, 3])
    })
  )
  it.effect(
    "keeps first-batch attribution and stable tie order for interleaved take-backs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const draft = yield* startDraft
      const first = ConfirmId.make("20000000-0000-4000-8000-000000000001")
      const second = ConfirmId.make("20000000-0000-4000-8000-000000000002")
      const third = ConfirmId.make("20000000-0000-4000-8000-000000000003")
      const fourth = ConfirmId.make("20000000-0000-4000-8000-000000000004")
      const fifth = ConfirmId.make("20000000-0000-4000-8000-000000000005")
      const at = "2026-11-30T12:00:00.000Z"
      const org = editor.organizationId
      const actor = editor.id
      yield* sql`INSERT INTO importBatch
        (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt,
          takeBackId, takenBackById, takenBackByName, takenBackAt, removed, restored, kept)
        VALUES
          (${first}, ${org}, ${draft}, ${actor}, 'First confirmer', ${at}, 'group-a', ${actor}, 'First reverser', ${at}, 1, 2, 3),
          (${second}, ${org}, ${draft}, ${actor}, 'Second confirmer', ${at}, 'group-b', ${actor}, 'Second reverser', ${at}, 4, 5, 6),
          (${third}, ${org}, ${draft}, ${actor}, 'Third confirmer', ${at}, 'group-a', ${actor}, 'Later reverser A', ${at}, 10, 20, 30),
          (${fourth}, ${org}, ${draft}, ${actor}, 'Fourth confirmer', ${at}, 'group-b', ${actor}, 'Later reverser B', ${at}, 40, 50, 60),
          (${fifth}, ${org}, ${draft}, ${actor}, 'Fifth confirmer', ${at}, NULL, NULL, NULL, NULL, 0, 0, 0)`
      const events = yield* store.history(draft, org)
      expect(
        A.map(
          events,
          ImportEvent.match({
            Confirmed: ({ batchId, by }) => [batchId, by],
            TakenBack: ({ batchId, by, removed, restored, kept }) => [batchId, by, removed, restored, kept]
          })
        )
      ).toEqual([
        [first, "First confirmer"],
        [first, "First reverser", 11, 22, 33],
        [second, "Second confirmer"],
        [second, "Second reverser", 44, 55, 66],
        [third, "Third confirmer"],
        [fourth, "Fourth confirmer"],
        [fifth, "Fifth confirmer"]
      ])
    })
  )
})
