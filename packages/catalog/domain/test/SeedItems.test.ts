/**
 * The one-time seed of the items stored before the model, on the memory host: each item the store lists is created in
 * the model as the member who confirmed its import, under the version that confirm's create would have given it, an
 * item with an aisle label keeps it, an item the model held already is answered `AlreadyThere`, and a second
 * run changes nothing the first wrote. And a take-back of the import the seeded items came from: each one the stored
 * records no longer hold is removed from the model, on the version its row holds, and one they still hold (a changed
 * record the take-back kept) stays. And the repair: a seeded item the stored records lost without its removal (a
 * take-back whose removal was missed) is removed by the next seed run, and leaves the Items page. Said plainly: tests
 * of what the seed and the take-back send, not a proof.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { seedItems } from "@inventory/catalog-domain/Item/SeedItems.handler"
import { takeBackSeeded } from "@inventory/catalog-domain/Item/TakeBackSeeded.handler"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import { ItemBeforeTheModel, SeedTotals } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { SeededRemoval, SeededTakeBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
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

/**
 * The model on a memory host of its own, with the store of items before it answering `listed` for each organization,
 * and the twins of its rows. `quiet` waits until every delivery the host queued has run, so `ItemRows` has written
 * what was sent before it. `unstore` takes an item out of the stored records alone, as a take-back whose removal from
 * the model was missed leaves it: the store then lists it no more, and lists the seed's copy of it as gone.
 */
const hosted = Effect.fn("test.hosted")(function* (
  listed: ReadonlyArray<readonly [string, ReadonlyArray<ItemBeforeTheModel>]>
): Effect.fn.Return<
  {
    readonly context: Context.Context<Model | ItemsBeforeTheModel | ItemPages | HeldItems>
    readonly quiet: Effect.Effect<boolean>
    readonly unstore: (instance: string) => Effect.Effect<void>
  },
  never,
  Scope.Scope
> {
  const rows = yield* HeldItemsMemory.pipe(Layer.provideMerge(itemRowsMemory), Layer.build)
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.succeedContext(rows)),
      Layer.provide(draftRowsMemory)
    )
  )
  const byOrganization = HashMap.fromIterable(listed)
  const instanceOf = ({
    organizationId,
    source
  }: {
    readonly organizationId: string
    readonly source: ItemBeforeTheModel
  }): string => `${organizationId}/${skuKey(source.item)}`
  // The instances the stored records no longer hold.
  const lost = yield* Ref.make(HashSet.empty<string>())
  const heldItems = Context.get(rows, HeldItems)
  const store = ItemsBeforeTheModel.of({
    organizations: Effect.succeed(A.map(listed, ([organizationId]) => organizationId)),
    ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")(function* (
      organizationId: string
    ): Effect.fn.Return<ReadonlyArray<ItemBeforeTheModel>> {
      const gone = yield* Ref.get(lost)
      return A.filter(
        byOrganization.pipe(HashMap.get(organizationId), O.toArray, A.flatten),
        (source) => !HashSet.has(gone, instanceOf({ organizationId, source }))
      )
    }),
    // The seed's copies, as `ItemRows` wrote them, of the items the records lost.
    seededGone: Effect.gen(function* () {
      const gone = yield* Ref.get(lost)
      const held = yield* Effect.forEach(
        listed,
        ([organizationId]) => heldItems.ofImport({ organizationId, importId }),
        {
          concurrency: 1
        }
      )
      return A.filter(
        A.flatMap(held, (one) => one.created),
        (row) => HashSet.has(gone, row.item)
      )
    })
  })
  // The pages the twin answers from the rows `ItemRows` writes, to read what the seed stored as the Items page does.
  const context = model.pipe(
    Context.add(ItemsBeforeTheModel, store),
    Context.add(ItemPages, Context.get(rows, ItemPages)),
    Context.add(HeldItems, heldItems)
  )
  const quiet = Effect.yieldNow.pipe(Effect.andThen(memory.control.idle), Effect.repeat({ until: (idle) => idle }))
  const unstore = (instance: string): Effect.Effect<void> => Ref.update(lost, HashSet.add(instance))
  return { context, quiet, unstore }
})

