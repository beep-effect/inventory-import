/**
 * The one-time seed of the items stored before the model, on the memory host: each item the store lists is created in
 * the model as the member who confirmed its import, under the version that confirm's create would have given it, an
 * item with an aisle label is then given it, an item the model held already is answered `AlreadyThere`, and a second
 * run changes nothing the first wrote. Said plainly: tests of what the seed sends, not a proof.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { seedItems } from "@inventory/catalog-domain/Item/SeedItems.handler"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import { ItemBeforeTheModel, SeedTotals } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ItemRows } from "../src/Item/ItemRows.projection.ts"
import { memoryOnTestClock } from "./memory.ts"
import { EveryoneStillIn } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")

// An item as the Items page stored it before the model held items, with the confirm that stored it.
const before = Effect.fn("test.before")(function* (input: {
  readonly id: string
  readonly sku: string
  readonly aisleLabel: string | null
  readonly row: number
}): Effect.fn.Return<ItemBeforeTheModel, S.SchemaError> {
  const item = yield* S.decodeEffect(StoredItem)({
    id: input.id,
    sku: input.sku,
    name: `Item ${input.sku}`,
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "3.25",
    quantityOnHand: 12,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: [],
    aisleLabel: input.aisleLabel,
    createdAt: "2026-01-05T09:00:00.000Z",
    createdBy: "Dana Whitfield",
    revision: 1
  })
  return yield* S.decodeEffect(ItemBeforeTheModel)({
    item: yield* StoredItem.encodeEffect(item),
    importId,
    confirm: "batch-1",
    row: input.row,
    part: 0,
    createdById: "mem_dana"
  })
})

type Model = Layer.Success<ReturnType<typeof Catalog.layer>>

/** The model on a memory host of its own, with the store of items before it answering `listed` for each organization. */
const hosted = Effect.fn("test.hosted")(function* (
  listed: ReadonlyArray<readonly [string, ReadonlyArray<ItemBeforeTheModel>]>
): Effect.fn.Return<Context.Context<Model | ItemsBeforeTheModel | ItemPages>, never, Scope.Scope> {
  const rows = yield* HeldItemsMemory.pipe(Layer.provideMerge(itemRowsMemory), Layer.build)
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.succeedContext(rows)),
      Layer.provide(draftRowsMemory)
    )
  )
  const byOrganization = HashMap.fromIterable(listed)
  const store = ItemsBeforeTheModel.of({
    organizations: Effect.succeed(A.map(listed, ([organizationId]) => organizationId)),
    ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")((organizationId: string) =>
      Effect.succeed(byOrganization.pipe(HashMap.get(organizationId), O.toArray, A.flatten))
    )
  })
  // The pages the twin answers from the rows `ItemRows` writes, to read what the seed stored as the Items page does.
  return model.pipe(Context.add(ItemsBeforeTheModel, store), Context.add(ItemPages, Context.get(rows, ItemPages)))
})

