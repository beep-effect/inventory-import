/**
 * `HeldItems` on fresh local D1, held to its memory twin: the same item writes go through `ItemRowStoreD1` and the
 * twin `ItemRows` keeps, and what one import's take-back can still reach is read from each, page by page, and
 * compared. Read from `itemRow` and `itemRowCopy`, the tables `ItemRows` writes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { HeldCreate } from "@inventory/catalog-domain/Item/values/HeldCreate.value"
import type { HeldReplace } from "@inventory/catalog-domain/Item/values/HeldReplace.value"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { asFirst, asSecond, itemOf } from "./support/itemWrites.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const taken = ImportId.make("00000000-0000-4000-8000-000000000301")
const other = ImportId.make("00000000-0000-4000-8000-000000000302")

const database = Layer.mergeAll(ItemRowStoreD1, HeldItemsD1).pipe(Layer.provideMerge(TestDatabase))

const ofPrairie = { organizationId: prairie, importId: taken }

/** The first page of each list, the page after each record of it, and the record each replace put aside. */
const readFrom = Effect.fnUntraced(function* (held: HeldItems["Service"]): Effect.fn.Return<
  {
    readonly replaced: ReadonlyArray<HeldReplace>
    readonly created: ReadonlyArray<HeldCreate>
    readonly firstReplaced: ReadonlyArray<HeldReplace>
    readonly firstCreated: ReadonlyArray<HeldCreate>
    readonly before: ReadonlyArray<ReadonlyArray<HeldReplace>>
    readonly after: ReadonlyArray<ReadonlyArray<HeldCreate>>
    readonly putAside: ReadonlyArray<O.Option<string>>
  },
  StorageUnavailable
> {
  const replaced = yield* held.replaced({ ...ofPrairie, before: O.none(), take: 10 })
  const created = yield* held.created({ ...ofPrairie, after: O.none(), take: 10 })
  const pages = { concurrency: 1 } as const
  return {
    replaced,
    created,
    firstReplaced: yield* held.replaced({ ...ofPrairie, before: O.none(), take: 1 }),
    firstCreated: yield* held.created({ ...ofPrairie, after: O.none(), take: 1 }),
    before: yield* Effect.forEach(
      replaced,
      (copy) => held.replaced({ ...ofPrairie, before: O.some(copy), take: 10 }),
      pages
    ),
    after: yield* Effect.forEach(
      created,
      ({ item }) => held.created({ ...ofPrairie, after: O.some(item), take: 10 }),
      pages
    ),
    putAside: yield* Effect.forEach(
      replaced,
      (copy) => held.putAside({ ...ofPrairie, item: copy.item, replacedBy: copy.replacedBy }),
      pages
    )
  }
})

layer(database)("HeldItems on D1, against its twin", (it) => {
  it.effect(
    "reads the import's stored creates by item and its copies not put back, latest first, of its organization only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemRowStore | HeldItems | Scope.Scope> {
      const d1 = { rows: yield* ItemRowStore, held: yield* HeldItems }
      const memory = yield* HeldItemsMemory.pipe(Layer.provideMerge(itemRowsMemory), Layer.build)
      const twin = { rows: Context.get(memory, ItemRowStore), held: Context.get(memory, HeldItems) }
      const run = yield* Effect.sync(() => Str.slice(0, 8)(SecureRandom.uuidV4Unsafe()))
      const kept = itemOf({ organizationId: prairie, sku: `KEPT-${run}` })
      const also = itemOf({ organizationId: prairie, sku: `ALSO-${run}` })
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
            kept.createdFrom({ seq: 1, importId: taken, row: 2 }),
            // Created by the import and removed since: not held.
            gone.createdFrom({ seq: 1, importId: taken, row: 3 }),
            gone.removed(2),
            // A second one still stored, so the created items take two pages of one.
            also.createdFrom({ seq: 1, importId: taken, row: 6 }),
            // Created by another import, replaced twice by this one: both copies held, latest first.
            bolt.createdFrom({ seq: 1, importId: other, row: 4 }),
            bolt.replaced({ seq: 2, ...bolt.secondOverFirst, importId: taken }),
            bolt.replaced({
              seq: 3,
              importId: taken,
              was: asSecond,
              wasVersion: "v2",
              fields: asFirst,
              version: "v3"
            }),
            // Replaced by this import and put back: the copy is not held.
            nut.createdFrom({ seq: 1, importId: other, row: 5 }),
            nut.replaced({ seq: 2, ...nut.secondOverFirst, importId: taken }),
            nut.restored({ seq: 3, importId: taken, fields: asFirst, version: "v1" })
          ]
        ],
        // Another organization's item under the same import: never held.
        [northline, [theirs.createdFrom({ seq: 1, importId: taken, row: 2 })]]
      ]
      for (const [organizationId, writes] of calls) {
        yield* twin.rows.write(writes, organizationId)
        yield* d1.rows.write(writes, organizationId)
      }
      const onD1 = yield* readFrom(d1.held)
      const inMemory = yield* readFrom(twin.held)
      expect(onD1).toEqual(inMemory)
      const [alsoItem, keptItem, boltItem] = A.map(["ALSO", "KEPT", "BOLT"], (sku) => `${prairie}/${sku}-${run}`)
      expect(A.map(onD1.created, ({ item, row }) => [item, row])).toEqual([
        [alsoItem, 6],
        [keptItem, 2]
      ])
      expect(A.map(onD1.replaced, ({ item, version, replacedBy }) => [item, version, replacedBy])).toEqual([
        [boltItem, "v2", "v3"],
        [boltItem, "v1", "v2"]
      ])
      // A page starts after the record it is given, and the last record is followed by none.
      expect(onD1.before).toEqual([A.drop(onD1.replaced, 1), []])
      expect(onD1.after).toEqual([A.drop(onD1.created, 1), []])
      expect([onD1.firstReplaced, onD1.firstCreated]).toEqual([A.take(onD1.replaced, 1), A.take(onD1.created, 1)])
      expect(onD1.putAside).toEqual([O.some(asSecond), O.some(asFirst)])
      const northlines = yield* d1.held.created({
        organizationId: northline,
        importId: taken,
        after: O.none(),
        take: 10
      })
      expect(A.map(northlines, ({ item }) => item)).toEqual([`${northline}/KEPT-${run}`])
      const copiesOfTheirs = yield* d1.held.putAside({
        ...ofPrairie,
        organizationId: northline,
        item: `${prairie}/BOLT-${run}`,
        replacedBy: "v2"
      })
      expect(copiesOfTheirs).toEqual(O.none())
    })
  )
})
