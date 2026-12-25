/**
 * `HeldItems` on fresh local D1, held to its memory twin: the same item writes go through `ItemRowStoreD1` and the
 * twin `ItemRows` keeps, and what one import's take-back can still reach is read from each and compared. Read from
 * `itemRow` and `itemRowCopy`, the tables `ItemRows` writes: never today's `item` or `importReplaced`.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { HeldByImport } from "@inventory/catalog-domain/Item/values/HeldByImport.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { WritePlace } from "@inventory/kernel/EventPlace"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const taken = ImportId.make("00000000-0000-4000-8000-000000000301")
const other = ImportId.make("00000000-0000-4000-8000-000000000302")
const asFirst = '{"name":"first"}'
const asSecond = '{"name":"second"}'

const database = Layer.mergeAll(ItemRowStoreD1, HeldItemsD1).pipe(Layer.provideMerge(TestDatabase))

/** The writes of one item, under a SKU no other run uses. */
const itemOf = ({ organizationId, sku }: { readonly organizationId: string; readonly sku: string }) => {
  const item = `${organizationId}/${sku}`
  const at = (seq: number) => WritePlace.make({ stream: `Item/${item}`, seq })
  return {
    created: dual<
      (importId: ImportId, row: number) => (seq: number) => ItemRowWrite,
      (seq: number, importId: ImportId, row: number) => ItemRowWrite
    >(3, (seq, importId, row) =>
      ItemRowWrite.cases.Created.make({
        place: at(seq),
        at: DateTime.makeUnsafe("2026-12-15T00:00:00Z"),
        row: ItemRow.make({
          item,
          organizationId,
          createdBy: "mem_dana",
          importId,
          confirm: `confirm-of-${importId}`,
          row,
          part: 0,
          fields: asFirst,
          version: `v${seq}`
        })
      })
    ),
    replaced: dual<
      (importId: ImportId) => (seq: number) => ItemRowWrite,
      (seq: number, importId: ImportId) => ItemRowWrite
    >(2, (seq, importId) =>
      ItemRowWrite.cases.Replaced.make({
        place: at(seq),
        at: DateTime.makeUnsafe("2026-12-18T09:00:00Z"),
        fields: asSecond,
        version: `v${seq}`,
        copy: ReplacedCopy.make({
          item,
          importId,
          confirm: `confirm-of-${importId}`,
          by: "mem_marcus",
          fields: asFirst,
          version: `v${seq - 1}`,
          replacedBy: `v${seq}`,
          restored: false
        })
      })
    ),
    restored: dual<
      (importId: ImportId) => (seq: number) => ItemRowWrite,
      (seq: number, importId: ImportId) => ItemRowWrite
    >(2, (seq, importId) =>
      ItemRowWrite.cases.Restored.make({ place: at(seq), item, importId, fields: asFirst, version: `v${seq}` })
    ),
    removed: (seq: number) => ItemRowWrite.cases.Removed.make({ place: at(seq), item })
  }
}

const byItem = Order.mapInput(Order.String, (row: ItemRow): string => row.item)

/** `created` in no order on either store: sorted by item, so the two answers compare. */
const sorted = (held: HeldByImport): HeldByImport =>
  HeldByImport.make({ created: A.sort(held.created, byItem), replaced: held.replaced })

layer(database)("HeldItems on D1, against its twin", (it) => {
  it.effect(
    "reads the import's stored creates and its copies not put back, in the order written, of its organization only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemRowStore | HeldItems | Scope.Scope> {
      const d1 = { rows: yield* ItemRowStore, held: yield* HeldItems }
      const memory = yield* HeldItemsMemory.pipe(Layer.provideMerge(itemRowsMemory), Layer.build)
      const twin = { rows: Context.get(memory, ItemRowStore), held: Context.get(memory, HeldItems) }
      const run = yield* Effect.sync(() => Str.slice(0, 8)(SecureRandom.uuidV4Unsafe()))
      const kept = itemOf({ organizationId: prairie, sku: `KEPT-${run}` })
      const gone = itemOf({ organizationId: prairie, sku: `GONE-${run}` })
      const bolt = itemOf({ organizationId: prairie, sku: `BOLT-${run}` })
      const nut = itemOf({ organizationId: prairie, sku: `NUT-${run}` })
      const theirs = itemOf({ organizationId: northline, sku: `KEPT-${run}` })
      // One call an organization, as `ItemRows`, keyed by the organization, hands a batch of several items.
      const calls: ReadonlyArray<readonly [string, ReadonlyArray<ItemRowWrite>]> = [
        [
          prairie,
          [
            // Created by the import and still stored: held.
            kept.created(1, taken, 2),
            // Created by the import and removed since: not held.
            gone.created(1, taken, 3),
            gone.removed(2),
            // Created by another import, replaced twice by this one: both copies held, oldest first.
            bolt.created(1, other, 4),
            bolt.replaced(2, taken),
            bolt.replaced(3, taken),
            // Replaced by this import and put back: the copy is not held.
            nut.created(1, other, 5),
            nut.replaced(2, taken),
            nut.restored(3, taken)
          ]
        ],
        // Another organization's item under the same import: never held.
        [northline, [theirs.created(1, taken, 2)]]
      ]
      for (const [organizationId, writes] of calls) {
        yield* twin.rows.write(writes, organizationId)
        yield* d1.rows.write(writes, organizationId)
      }
      const onD1 = yield* d1.held.ofImport({ organizationId: prairie, importId: taken }).pipe(Effect.map(sorted))
      const inMemory = yield* twin.held.ofImport({ organizationId: prairie, importId: taken }).pipe(Effect.map(sorted))
      expect(onD1).toEqual(inMemory)
      expect(A.map(onD1.created, (row) => row.item)).toEqual([`${prairie}/KEPT-${run}`])
      expect(A.map(onD1.replaced, (copy) => [copy.item, copy.version, copy.replacedBy])).toEqual([
        [`${prairie}/BOLT-${run}`, "v1", "v2"],
        [`${prairie}/BOLT-${run}`, "v2", "v3"]
      ])
      const northlines = yield* d1.held.ofImport({ organizationId: northline, importId: taken })
      expect(A.map(northlines.created, (row) => row.item)).toEqual([`${northline}/KEPT-${run}`])
    })
  )
})
