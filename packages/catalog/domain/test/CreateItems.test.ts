/**
 * The ready-row workflow on the same item and import aggregates their catalog hosts.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import { Activity } from "@inventory/kernel/Activity"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { ActivityId } from "@inventory/kernel/Ids"

import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { confirmTable, unstocked } from "./confirmFixture.ts"
import { as, marcus, stage } from "./support.ts"

class CreateItemsModel extends Domain.Model("CreateItemsModel", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [CreateItems]
}) {}

for (const competing of [false, true]) {
  it.effect(
    competing
      ? "counts a SKU another import stocked as already there and preserves that record on replay"
      : "writes each ready item once and marks the accepted import complete when the same run is requested twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const memory = InMemory.make({ manual: true })
      const planStore = Layer.provideMerge(
        CreateItemsModel.layer(Layer.merge(CreateItemsLive, ItemRowsLive)).pipe(Layer.provide(memory.layer)),
        Layer.merge(ConfirmPlanStoreMemory, itemRowsMemory)
      )
      const model = yield* Layer.build(planStore).pipe(Effect.orDie)
      const imports = Context.get(model, Import)
      const items = Context.get(model, Item)
      const sagas = Context.get(model, CreateItems)
      const plans = Context.get(model, ConfirmPlanStore)
      const importId = ImportId.make("00000000-0000-4000-8000-000000000018")
      const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000019")
      const organizationId = "org_prairie"
      const by = "ana"
      const key = `${organizationId}/${confirmId}`
      const ref = Import.ref(importId)
      const plan = confirmPlan({
        draft: importId,
        review: unstocked,
        authors: {}
      })
      yield* plans.stage({
        organizationId,
        plan: StagedConfirmPlan.make({
          commandId: confirmId,
          seen: 0,
          planAt: 0,
          shown: "the plan",
          digest: "the plan",
          plan,
          replacements: []
        })
      })
      yield* imports
        .import(
          ref,
          [
            ImportStaged.Event.make({ organizationId, fileName: "confirm.csv", rows: 4, columns: "by heading", by }),
            ImportConfirmed.Event.make({
              change: 1,
              plan: confirmId,
              by,
              created: 3,
              updated: 0,
              already: 0,
              notImported: 1
            })
          ],
          { commandId: "prepare-test" }
        )
        .pipe(Effect.orDie)
      const crateRef = Item.ref(`${organizationId}/AAA-0001`)
      const stock = {
        organizationId,
        createdBy: "another editor",
        importId: ImportId.make("00000000-0000-4000-8000-000000000020"),
        confirm: "competing-confirm",
        row: 2,
        part: 0,
        fields: '{"sku":"AAA-0001","name":"Original Crate"}',
        version: "competing-version"
      }
      if (competing) {
        yield* items
          .import(crateRef, [ItemCreated.Event.make(stock)], { commandId: "stock-competing-crate" })
          .pipe(Effect.orDie)
      }
      const before = yield* items.get(crateRef)
      const input = { importId, organizationId, confirmId, by }
      const first = yield* sagas.start(key, input)
      const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
      yield* Effect.repeat(tick, { times: 5 })
      const result = yield* first.status
      const replay = yield* sagas.start(key, input)
      yield* memory.control.drain
      const replayed = yield* replay.status
      const finished = yield* imports.get(ref)
      const crate = yield* items.get(crateRef)
      expect(replayed).toEqual(result)
      expect(result).toMatchObject({
        result: { created: competing ? 2 : 3, updated: 0, already: competing ? 1 : 0, notImported: 1 }
      })
      expect(finished).toMatchObject({ confirmedAt: 1, writtenAt: 1 })
      expect(crate).toMatchObject({ status: "Stored", organizationId })
      if (competing) {
        expect(crate).toEqual(before)
        expect(crate).toMatchObject({ fields: stock.fields, version: stock.version, createdBy: stock.createdBy })
      }
      const stored = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
      expect(HashMap.size(stored.rows)).toBe(3)
      expect(A.map(memory.control.commits, ({ aggregate }) => aggregate)).toEqual(
        competing ? ["Item", "Item", "Import"] : ["Item", "Item", "Item", "Import"]
      )
    }, Effect.scoped)
  )
}

layer(Layer.merge(catalogMemory, SecureRandom.layerWebCrypto))("the memory confirm write", (it) => {
  it.effect(
    "pairs each supplied item id with the item from the corresponding ready row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof stage>>,
      Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const staged = yield* stage(confirmTable).pipe(as(marcus))
      const store = yield* ImportStore
      const items = yield* itemsEndpoints
      const itemIds = [
        ItemId.make("00000000-0000-4000-8000-000000000091"),
        ItemId.make("00000000-0000-4000-8000-000000000092"),
        ItemId.make("00000000-0000-4000-8000-000000000093")
      ]
      const plan = confirmPlan({ draft: staged.id, review: unstocked, authors: {} })
      const audit = Activity.make({
        id: ActivityId.make("00000000-0000-4000-8000-000000000095"),
        organizationId: marcus.organizationId,
        actorId: marcus.id,
        actorName: marcus.name,
        action: "Imported items",
        detail: "Created 3 items from confirm.csv",
        agent: O.none(),
        createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z")
      })
      yield* store.commit(
        ConfirmWrite.make({
          draft: staged.id,
          fileName: confirmTable.fileName,
          confirm: ConfirmId.make("00000000-0000-4000-8000-000000000094"),
          expected: staged.revision,
          plan,
          itemIds,
          unsaved: DecisionDelta.make({ set: {}, clear: [] }),
          read: noItemsRead,
          audit
        })
      )
      const stored = yield* items.list().pipe(as(marcus))
      expect(A.map(stored, (item) => [item.sku, item.id])).toEqual([
        ["AAA-0001", itemIds[0]],
        ["AAA-0002", itemIds[1]],
        ["AAA-0003", itemIds[2]]
      ])
    })
  )
})
