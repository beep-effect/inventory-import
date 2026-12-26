import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active, discontinued } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogFixtures } from "./support/catalogTables.ts"
import { editor, formerItems, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

const original = ItemFields.make({
  sku: "ABC-0010",
  name: "Original shelf",
  description: O.some("Original description"),
  category: "Components",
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

/** The items a former confirm and take-back wrote: the memory's own, and D1's former table. */
type ItemsHeld<R> = Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable, R>

/** Everything the store holds of a take-back: the items, and the import's own status, history and outcomes. */
const heldOf = Effect.fnUntraced(function* <R>({
  draft,
  items
}: {
  readonly draft: ImportId
  readonly items: ItemsHeld<R>
}): Effect.fn.Return<
  {
    readonly items: ReadonlyArray<StoredItem>
    readonly draft: Effect.Success<ReturnType<ImportStoreShape["find"]>>
    readonly history: Effect.Success<ReturnType<ImportStoreShape["history"]>>
    readonly outcomes: Effect.Success<ReturnType<ImportStoreShape["outcomes"]>>
  },
  StorageUnavailable,
  ImportStore | R
> {
  const store = yield* ImportStore
  return yield* Effect.all(
    {
      items,
      draft: store.find(draft, editor.organizationId),
      history: store.history(draft, editor.organizationId),
      outcomes: store.outcomes(draft, editor.organizationId)
    },
    { concurrency: 1 }
  )
})

/** The take-back `write` sent once more after it landed: it finds nothing in force, and changes nothing that is held. */
const expectNothingAgain = Effect.fnUntraced(function* <R>({
  items,
  write
}: {
  readonly items: ItemsHeld<R>
  readonly write: TakeBackWrite
}): Effect.fn.Return<void, StorageUnavailable, ImportStore | R> {
  const store = yield* ImportStore
  const held = yield* heldOf({ draft: write.draft, items })
  const again = yield* store.takeBack(write)
  expect(TookBack.guards.NothingInForce(again)).toBe(true)
  const after = yield* heldOf({ draft: write.draft, items })
  expect(after).toEqual(held)
})

const restoreChain = Effect.fnUntraced(function* <R>(
  items: ItemsHeld<R>
): Effect.fn.Return<void, StorageUnavailable | Cause.NoSuchElementError, ImportStore | SecureRandom.SecureRandom | R> {
  const store = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const initial = yield* startDraft
  const draft = yield* startDraft
  const id = yield* random.uuidV4()
  const itemId = ItemId.make(id)
  const row = { part: 0, sku: original.sku, changes: [] }
  yield* confirm({
    draft: initial,
    itemIds: [itemId],
    rows: [PlannedRow.cases.Ready.make({ ...row, rowNumber: 2, name: original.name, item: original })]
  })
  const before = yield* items
  const numbers = A.range(2, 13)
  const confirms = yield* Effect.forEach(
    numbers,
    Effect.fnUntraced(function* (
      rowNumber: number
    ): Effect.fn.Return<
      ConfirmId,
      StorageUnavailable | Cause.NoSuchElementError,
      ImportStore | SecureRandom.SecureRandom
    > {
      if (rowNumber > 2) {
        const previous = yield* store.find(draft, editor.organizationId)
        const present = yield* Effect.fromOption(previous)
        yield* store.finishReopen(present, editor.organizationId)
      }
      const name = `Replacement on row ${rowNumber}`
      const item = ItemFields.make(Struct.assign(original, { name }))
      return yield* confirm({
        draft,
        itemIds: [],
        rows: [PlannedRow.cases.Update.make({ ...row, rowNumber, name, item })]
      })
    }),
    { concurrency: 1 }
  )
  const write = TakeBackWrite.make({
    line: "WithTheWrite",
    draft,
    fileName: head.fileName,
    confirms,
    takeBack: yield* random.uuidV4(),
    audit: yield* audit("TookBackAnImport")
  })
  const result = yield* store.takeBack(write)
  expect(TookBack.guards.TookBack(result)).toBe(true)
  const after = yield* items
  expect(after).toEqual(before)
  const history = yield* store.history(draft, editor.organizationId)
  const reversed = A.filter(history, ImportEvent.guards.TakenBack)
  expect(A.map(reversed, ({ restored, kept }) => [restored, kept])).toEqual([[numbers.length, 0]])
  const outcomes = yield* store.outcomes(draft, editor.organizationId)
  expect(A.map(A.filter(outcomes, RowOutcome.guards.TakenBack), ({ rowNumber }) => rowNumber)).toEqual(numbers)
  yield* expectNothingAgain({ items, write })
})

layer(Layer.merge(catalogMemory, SecureRandom.layerWebCrypto))("memory take-back", (it) => {
  it.effect("restores twelve successive replacements of one SKU", () =>
    restoreChain(ImportStore.use((store) => store.items(editor.organizationId)))
  )
})

layer(stores)("D1 replacement chain", (it) => {
  it.effect("restores twelve successive replacements of one SKU", () => restoreChain(formerItems))
})

layer(stores)("D1 take-back", (it) => {
  it.effect(
    "keeps a reopened replacement-only import and restores both links",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const sql = yield* SqlClient.SqlClient
      const initial = yield* startDraft
      const replacement = yield* startDraft
      const itemId = ItemId.make("00000000-0000-4000-8000-000000000010")
      yield* confirm({
        draft: initial,
        itemIds: [itemId],
        rows: [
          PlannedRow.cases.Ready.make({
            rowNumber: 2,
            part: 0,
            sku: original.sku,
            name: original.name,
            item: original,
            changes: []
          })
        ]
      })
      const before = yield* formerItems
      const old = A.head(before)
      assertTrue(O.isSome(old), "the original item must exist")
      const first = ItemFields.make(
        Struct.assign(original, {
          name: "First replacement",
          quantityOnHand: 8,
          description: O.none(),
          stocking: discontinued(DateTime.makeUnsafe("2025-02-26"))
        })
      )
      const second = ItemFields.make(
        Struct.assign(first, { name: "Second replacement", quantityOnHand: 16, lotTracked: true })
      )
      const firstConfirm = yield* confirm({
        draft: replacement,
        itemIds: [],
        rows: [
          PlannedRow.cases.Update.make({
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
      yield* store.finishReopen(firstDraft.value, editor.organizationId)
      const secondConfirm = yield* confirm({
        draft: replacement,
        itemIds: [],
        rows: [
          PlannedRow.cases.Update.make({
            rowNumber: 3,
            part: 0,
            sku: second.sku,
            name: second.name,
            item: second,
            changes: []
          })
        ]
      })
      const replaced = yield* formerItems
      expect(A.map(replaced, ({ id, name, revision, stocking }) => [id, name, revision, stocking])).toEqual([
        [itemId, second.name, old.value.revision + 2, second.stocking]
      ])
      const stocking = yield* sql`SELECT isActive, discontinuedOn FROM item
        WHERE organizationId = ${editor.organizationId} AND id = ${itemId}`
      expect(stocking).toEqual([{ isActive: 0, discontinuedOn: "2025-02-26" }])

      const confirmed = yield* store.find(replacement, editor.organizationId)
      assertTrue(O.isSome(confirmed), "the replacement draft must exist")
      yield* store.finishReopen(confirmed.value, editor.organizationId)
      const reopened = yield* store.find(replacement, editor.organizationId)
      assertTrue(O.isSome(reopened), "the reopened replacement must exist")
      expect(reopened.value.status).toBe("Open")
      const removed = yield* store.removePastTheModel(reopened.value, editor)
      expect(removed).toBe(false)
      const removalLines = yield* sql`SELECT id FROM activity WHERE organizationId = ${editor.organizationId}
        AND action IN ('RemovedOpen', 'RemovedAfterTakeBack')`
      expect(removalLines).toEqual([])

      const takeBack = yield* random.uuidV4()
      const line = yield* audit("TookBackAnImport")
      const outcome = yield* store.takeBack(
        TakeBackWrite.make({
          line: "WithTheWrite",
          draft: replacement,
          fileName: head.fileName,
          takeBack,
          confirms: [firstConfirm, secondConfirm],
          audit: line
        })
      )
      expect(TookBack.guards.TookBack(outcome)).toBe(true)
      const takeBackLines = yield* sql`SELECT id, action FROM activity WHERE organizationId = ${editor.organizationId}
        AND action IN ('TookBack', 'TakeBackFailed')`
      expect(takeBackLines).toEqual([{ id: line.id, action: "TookBack" }])
      const after = yield* formerItems
      expect(after).toEqual(before)
      const history = yield* store.history(replacement, editor.organizationId)
      const reversed = A.filter(history, ImportEvent.guards.TakenBack)
      expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[0, 2, 0]])
      const rows = yield* store.outcomes(replacement, editor.organizationId)
      expect(A.map(A.filter(rows, RowOutcome.guards.TakenBack), ({ rowNumber }) => rowNumber)).toEqual([2, 3])
    })
  )

  it.effect(
    "says in Activity that a confirm or a take-back failed only while the model holds no confirm of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const sql = yield* SqlClient.SqlClient
      const item = ItemFields.make(Struct.assign(original, { sku: "TBF-0001" }))
      const draft = yield* startDraft
      const itemId = yield* random.uuidV4()
      // The confirm it would have taken back is stored and unmarked: only this take-back's own id may stop the line.
      yield* confirm({
        draft,
        itemIds: [ItemId.make(itemId)],
        rows: [
          PlannedRow.cases.Ready.make({ rowNumber: 2, part: 0, sku: item.sku, name: item.name, item, changes: [] })
        ]
      })
      const takeBack = yield* random.uuidV4()
      const line = yield* audit(failedAction.TakeBack)
      const wrote = yield* store.failed(FailedWrite.cases.TakeBack.make({ draft, takeBack, line }))
      expect(wrote).toBe(true)
      const stored = yield* sql`SELECT action, actorName, json_extract(fact, '$.fileName') AS fileName FROM activity
        WHERE organizationId = ${editor.organizationId} AND id = ${line.id}`
      expect(stored).toEqual([{ action: "TakeBackFailed", actorName: editor.name, fileName: head.fileName }])

      const pressId = yield* random.uuidV4()
      const press = ConfirmId.make(pressId)
      const landed = Struct.assign(catalogFixtures.importBatchRow, {
        id: press,
        importId: draft,
        ...{ created: 1, updated: 0, already: 0, notImported: 0 },
        ...{ takeBackId: takeBack, takeBackChange: 2, takenBackById: editor.id, takenBackByName: editor.name },
        takenBackAt: "2026-11-30T12:00:00.000Z"
      })
      yield* sql`INSERT INTO importBatchRow ${sql.insert(landed)}`
      const againLine = yield* audit(failedAction.TakeBack)
      const again = yield* store.failed(FailedWrite.cases.TakeBack.make({ draft, takeBack, line: againLine }))
      const confirmLine = yield* audit(failedAction.Confirm)
      const confirmed = yield* store.failed(
        FailedWrite.cases.Confirm.make({ draft, confirms: [press], line: confirmLine })
      )
      const otherId = yield* random.uuidV4()
      const other = ConfirmId.make(otherId)
      const otherLine = yield* audit(failedAction.Confirm)
      const unsent = yield* store.failed(FailedWrite.cases.Confirm.make({ draft, confirms: [other], line: otherLine }))
      expect([again, confirmed, unsent]).toEqual([false, false, true])
    })
  )

  it.effect(
    "keeps first-batch attribution and stable tie order for interleaved take-backs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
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
          (${second}, ${org}, ${draft}, ${actor}, 'Second confirmer', ${at}, 'group-b', ${actor}, NULL, ${at}, 4, 5, 6),
          (${third}, ${org}, ${draft}, ${actor}, 'Third confirmer', ${at}, 'group-a', ${actor}, NULL, ${at}, 10, 20, 30),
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
        [third, "Third confirmer"],
        [fourth, "Fourth confirmer"],
        [fifth, "Fifth confirmer"]
      ])
    })
  )
})
