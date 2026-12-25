/**
 * `ItemRows` on the item rows' twin in memory, two ways. Through the handler its Layer builds, with each event handed
 * twice, as a host that delivers at least once may hand it: a create writes one row, a replace keeps one copy of
 * what was there, and a restore and a removal leave the rows as the first delivery left them. A batch is one
 * organization's, so it may hold several items: each item's events apply in their order, a mixed batch handed again
 * writes nothing, and a batch with another organization's item dies with nothing written. And on the memory host,
 * with the item's own commands sent through `CatalogApi`: what the item's events say is what its rows hold once the
 * projection has caught up with each command. Said plainly: tests of what is written, not a proof; the projection
 * has no rule the prover reads.
 *
 * The one thing not to break: the store is read only through `ItemRowsMemory`, the state the twin keeps, so a
 * check here is of what was stored and never of what the handler meant to store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { CommandIdReused } from "@alchemy.run/domain/Command"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import type { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { ChangedSince } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import * as ItemRemoved from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
import * as ItemReplaced from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
import * as ItemRestored from "@inventory/catalog-domain/Item/events/ItemRestored.event"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import type { ItemRowsState } from "@inventory/catalog-domain/Item/values/ItemRowsState.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ItemRowsInput } from "../src/Item/ItemRows.projection.ts"
import { ItemRows, ItemRowsLive, writeOf } from "../src/Item/ItemRows.projection.ts"
import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import { memoryOnTestClock } from "./memory.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { recordOf } from "./support.ts"

const ana = Actor.make({ organizationId: "org_prairie", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const first = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const second = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56")
const prairie = { organizationId: "org_prairie", sku: "BLT-0042" }
const bolt = itemKeyOf(prairie)

// The record as each import's file has it. Nothing here reads inside the text.
const asFirst = '{"sku":"BLT-0042","name":"Steel Bolt","unitCost":"3"}'
const asSecond = '{"sku":"BLT-0042","name":"Steel Bolt M8","unitCost":"3.25"}'

const created = ItemCreated.Event.make({
  organizationId: "org_prairie",
  createdBy: "ana",
  importId: first,
  confirm: "confirm-1",
  row: 7,
  part: 0,
  fields: asFirst,
  version: "v1"
})
const replaced = ItemReplaced.Event.make({
  importId: second,
  confirm: "confirm-2",
  fields: asSecond,
  version: "v2",
  was: asFirst,
  wasVersion: "v1",
  by: "ana"
})
const restored = ItemRestored.Event.make({ importId: second, fields: asFirst, version: "v1" })
const removed = ItemRemoved.Event.make({ importId: first })
// A person's edit of the bolt: a new record, kept in aisle A-12.
const asEdited = recordOf({ sku: prairie.sku, name: "Steel Bolt, zinc plated", unitCost: "3.1", quantityOnHand: 4 })
const edited = ItemEdited.Event.make({
  fields: asEdited,
  aisle: "A-12",
  version: "e1",
  by: "ana",
  audit: O.some(EditAudit.make({ operator: "Casey" }))
})

/** The bolt's row as the first import's create wrote it. */
const rowAsFirst = ItemRow.make({
  item: bolt,
  organizationId: "org_prairie",
  createdBy: "ana",
  importId: first,
  confirm: "confirm-1",
  row: 7,
  part: 0,
  fields: asFirst,
  version: "v1"
})
/** The copy the second import's replace kept of the bolt as it was. */
const copyOfFirst = ReplacedCopy.make({
  item: bolt,
  importId: second,
  confirm: "confirm-2",
  by: "ana",
  fields: asFirst,
  version: "v1",
  replacedBy: "v2",
  restored: false
})

/** The input the host hands the handler for an item's event at `seq`, under the organization the item is of. */
const inputOf: {
  (item: string, seq: number): (event: ItemRowsInput["event"]) => ItemRowsInput
  (event: ItemRowsInput["event"], item: string, seq: number): ItemRowsInput
} = dual(3, (event: ItemRowsInput["event"], item: string, seq: number): ItemRowsInput => ({
  key: "org_prairie",
  route: undefined,
  source: Item.ref(item),
  event,
  envelope: {
    id: item,
    stream: `Item/${item}`,
    seq,
    at: DateTime.makeUnsafe(Date.UTC(2026, 10, 29)),
    commandId: `command-${seq}`,
    correlationId: `command-${seq}`
  },
  state: undefined,
  position: seq
}))

