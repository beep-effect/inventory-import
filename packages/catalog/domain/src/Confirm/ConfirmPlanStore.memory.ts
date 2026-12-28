/**
 * A confirm plan store for the in-process host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ownValue } from "@inventory/kernel/Invariant"

import { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedChange, PlannedRow } from "../values/PlannedRow.value.ts"
import type { ConfirmPlanStoreShape } from "./ConfirmPlanStore.port.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { ExpiringConfirmPlan } from "./values/ExpiringConfirmPlan.value.ts"
import { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"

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
    DateTime.Equivalence(key.stagedAt, candidate.stagedAt)

const expiryOrder = Order.combineAll([
  Order.mapInput(Order.String, (key: ExpiringConfirmPlan) => key.organizationId),
  Order.mapInput(DateTime.Order, (key: ExpiringConfirmPlan) => key.stagedAt),
  Order.mapInput(Order.String, (key: ExpiringConfirmPlan) => key.commandId)
])

const storedChanges = S.Array(StoredJsonChange).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
const storedRows = Effect.fn("ConfirmPlanStore.storedRows")(function* (row: PlannedRow): Effect.fn.Return<PlannedRow> {
  if (PlannedRow.guards.Already(row) || PlannedRow.guards.NotImported(row)) return row
  const changes = yield* storedChanges
    .encodeEffect(A.map(row.changes, ({ change }) => change))
    .pipe(
      Effect.flatMap(storedChanges.decodeEffect),
      ownValue("ConfirmPlanStore.stage: the plan's changes did not round-trip through the D1 change codec")
    )
  const saved = A.zipWith(row.changes, changes, (entry, change) => PlannedChange.make(Struct.assign(entry, { change })))
  return PlannedRow.guards.Ready(row)
    ? PlannedRow.cases.Ready.make(Struct.assign(row, { changes: saved }))
    : PlannedRow.cases.Update.make(Struct.assign(row, { changes: saved }))
})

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
      plans.pipe(
        Ref.get,
        Effect.map((stored) =>
          stored.pipe(
            HashMap.get(organizationId),
            O.flatMap(HashMap.get(commandId)),
            O.map((stored) => stored.plan)
          )
        )
      )
    const stage: ConfirmPlanStoreShape["stage"] = Effect.fn("ConfirmPlanStore.stage")(function* ({
      organizationId,
      plan
    }): Effect.fn.Return<StagedConfirmPlan> {
      const stagedAt = yield* DateTime.now
      const generation = yield* secure.uuidV4()
      const key = ExpiringConfirmPlan.make({
        organizationId,
        commandId: plan.commandId,
        importId: plan.plan.draft,
        stagedAt,
        generation
      })
      const rows = yield* Effect.forEach(plan.plan.rows, storedRows, { concurrency: 1 })
      const saved = StagedConfirmPlan.make(
        Struct.assign(plan, { plan: ConfirmPlan.make(Struct.assign(plan.plan, { rows })) })
      )
      return yield* Ref.modify(plans, (stored) => {
        const organization = HashMap.get(stored, organizationId)
        const first = O.flatMap(organization, HashMap.get(plan.commandId))
        if (O.isSome(first)) return [first.value.plan, stored]
        const entry = { plan: saved, key, kept: false }
        const staged = O.match(organization, {
          onNone: () => HashMap.make([plan.commandId, entry]),
          onSome: HashMap.set(plan.commandId, entry)
        })
        return [saved, HashMap.set(stored, organizationId, staged)]
      })
    })
    const plansOf = (organizationId: string) =>
      plans.pipe(
        Ref.get,
        Effect.map((stored) =>
          stored.pipe(
            HashMap.get(organizationId),
            O.toArray,
            A.flatMap((organization) => pipe(organization, HashMap.values, A.fromIterable))
          )
        )
      )
    // This store holds no count of the items written, so the import of every plan it holds is answered, kept or not.
    const unwritten: ConfirmPlanStoreShape["unwritten"] = ({ organizationId, except }) =>
      Effect.map(plansOf(organizationId), (stored) =>
        pipe(
          stored,
          A.map(({ key }) => key.importId),
          A.filter((importId) => importId !== except),
          A.dedupe
        )
      )
    // Nor does it hold what became of a press, so each press of the import whose plan is not kept is answered.
    const waiting: ConfirmPlanStoreShape["waiting"] = ({ organizationId, importId }) =>
      Effect.map(plansOf(organizationId), (stored) =>
        pipe(
          stored,
          A.filter(({ kept, key }) => !kept && key.importId === importId),
          A.map(({ key }) => key.commandId)
        )
      )
    const expired: ConfirmPlanStoreShape["expired"] = ({ before, after, take }) =>
      plans.pipe(
        Ref.get,
        Effect.map((stored) =>
          pipe(
            stored,
            HashMap.values,
            A.fromIterable,
            A.flatMap((organization) => pipe(organization, HashMap.values, A.fromIterable)),
            A.filter(({ kept }) => !kept),
            A.map(({ key }) => key),
            A.filter(
              (key) =>
                DateTime.isLessThan(key.stagedAt, before) && !O.exists(after, (cursor) => expiryOrder(key, cursor) <= 0)
            ),
            A.sort(expiryOrder),
            A.take(take)
          )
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
          organization.pipe(
            HashMap.get(candidate.commandId),
            O.exists((entry) => !entry.kept && sameGeneration(candidate)(entry))
          )
            ? HashMap.remove(organization, candidate.commandId)
            : organization
        )
      )
    return ConfirmPlanStore.of({ stage, get, unwritten, waiting, expired, keepAccepted, removeExpired })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
