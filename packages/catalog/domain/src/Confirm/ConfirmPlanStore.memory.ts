/**
 * A confirm plan store for the in-process host.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import type { ConfirmPlanStoreShape } from "./ConfirmPlanStore.port.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import type { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"

/** An empty confirm plan store, keeping each command id's first plan. */
export const ConfirmPlanStoreMemory: Layer.Layer<ConfirmPlanStore> = Layer.effect(
  ConfirmPlanStore,
  Effect.gen(function* () {
    const plans = yield* Ref.make(HashMap.empty<ConfirmId, StagedConfirmPlan>())
    const get: ConfirmPlanStoreShape["get"] = (commandId) => Effect.map(Ref.get(plans), HashMap.get(commandId))
    const stage: ConfirmPlanStoreShape["stage"] = (plan) =>
      Ref.modify(plans, (stored) =>
        O.match(HashMap.get(stored, plan.commandId), {
          onNone: () => [plan, HashMap.set(stored, plan.commandId, plan)],
          onSome: (first) => [first, stored]
        })
      )
    return ConfirmPlanStore.of({ stage, get })
  })
)