describe("The seed of the items stored before the model", () => {
  it.effect(
    "skips a closed organization and seeds and repairs the next one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, Scope.Scope> {
      const item = yield* before({
        id: "00000000-0000-4000-8000-000000000005",
        sku: "PIN-0004",
        aisleLabel: null,
        row: 2
      })
      const { context, quiet, unstore } = yield* hosted([
        ["org_prairie", [item]],
        ["org_northline", [item]]
      ])
      const run = seedItems({
        write: ({ organizationId, run }) => (organizationId === "org_prairie" ? Effect.succeedNone : Effect.asSome(run))
      }).pipe(Effect.provideContext(context))
      const first = yield* run
      expect(first.created).toBe(1)
      yield* quiet
      yield* unstore(`org_northline/${skuKey(item.item)}`)
      const repaired = yield* run
      expect(repaired.removed).toBe(1)
      expect(repaired.created).toBe(0)
    })
  )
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
      const { context, quiet } = yield* hosted([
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
      expect(first).toEqual(SeedTotals.make({ created: 3, alreadyThere: 1, placed: 1, removed: 0 }))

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
          version: "batch-1/2/0",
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
      yield* quiet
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

      expect(
        A.map(
          A.filter(listed, (item) => item.sku === "BLT-0001"),
          (item) => [item.aisleLabel, item.revision]
        )
      ).toEqual([[O.some("A-3"), 1]])

      // Run again over the same list: each command is answered with its first receipt, and no item changes.
      const second = yield* seedItems().pipe(Effect.provideContext(context))
      expect(second).toEqual(first)
      const boltAgain = yield* stateOf("org_prairie/BLT-0001")
      const heldAgain = yield* stateOf("org_prairie/WSH-0003")
      expect(boltAgain).toEqual(seededBolt)
      expect(heldAgain).toEqual(keptHeld)
    }, Effect.scoped)
  )

  it.effect(
    "a take-back of their import removes each seeded item the stored records no longer hold, and keeps one they hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, Scope.Scope> {
      const bolt = yield* before({
        id: "00000000-0000-4000-8000-000000000011",
        sku: "BLT-0011",
        aisleLabel: "A-3",
        row: 2
      })
      const nut = yield* before({
        id: "00000000-0000-4000-8000-000000000012",
        sku: "NUT-0012",
        aisleLabel: null,
        row: 3
      })
      const { context, quiet } = yield* hosted([["org_prairie", [bolt, nut]]])
      const seeded = yield* seedItems().pipe(Effect.provideContext(context))
      expect(seeded).toEqual(SeedTotals.make({ created: 2, alreadyThere: 0, placed: 1, removed: 0 }))
      yield* quiet

      // The person taking the import back sends each removal; its send ids are kept to be read.
      const dana = Actor.make({
        organizationId: "org_prairie",
        memberId: "mem_dana",
        name: "Dana Whitfield",
        role: "editor",
        agent: O.none()
      })
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const remove = Effect.fn("SeedItems.test.remove")(function* ({
        command,
        commandId
      }: {
        readonly command: RemoveItem.Command
        readonly commandId: string
      }): Effect.fn.Return<SeededRemoval, never, Identifier<typeof Item>> {
        yield* Ref.update(sent, (all) => A.append(all, commandId))
        const items = yield* Item
        return yield* items.send(command, { commandId }).pipe(
          Effect.map((receipt) =>
            RemoveItem.Outcome.is.Removed(receipt.reply.outcome) ? SeededRemoval.Enum.Removed : SeededRemoval.Enum.Kept
          ),
          Effect.orElseSucceed(() => SeededRemoval.Enum.Refused),
          Effect.provideService(CurrentActor, dana)
        )
      }, Effect.provideContext(context))
      // The stored records hold the nut still: a changed record the take-back kept.
      const takenBack = takeBackSeeded({
        organizationId: OrganizationId.make("org_prairie"),
        importId,
        takeBack: "take-back-1",
        stored: (keys) => Effect.succeed(A.filter(keys, (key) => key === "NUT-0012")),
        remove
      }).pipe(Effect.provideContext(context))

      const first = yield* takenBack
      expect(first).toEqual(SeededTakeBack.make({ removed: 1, kept: 0, refused: 0, stillStored: 1 }))
      // The bolt is removed on the version its seed gave it.
      const sentFirst = yield* Ref.get(sent)
      expect(sentFirst).toEqual(["takeback-seeded/take-back-1/org_prairie/BLT-0011"])
      const states = yield* Effect.gen(function* () {
        const items = yield* Item
        return [yield* items.get("org_prairie/BLT-0011"), yield* items.get("org_prairie/NUT-0012")] as const
      }).pipe(Effect.provideContext(context))
      expect(A.map(states, (state) => state.status)).toEqual(["Removed", "Stored"])

      // Run again once `ItemRows` has written the removal: the bolt is held no more, and nothing is sent.
      yield* quiet
      const second = yield* takenBack
      expect(second).toEqual(SeededTakeBack.make({ removed: 0, kept: 0, refused: 0, stillStored: 1 }))
      const sentSecond = yield* Ref.get(sent)
      expect(sentSecond).toHaveLength(1)
    }, Effect.scoped)
  )

  it.effect(
    "the next seed run removes a seeded item the stored records lost without its removal, and the Items page drops it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, Scope.Scope> {
      const bolt = yield* before({
        id: "00000000-0000-4000-8000-000000000021",
        sku: "BLT-0021",
        aisleLabel: "A-3",
        row: 2
      })
      const nut = yield* before({
        id: "00000000-0000-4000-8000-000000000022",
        sku: "NUT-0022",
        aisleLabel: null,
        row: 3
      })
      const { context, quiet, unstore } = yield* hosted([["org_prairie", [bolt, nut]]])
      const seeded = yield* seedItems().pipe(Effect.provideContext(context))
      expect(seeded).toEqual(SeedTotals.make({ created: 2, alreadyThere: 0, placed: 1, removed: 0 }))
      yield* quiet

      yield* quiet
      const pages = Context.get(context, ItemPages)
      const listed = Effect.map(
        pages.bySku({ organizationId: OrganizationId.make("org_prairie"), after: O.none(), take: 10 }),
        A.map((item) => item.sku)
      )
      // A take-back took the bolt out of the stored records, and its removal from the model was missed: the Items
      // page, which reads the model, lists it still.
      yield* unstore("org_prairie/BLT-0021")
      const listedBefore = yield* listed
      expect(listedBefore).toEqual(["BLT-0021", "NUT-0022"])

      // The next run removes it, on the version its seed gave it, and keeps the
      // nut, which the records hold. This store reads the nut again (D1's would not, as `ItemRows` holds it): its
      // create is answered with its first receipt, so it counts as created once more with nothing new written.
      const repaired = yield* seedItems().pipe(Effect.provideContext(context))
      expect(repaired).toEqual(SeedTotals.make({ created: 1, alreadyThere: 0, placed: 0, removed: 1 }))
      const states = yield* Effect.gen(function* () {
        const items = yield* Item
        return [yield* items.get("org_prairie/BLT-0021"), yield* items.get("org_prairie/NUT-0022")] as const
      }).pipe(Effect.provideContext(context))
      expect(A.map(states, (state) => state.status)).toEqual(["Removed", "Stored"])
      yield* quiet
      const listedAfter = yield* listed
      expect(listedAfter).toEqual(["NUT-0022"])

      // Once `ItemRows` has written the removal, a run finds nothing more to remove.
      const third = yield* seedItems().pipe(Effect.provideContext(context))
      expect(third).toEqual(SeedTotals.make({ created: 1, alreadyThere: 0, placed: 0, removed: 0 }))
    }, Effect.scoped)
  )
})
