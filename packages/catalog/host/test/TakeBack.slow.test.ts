import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { editor, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

layer(stores, { timeout: "60 seconds" })("D1 take-back", (it) => {
  it.effect(
    "restores both links of a replacement chain for the same SKU",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ImportStore | SecureRandom.SecureRandom> {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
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
      const after = yield* store.items(editor.organizationId)
      expect(after).toEqual(before)
      const history = yield* store.history(replacement, editor.organizationId)
      const reversed = A.filter(history, ImportEvent.guards.TakenBack)
      expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[0, 2, 0]])
      const rows = yield* store.outcomes(replacement, editor.organizationId)
      expect(A.map(A.filter(rows, RowOutcome.guards.takenBack), ({ rowNumber }) => rowNumber)).toEqual([2, 3])
    })
  )
})
