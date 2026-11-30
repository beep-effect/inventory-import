/**
 * The ready-row workflow on the same item and import aggregates their catalog hosts.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"

import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { unstocked } from "./confirmFixture.ts"

class CreateItemsModel extends Domain.Model("CreateItemsModel", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [CreateItems]
}) {}

it.effect(
  "writes each ready item once and marks the accepted import complete when the same run is requested twice",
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
    const input = { importId, organizationId, confirmId, by }
    const first = yield* sagas.start(key, input)
    const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(tick, { times: 5 })
    const result = yield* first.status
    const replay = yield* sagas.start(key, input)
    yield* memory.control.drain
    const replayed = yield* replay.status
    const finished = yield* imports.get(ref)
    const crate = yield* items.get(Item.ref(`${organizationId}/AAA-0001`))
    expect(replayed).toEqual(result)
    expect(result).toMatchObject({ result: { created: 3, updated: 0, already: 0, notImported: 1 } })
    expect(finished).toMatchObject({ confirmedAt: 1, writtenAt: 1 })
    expect(crate).toMatchObject({ status: "Stored", organizationId })
    const stored = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
    expect(HashMap.size(stored.rows)).toBe(3)
    expect(A.map(memory.control.commits, ({ aggregate }) => aggregate)).toEqual(["Item", "Item", "Item", "Import"])
  }, Effect.scoped)
)