/** The input the host hands the handler for the bolt's event at `seq`, its `seq`th. */
const input: {
  (seq: number): (event: ItemRowsInput["event"]) => ItemRowsInput
  (event: ItemRowsInput["event"], seq: number): ItemRowsInput
} = dual(2, (event: ItemRowsInput["event"], seq: number): ItemRowsInput => inputOf(event, bolt, seq))

/**
 * Hands each batch to the handler `ItemRowsLive` builds over the twin, in order, and answers what the twin holds. The
 * handler asks for the runtime it runs in and reads nothing of it, so the library's empty one is given.
 */
const handed = (...batches: ReadonlyArray<ReadonlyArray<ItemRowsInput>>): Effect.Effect<ItemRowsState> =>
  Effect.scoped(
    Effect.gen(function* () {
      const built = yield* Layer.build(ItemRowsLive.pipe(Layer.provideMerge(itemRowsMemory)))
      const runtime = yield* Layer.build(RuntimeContext.phantom)
      const projection = Context.get(built, ItemRows)
      yield* Effect.forEach(batches, (batch) => projection.handle(batch).pipe(Effect.provideContext(runtime)), {
        concurrency: 1,
        discard: true
      })
      return yield* Ref.get(Context.get(built, ItemRowsMemory).ref)
    })
  )

describe("ItemRows, each event handed twice to its handler", () => {
  it.effect(
    "one ItemCreated handed twice writes one row, and the second hand writes nothing over a later replace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const create = input(created, 1)
      const once = yield* handed([create], [create])
      expect(HashMap.size(once.rows)).toBe(1)
      expect(HashMap.get(once.rows, bolt)).toEqual(O.some(rowAsFirst))
      // Handed again after the replace was written, as a batch tried again from its start is.
      const late = yield* handed([create], [input(replaced, 2)], [create])
      expect(HashMap.size(late.rows)).toBe(1)
      expect(HashMap.get(late.rows, bolt)).toEqual(
        O.some(ItemRow.make(Struct.assign(rowAsFirst, { fields: asSecond, version: "v2" })))
      )
    })
  )

  it.effect(
    "a create that carries the date its item was stored on writes that date, not its commit's, and a rebuild writes it again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stored = DateTime.makeUnsafe("2026-01-05T09:00:00Z")
      const seeded = input(
        ItemCreated.Event.make({
          organizationId: "org_prairie",
          createdBy: "ana",
          importId: first,
          confirm: "confirm-1",
          row: 7,
          part: 0,
          fields: asFirst,
          version: "v1",
          createdOn: CreatedOn.cases.On.make({ at: stored })
        }),
        1
      )
      const committed = input(created, 1)
      // What each create writes: the date it carries, and a create with no date its commit's.
      expect(
        A.map([writeOf(seeded), writeOf(committed)], (write) => (ItemRowWrite.guards.Created(write) ? write.at : null))
      ).toEqual([stored, committed.envelope.at])
      const once = yield* handed([seeded], [seeded])
      expect(O.map(HashMap.get(once.standing, bolt), (standing) => standing.createdAt)).toEqual(O.some(stored))
      // The rows written again from the same events, on a store that holds nothing: the same date.
      const rebuilt = yield* handed([seeded])
      expect(rebuilt.standing).toEqual(once.standing)
    })
  )

  it.effect(
    "one ItemReplaced handed twice keeps one copy, holding what was there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const replace = input(replaced, 2)
      const state = yield* handed([input(created, 1), replace], [input(created, 1), replace])
      expect(state.copies).toEqual([copyOfFirst])
      expect(HashMap.get(state.rows, bolt)).toEqual(
        O.some(ItemRow.make(Struct.assign(rowAsFirst, { fields: asSecond, version: "v2" })))
      )
    })
  )

  it.effect(
    "an ItemReplaced then an ItemRestored leaves the row and its version as before the replace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const restore = input(restored, 3)
      const state = yield* handed([input(created, 1), input(replaced, 2), restore], [restore])
      expect(HashMap.get(state.rows, bolt)).toEqual(O.some(rowAsFirst))
      expect(state.copies).toEqual([ReplacedCopy.make(Struct.assign(copyOfFirst, { restored: true }))])
    })
  )

  it.effect(
    "one ItemEdited handed twice writes the record, the aisle label and the version once, and keeps no copy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const edit = input(edited, 2)
      const state = yield* handed([input(created, 1), edit, edit], [edit])
      expect(O.map(HashMap.get(state.standing, bolt), (row) => row.revision)).toEqual(O.some(2))
      expect(A.fromIterable(HashMap.values(state.editLines))).toMatchObject([
        {
          actorId: "ana",
          operator: O.some("Casey"),
          createdAt: edit.envelope.at,
          action: "ItemEdited",
          detail: "",
          fact: O.some(ActivityFact.cases.ItemEdited.make({ sku: prairie.sku, name: "Steel Bolt, zinc plated" }))
        }
      ])
      expect(HashMap.get(state.rows, bolt)).toEqual(
        O.some(ItemRow.make(Struct.assign(rowAsFirst, { fields: asEdited, aisle: "A-12", version: "e1" })))
      )
      expect(state.copies).toEqual([])
      expect(HashSet.size(state.marks)).toBe(2)
      // Handed again after a later import replaced the item: the edit is already written, and the label stays.
      const later = ItemReplaced.Event.make(Struct.assign(replaced, { was: asEdited, wasVersion: "e1" }))
      const late = yield* handed([input(created, 1), edit], [input(later, 3)], [edit])
      expect(late.editLines).toEqual(state.editLines)
      expect(HashMap.get(late.rows, bolt)).toEqual(
        O.some(ItemRow.make(Struct.assign(rowAsFirst, { fields: asSecond, aisle: "A-12", version: "v2" })))
      )
    })
  )

  it.effect(
    "an ItemRemoved deletes the row, and handed again after a later create deletes nothing more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const remove = input(removed, 2)
      const state = yield* handed([input(created, 1), remove], [input(created, 3)], [remove])
      // The create at 3 brought the bolt back; the removal at 2, handed again, is already written.
      expect(HashMap.get(state.rows, bolt)).toEqual(O.some(rowAsFirst))
      const gone = yield* handed([input(created, 1), remove])
      expect(HashMap.size(gone.rows)).toBe(0)
    })
  )
})

