import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active, discontinued } from "@inventory/catalog-contract/Item/values/Stocking.value"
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

import { editor, edits, stores } from "./support/database.ts"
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

/** Everything the store holds of a take-back: the items, and the import's own status, history and outcomes. */
const heldOf = Effect.fnUntraced(function* (draft: ImportId): Effect.fn.Return<
  {
    readonly items: Effect.Success<ReturnType<ImportStoreShape["items"]>>
    readonly draft: Effect.Success<ReturnType<ImportStoreShape["find"]>>
    readonly history: Effect.Success<ReturnType<ImportStoreShape["history"]>>
    readonly outcomes: Effect.Success<ReturnType<ImportStoreShape["outcomes"]>>
  },
  StorageUnavailable,
  ImportStore
> {
  const store = yield* ImportStore
  return yield* Effect.all(
    {
      items: store.items(editor.organizationId),
      draft: store.find(draft, editor.organizationId),
      history: store.history(draft, editor.organizationId),
      outcomes: store.outcomes(draft, editor.organizationId)
    },
    { concurrency: 1 }
  )
})

/** The take-back `write` sent once more after it landed: it finds nothing in force, and changes nothing that is held. */
const expectNothingAgain = Effect.fnUntraced(function* (
  write: TakeBackWrite
): Effect.fn.Return<void, StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  const held = yield* heldOf(write.draft)
  const again = yield* store.takeBack(write)
  expect(TookBack.guards.NothingInForce(again)).toBe(true)
  const after = yield* heldOf(write.draft)
  expect(after).toEqual(held)
})

const restoreChain = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  StorageUnavailable | Cause.NoSuchElementError,
  ImportStore | SecureRandom.SecureRandom
> {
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
  const before = yield* store.items(editor.organizationId)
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
  const after = yield* store.items(editor.organizationId)
  expect(after).toEqual(before)
  const history = yield* store.history(draft, editor.organizationId)
  const reversed = A.filter(history, ImportEvent.guards.TakenBack)
  expect(A.map(reversed, ({ restored, kept }) => [restored, kept])).toEqual([[numbers.length, 0]])
  const outcomes = yield* store.outcomes(draft, editor.organizationId)
  expect(A.map(A.filter(outcomes, RowOutcome.guards.TakenBack), ({ rowNumber }) => rowNumber)).toEqual(numbers)
  yield* expectNothingAgain(write)
})

layer(Layer.merge(catalogMemory, SecureRandom.layerWebCrypto))("memory take-back", (it) => {
  it.effect("restores twelve successive replacements of one SKU", restoreChain)
})

layer(stores)("D1 replacement chain", (it) => {
  it.effect("restores twelve successive replacements of one SKU", restoreChain)
})

