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

/** An empty confirm plan store, keeping each organization's first plan for a command id. */
export const ConfirmPlanStoreMemory: Layer.Layer<ConfirmPlanStore> = Layer.effect(
  ConfirmPlanStore,
  Effect.gen(function* () {
    const plans = yield* Ref.make(HashMap.empty<string, HashMap.HashMap<ConfirmId, StagedConfirmPlan>>())
    const get: ConfirmPlanStoreShape["get"] = ({ organizationId, commandId }) =>
      Effect.map(Ref.get(plans), (stored) => O.flatMap(HashMap.get(stored, organizationId), HashMap.get(commandId)))
    const stage: ConfirmPlanStoreShape["stage"] = ({ organizationId, plan }) =>
      Ref.modify(plans, (stored) => {
        const organization = O.match(HashMap.get(stored, organizationId), {
          onNone: HashMap.empty<ConfirmId, StagedConfirmPlan>,
          onSome: (present) => present
        })
        return O.match(HashMap.get(organization, plan.commandId), {
          onNone: () => [plan, HashMap.set(stored, organizationId, HashMap.set(organization, plan.commandId, plan))],
          onSome: (first) => [first, stored]
        })
      })
    return ConfirmPlanStore.of({ stage, get })
  })
)