// A second item of the same organization, and the bolt's SKU in another organization.
const nut = itemKeyOf({ organizationId: "org_prairie", sku: "NUT-0007" })
const nutCreated = ItemCreated.Event.make(
  Struct.assign(created, { row: 8, fields: '{"sku":"NUT-0007"}', version: "n1" })
)
const nutRemoved = ItemRemoved.Event.make({ importId: first })
const lakesideBolt = itemKeyOf({ organizationId: "org_lakeside", sku: "BLT-0042" })

describe("ItemRows, one organization's batch of several items", () => {
  it.effect(
    "two items' events in one batch, the bolt's in their order, write what each item's events say",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* handed([
        input(created, 1),
        inputOf(nutCreated, nut, 1),
        input(replaced, 2),
        inputOf(nutRemoved, nut, 2),
        input(restored, 3)
      ])
      expect(HashMap.get(state.rows, bolt)).toEqual(O.some(rowAsFirst))
      expect(HashMap.has(state.rows, nut)).toBe(false)
      expect(state.copies).toEqual([ReplacedCopy.make(Struct.assign(copyOfFirst, { restored: true }))])
    })
  )

  it.effect(
    "a mixed batch handed twice writes once, and so does one handed again over a later batch it overlaps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const mixed = [input(created, 1), inputOf(nutCreated, nut, 1), input(replaced, 2)]
      const twice = yield* handed(mixed, mixed)
      expect(twice.copies).toEqual([copyOfFirst])
      expect(HashMap.size(twice.rows)).toBe(2)
      expect(HashSet.size(twice.marks)).toBe(3)
      // The first batch handed again after a later one, starting inside it: the nut's removal stays written.
      const overlapping = yield* handed(mixed, [inputOf(nutRemoved, nut, 2), input(restored, 3)], [...mixed])
      expect(HashMap.get(overlapping.rows, bolt)).toEqual(O.some(rowAsFirst))
      expect(HashMap.has(overlapping.rows, nut)).toBe(false)
      expect(overlapping.copies).toEqual([ReplacedCopy.make(Struct.assign(copyOfFirst, { restored: true }))])
    })
  )

  it("routes every item's events to the organization its instance names: 70 new items, one key", () => {
    const route = ItemRows.definition.keyOf?.Item
    if (typeof route !== "function") return expect.fail("ItemRows routes the Item's events by keyOf")
    const keyOfItem = (item: string) =>
      route({ event: created, source: Item.ref(item), state: undefined, envelope: inputOf(created, item, 1).envelope })
    const items = A.makeBy(70, (index) => itemKeyOf({ organizationId: "org_prairie", sku: `BBB-${index + 1}` }))
    expect(A.dedupe(A.map(items, keyOfItem))).toEqual(["org_prairie"])
    expect(keyOfItem(lakesideBolt)).toBe("org_lakeside")
  })

  it.effect(
    "one batch of 70 items' creates is one write of the store, and stores 70 rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const writes = yield* Ref.make(0)
      const counted = ItemRowStore.pipe(
        Effect.service,
        Effect.map((inner) =>
          ItemRowStore.of({
            ...inner,
            write: dual(
              2,
              (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void, StorageUnavailable> =>
                writes.pipe(Ref.update(Num.increment), Effect.andThen(inner.write(self, organizationId)))
            )
          })
        ),
        Layer.effect(ItemRowStore),
        Layer.provideMerge(itemRowsMemory)
      )
      const built = yield* Layer.build(ItemRowsLive.pipe(Layer.provideMerge(counted)))
      const runtime = yield* Layer.build(RuntimeContext.phantom)
      const batch = A.makeBy(70, (index) => {
        const item = itemKeyOf({ organizationId: "org_prairie", sku: `BBB-${index + 1}` })
        return inputOf(ItemCreated.Event.make(Struct.assign(created, { row: index + 1 })), item, 1)
      })
      yield* Context.get(built, ItemRows).handle(batch).pipe(Effect.provideContext(runtime))
      const calls = yield* Ref.get(writes)
      const stored = yield* Ref.get(Context.get(built, ItemRowsMemory).ref)
      expect(calls).toBe(1)
      expect(HashMap.size(stored.rows)).toBe(70)
    }, Effect.scoped)
  )

  it.effect(
    "a batch with another organization's item dies, and writes none of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const built = yield* Layer.build(itemRowsMemory)
      const store = Context.get(built, ItemRowStore)
      const stray = inputOf(
        ItemCreated.Event.make(Struct.assign(created, { organizationId: "org_lakeside" })),
        lakesideBolt,
        1
      )
      const exit = yield* Effect.exit(store.write(A.map([inputOf(nutCreated, nut, 1), stray], writeOf), "org_prairie"))
      expect(Exit.hasDies(exit)).toBe(true)
      const state = yield* Ref.get(Context.get(built, ItemRowsMemory).ref)
      expect(HashMap.size(state.rows)).toBe(0)
      expect(HashSet.size(state.marks)).toBe(0)
    }, Effect.scoped)
  )
})