layer(stores)("D1 take-back", (it) => {
  it.effect(
    "keeps a reopened replacement-only import and restores both links without a false failure activity",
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
      const before = yield* store.items(editor.organizationId)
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
      const replaced = yield* store.items(editor.organizationId)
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
      const failureLine = yield* audit(failedAction.TakeBack)
      const wroteFailure = yield* store.failed(
        FailedWrite.cases.TakeBack.make({
          draft: replacement,
          takeBack,
          line: failureLine
        })
      )
      expect(wroteFailure).toBe(false)
      const takeBackLines = yield* sql`SELECT id, action FROM activity WHERE organizationId = ${editor.organizationId}
        AND action IN ('TookBack', 'TakeBackFailed')`
      expect(takeBackLines).toEqual([{ id: line.id, action: "TookBack" }])
      const after = yield* store.items(editor.organizationId)
      expect(after).toEqual(before)
      const history = yield* store.history(replacement, editor.organizationId)
      const reversed = A.filter(history, ImportEvent.guards.TakenBack)
      expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[0, 2, 0]])
      const rows = yield* store.outcomes(replacement, editor.organizationId)
      expect(A.map(A.filter(rows, RowOutcome.guards.TakenBack), ({ rowNumber }) => rowNumber)).toEqual([2, 3])
    })
  )

  it.effect(
    "says in Activity that a take-back failed while no confirm is marked with its id",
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
    })
  )

  it.effect(
    "counts all changed and kept items while showing only the latest twenty in SKU tie order",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      ImportStore | Effect.Services<typeof edits> | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const draft = yield* startDraft
      const skuOf = (n: number): string => `CAP-${Str.padStart(4, "0")(String(n))}`
      const indexes = A.range(1, 22)
      const batch = yield* confirm({
        draft,
        itemIds: A.map(indexes, (n) => ItemId.make(`00000000-0000-4000-8001-${Str.padStart(12, "0")(String(n))}`)),
        rows: A.map(indexes, (n) => {
          const item = ItemFields.make({
            sku: skuOf(n),
            name: "Original shelf",
            description: O.none(),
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
          return PlannedRow.cases.Ready.make({
            rowNumber: n + 1,
            part: 0,
            sku: item.sku,
            name: item.name,
            item,
            changes: []
          })
        })
      })
      const organizationId = editor.organizationId
      const items = yield* edits
      const stored = yield* imports.items(organizationId)
      const early = DateTime.makeUnsafe("2026-11-30T12:00:00.000Z")
      const late = DateTime.makeUnsafe("2026-11-30T12:00:01.000Z")
      const edit = Effect.fnUntraced(function* (n: number): Effect.fn.Return<void, StorageUnavailable> {
        const found = A.findFirst(stored, (item) => item.sku === skuOf(n))
        assertTrue(O.isSome(found), "the imported edit target must exist")
        const result = yield* items
          .save(ItemEdit.make(Struct.assign(found.value, { name: "Edited shelf" })))
          .pipe(Effect.orDie)
        expect(result.revision).toBe(found.value.revision + 1)
      })
      yield* early.pipe(DateTime.toEpochMillis, TestClock.setTime)
      yield* Effect.forEach(A.range(1, 19), edit, { concurrency: 1, discard: true })
      yield* late.pipe(DateTime.toEpochMillis, TestClock.setTime)
      yield* edit(21)
      yield* edit(20)

      const expected = A.map([20, 21, ...A.range(1, 18)], (n) => ({
        sku: skuOf(n),
        name: "Edited shelf",
        changedBy: O.some(editor.name),
        changedAt: O.some(n >= 20 ? late : early)
      }))
      const before = yield* imports.takeBackState(draft, organizationId)
      expect([before.changedCount, before.changed, before.removable]).toEqual([21, expected, 1])
      const line = yield* audit("TookBackAnImport")
      const outcome = yield* imports.takeBack(
        TakeBackWrite.make({
          line: "WithTheWrite",
          draft,
          fileName: head.fileName,
          takeBack: line.id,
          confirms: [batch],
          audit: line
        })
      )
      expect(TookBack.guards.TookBack(outcome)).toBe(true)
      const after = yield* imports.takeBackState(draft, organizationId)
      expect([after.keptCount, after.kept, after.changedCount, after.removable]).toEqual([21, expected, 0, 0])
    })
  )

  it.effect(
    "keeps its counts, and an edit made since, when the same take-back is sent again after it landed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | Cause.NoSuchElementError,
      ImportStore | Effect.Services<typeof edits> | SecureRandom.SecureRandom
    > {
      const store = yield* ImportStore
      const random = yield* SecureRandom.SecureRandom
      const fieldsOf = (named: { readonly sku: string; readonly name: string }) =>
        ItemFields.make(Struct.assign(original, named))
      const older = fieldsOf({ sku: "TWC-0001", name: "Before the import" })
      const replacing = fieldsOf({ sku: older.sku, name: "As the import replaced it" })
      const created = fieldsOf({ sku: "TWC-0002", name: "Created by the import" })
      const planned = { rowNumber: 2, part: 0, changes: [] }
      const initial = yield* startDraft
      const draft = yield* startDraft
      const olderId = yield* random.uuidV4()
      const createdId = yield* random.uuidV4()
      yield* confirm({
        draft: initial,
        itemIds: [ItemId.make(olderId)],
        rows: [PlannedRow.cases.Ready.make({ ...planned, sku: older.sku, name: older.name, item: older })]
      })
      const batch = yield* confirm({
        draft,
        itemIds: [ItemId.make(createdId)],
        rows: [
          PlannedRow.cases.Update.make({ ...planned, sku: replacing.sku, name: replacing.name, item: replacing }),
          PlannedRow.cases.Ready.make({
            ...planned,
            rowNumber: 3,
            sku: created.sku,
            name: created.name,
            item: created
          })
        ]
      })
      // The model keeps the line of this one, so no line's own id stands in the way of a second write.
      const write = TakeBackWrite.make({
        line: "ByTheModel",
        draft,
        fileName: head.fileName,
        confirms: [batch],
        takeBack: yield* random.uuidV4(),
        audit: yield* audit("TookBackAnImport")
      })
      const first = yield* store.takeBack(write)
      expect(TookBack.guards.TookBack(first)).toBe(true)
      // One edit brings the item it put back to the revision the import had left it at.
      const stored = yield* store.items(editor.organizationId)
      const putBack = yield* Effect.fromOption(A.findFirst(stored, (item) => item.sku === older.sku))
      expect(putBack.name).toBe(older.name)
      const items = yield* edits
      const name = "Edited after the take-back"
      yield* items.save(ItemEdit.make(Struct.assign(putBack, { name }))).pipe(Effect.orDie)
      yield* expectNothingAgain(write)
      const { items: after, history } = yield* heldOf(draft)
      const own = A.filter(after, (item) => Str.startsWith("TWC-")(item.sku))
      expect(A.map(own, (item) => [item.sku, item.name])).toEqual([[older.sku, name]])
      const reversed = A.filter(history, ImportEvent.guards.TakenBack)
      expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[1, 1, 0]])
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
