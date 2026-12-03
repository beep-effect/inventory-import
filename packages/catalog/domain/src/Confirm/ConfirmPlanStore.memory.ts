/**
 * A confirm plan store for the in-process host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import type { ConfirmPlanStoreShape } from "./ConfirmPlanStore.port.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { ExpiringConfirmPlan } from "./values/ExpiringConfirmPlan.value.ts"
import type { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"

interface StoredPlan {
  readonly plan: StagedConfirmPlan
  readonly key: ExpiringConfirmPlan
  readonly kept: boolean
}

const sameGeneration =
  (candidate: ExpiringConfirmPlan) =>
  ({ key }: StoredPlan): boolean =>
    key.generation === candidate.generation &&
    key.importId === candidate.importId &&
    key.stagedAt === candidate.stagedAt

const expiryOrder = Order.combineAll([
  Order.mapInput(Order.String, (key: ExpiringConfirmPlan) => key.organizationId),
  Order.mapInput(Order.Number, (key: ExpiringConfirmPlan) => key.stagedAt),
  Order.mapInput(Order.String, (key: ExpiringConfirmPlan) => key.commandId)
])

/**
 * An empty confirm plan store, keeping each organization's first plan for a command id.
 *
 * @category layers
 */
export const ConfirmPlanStoreMemory: Layer.Layer<ConfirmPlanStore> = Layer.effect(
  ConfirmPlanStore,
  Effect.gen(function* () {
    const secure = yield* SecureRandom.SecureRandom
    const plans = yield* Ref.make(HashMap.empty<string, HashMap.HashMap<ConfirmId, StoredPlan>>())
    const get: ConfirmPlanStoreShape["get"] = ({ organizationId, commandId }) =>
      Effect.map(Ref.get(plans), (stored) =>
        O.map(O.flatMap(HashMap.get(stored, organizationId), HashMap.get(commandId)), (stored) => stored.plan)
      )
    const stage: ConfirmPlanStoreShape["stage"] = Effect.fn("ConfirmPlanStore.stage")(function* ({
      organizationId,
      plan
    }): Effect.fn.Return<StagedConfirmPlan> {
      const stagedAt = yield* Clock.currentTimeMillis
      const generation = yield* secure.uuidV4()
      const key = ExpiringConfirmPlan.make({
        organizationId,
        commandId: plan.commandId,
        importId: plan.plan.draft,
        stagedAt,
        generation
      })
      return yield* Ref.modify(plans, (stored) => {
        const organization = HashMap.get(stored, organizationId)
        const first = O.flatMap(organization, HashMap.get(plan.commandId))
        if (O.isSome(first)) return [first.value.plan, stored]
        const entry = { plan, key, kept: false }
        const staged = O.match(organization, {
          onNone: () => HashMap.make([plan.commandId, entry]),
          onSome: HashMap.set(plan.commandId, entry)
        })
        return [plan, HashMap.set(stored, organizationId, staged)]
      })
    })
    const expired: ConfirmPlanStoreShape["expired"] = ({ before, after, take }) =>
      Effect.map(Ref.get(plans), (stored) =>
        pipe(
          stored,
          HashMap.values,
          A.fromIterable,
          A.flatMap((organization) => pipe(organization, HashMap.values, A.fromIterable)),
          A.filter(({ kept }) => !kept),
          A.map(({ key }) => key),
          A.filter((key) => key.stagedAt < before && !O.exists(after, (cursor) => expiryOrder(key, cursor) <= 0)),
          A.sort(expiryOrder),
          A.take(take)
        )
      )
    const keepAccepted: ConfirmPlanStoreShape["keepAccepted"] = (candidate) =>
      Ref.update(plans, (stored) =>
        HashMap.modify(stored, candidate.organizationId, (organization) =>
          HashMap.modify(organization, candidate.commandId, (entry) =>
            sameGeneration(candidate)(entry) ? { ...entry, kept: true } : entry
          )
        )
      )
    const removeExpired: ConfirmPlanStoreShape["removeExpired"] = (candidate) =>
      Ref.update(plans, (stored) =>
        HashMap.modify(stored, candidate.organizationId, (organization) =>
          O.exists(
            HashMap.get(organization, candidate.commandId),
            (entry) => !entry.kept && sameGeneration(candidate)(entry)
          )
            ? HashMap.remove(organization, candidate.commandId)
            : organization
        )
      )
    return ConfirmPlanStore.of({ stage, get, expired, keepAccepted, removeExpired })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