/**
 * The model on a memory host of its own, its projection writing to a twin the test reads, and a client of
 * `CatalogApi` whose every call acts as `ana`. `sent` sends a command and waits until `ItemRows` has handled its
 * events, then answers what the twin holds.
 */
const hosted = Effect.gen(function* () {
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
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const clients = yield* Layer.build(CatalogApi.layerClientInProcess.pipe(Layer.provide(over)))
  const client = Context.get(clients, CatalogApi.Client)
  const sent = Effect.fn("sent")(function* <E>(
    send: Effect.Effect<{ readonly stream: string; readonly version: number }, E>
  ): Effect.fn.Return<ItemRowsState, E | ConsistencyTimeout> {
    const receipt = yield* send
    yield* ItemRows.caughtUp(receipt).pipe(Effect.provideContext(model))
    return yield* Ref.get(Context.get(rows, ItemRowsMemory).ref)
  })
  return { client, sent }
})

describe("ItemRows on the memory host, from the item's own commands", () => {
  it.effect(
    "a create, a replace, its take-back and the first import's take-back leave the rows their events say",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ConsistencyTimeout
      | ItemNotFound
      | ChangedSince
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { client, sent } = yield* hosted
      const afterCreate = yield* sent(
        client.CreateItem({
          ...prairie,
          fields: asFirst,
          version: "v1",
          importId: first,
          confirm: "confirm-1",
          row: 7,
          part: 0,
          aisle: "",
          createdOn: CreatedOn.cases.AtCommit.make({})
        })
      )
      expect(HashMap.get(afterCreate.rows, bolt)).toEqual(O.some(rowAsFirst))

      const afterReplace = yield* sent(
        client.ReplaceItem({
          ...prairie,
          expect: "v1",
          fields: asSecond,
          version: "v2",
          importId: second,
          confirm: "confirm-2"
        })
      )
      expect(HashMap.get(afterReplace.rows, bolt)).toEqual(
        O.some(ItemRow.make(Struct.assign(rowAsFirst, { fields: asSecond, version: "v2" })))
      )
      expect(afterReplace.copies).toEqual([copyOfFirst])

      const afterRestore = yield* sent(
        client.RestoreItem({ ...prairie, after: "v2", fields: asFirst, version: "v1", importId: second })
      )
      expect(HashMap.get(afterRestore.rows, bolt)).toEqual(O.some(rowAsFirst))

      const afterRemove = yield* sent(client.RemoveItem({ ...prairie, after: "v1", importId: first }))
      expect(HashMap.size(afterRemove.rows)).toBe(0)
    }, Effect.scoped)
  )
})