describe("The seed of the items stored before the model", () => {
  it.effect(
    "creates each listed item as its import's confirm would have, gives its aisle label, and changes nothing when run again",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | StorageUnavailable | ConsistencyTimeout,
      Scope.Scope
    > {
      const bolt = yield* before({
        id: "00000000-0000-4000-8000-000000000001",
        sku: "BLT-0001",
        aisleLabel: "A-3",
        row: 2
      })
      const nut = yield* before({
        id: "00000000-0000-4000-8000-000000000002",
        sku: "NUT-0002",
        aisleLabel: null,
        row: 3
      })
      const held = yield* before({
        id: "00000000-0000-4000-8000-000000000003",
        sku: "WSH-0003",
        aisleLabel: null,
        row: 4
      })
      const north = yield* before({
        id: "00000000-0000-4000-8000-000000000004",
        sku: "PIN-0004",
        aisleLabel: null,
        row: 2
      })
      const context = yield* hosted([
        ["org_prairie", [bolt, nut, held]],
        ["org_northline", [north]]
      ])
      // The model holds `held` already: a later import stored its SKU before the seed ran.
      const marcus = Actor.make({
        organizationId: "org_prairie",
        memberId: "mem_marcus",
        name: "Marcus Oyelaran",
        role: "editor",
        agent: O.none()
      })
      const heldFields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(held.item))
      yield* Effect.gen(function* () {
        const items = yield* Item
        yield* items.send(
          CreateItem.Command.make({
            organizationId: "org_prairie",
            sku: "WSH-0003",
            fields: heldFields,
            version: "later/9/0",
            importId,
            confirm: "later",
            row: 9,
            part: 0
          }),
          { commandId: "later/9/0" }
        )
      }).pipe(Effect.orDie, Effect.provideService(CurrentActor, marcus), Effect.provideContext(context))

      const first = yield* seedItems().pipe(Effect.provideContext(context))
      expect(first).toEqual(SeedTotals.make({ created: 3, alreadyThere: 1, placed: 1 }))

      const stateOf = Effect.fnUntraced(function* (
        instance: string
      ): Effect.fn.Return<ItemState.State, never, Identifier<typeof Item>> {
        const items = yield* Item
        return yield* items.get(instance)
      }, Effect.provideContext(context))
      const seededBolt = yield* stateOf("org_prairie/BLT-0001")
      const seededNut = yield* stateOf("org_prairie/NUT-0002")
      const keptHeld = yield* stateOf("org_prairie/WSH-0003")
      const seededNorth = yield* stateOf("org_northline/PIN-0004")
      const boltFields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(bolt.item))
      expect(seededBolt).toEqual(
        ItemState.Stored.make({
          status: "Stored",
          organizationId: "org_prairie",
          createdBy: "mem_dana",
          fields: boltFields,
          version: "seed/00000000-0000-4000-8000-000000000001/aisle",
          aisle: "A-3"
        })
      )
      expect(
        ItemState.guards.Stored(seededNut) ? [seededNut.createdBy, seededNut.version, seededNut.aisle] : []
      ).toEqual(["mem_dana", "batch-1/3/0", ""])
      expect(ItemState.guards.Stored(keptHeld) ? [keptHeld.createdBy, keptHeld.version] : []).toEqual([
        "mem_marcus",
        "later/9/0"
      ])
      expect(ItemState.guards.Stored(seededNorth) ? [seededNorth.organizationId, seededNorth.version] : []).toEqual([
        "org_northline",
        "batch-1/2/0"
      ])

      // The nut's row, once `ItemRows` has written its create, keeps the date the nut was stored on: the receipt is the
      // seed's own, answered again for the same command under the same id.
      const dana = Actor.make({
        organizationId: "org_prairie",
        memberId: "mem_dana",
        name: "Dana Whitfield",
        role: "editor",
        agent: O.none()
      })
      const nutFields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(nut.item))
      const nutReceipt = yield* Effect.gen(function* () {
        const items = yield* Item
        return yield* items.send(
          CreateItem.Command.make({
            organizationId: "org_prairie",
            sku: "NUT-0002",
            fields: nutFields,
            version: "batch-1/3/0",
            importId,
            confirm: "batch-1",
            row: 3,
            part: 0,
            createdOn: CreatedOn.cases.On.make({ at: nut.item.createdAt })
          }),
          { commandId: `seed/${nut.item.id}` }
        )
      }).pipe(Effect.orDie, Effect.provideService(CurrentActor, dana), Effect.provideContext(context))
      yield* ItemRows.caughtUp(nutReceipt).pipe(Effect.provideContext(context))
      const pages = Context.get(context, ItemPages)
      const listed = yield* pages.bySku({
        organizationId: OrganizationId.make("org_prairie"),
        after: O.none(),
        take: 10
      })
      expect(
        A.map(
          A.filter(listed, (item) => item.sku === "NUT-0002"),
          (item) => [DateTime.formatIso(item.createdAt), item.revision]
        )
      ).toEqual([["2026-01-05T09:00:00.000Z", 1]])

      // Run again over the same list: each command is answered with its first receipt, and no item changes.
      const second = yield* seedItems().pipe(Effect.provideContext(context))
      expect(second).toEqual(first)
      const boltAgain = yield* stateOf("org_prairie/BLT-0001")
      const heldAgain = yield* stateOf("org_prairie/WSH-0003")
      expect(boltAgain).toEqual(seededBolt)
      expect(heldAgain).toEqual(keptHeld)
    }, Effect.scoped)
  )
})
