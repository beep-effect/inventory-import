/** Workerd entrypoint that runs the production sweep through Alchemy's Workflow bridge. */

import { WorkflowEntrypoint } from "cloudflare:workers"

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Tracer from "effect/Tracer"

import * as Cloudflare from "@alchemy.run/cloudflare"
import type { WorkflowStep } from "@alchemy.run/cloudflare/Workflows"
import * as Domain from "@alchemy.run/domain"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { ExpiringConfirmPlan } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { makeConfirmPlanSweep } from "../../src/ConfirmPlanSweep.host.ts"
import { CatalogTwins, PeopleStillIn } from "../support/binding.ts"
import { importId, missing, organizationId, second } from "../support/sweepPlans.ts"

const Hosted = modelsOn({
  platform: Domain.InMemory,
  sessions: PeopleStillIn,
  catalogStores: CatalogTwins,
  accessStores: AccessModelStoresMemory,
  knowledgeStores: KnowledgeModelStoresMemory,
  receipts: processReceiptKey
})

/** What one sweep run returns: how many authorizations and removals it asked for, and the plans left. */
interface SweepOutput {
  readonly authorizations: number
  readonly removals: number
  readonly remaining: ReadonlyArray<string>
}

/** A sweep whose removal of `second` is refused, D1 failing in SQL as the D1 store says it, on its first `failures` attempts. */
const makeSweep = Effect.fn("makeSweep")(function* (
  failures: number
): Effect.fn.Return<() => Effect.Effect<SweepOutput, never, WorkflowStep>, never, HostedModels | ConfirmPlanStore> {
  const models = yield* HostedModels
  const imports = Context.get(models.catalog, Import)
  const memory = yield* ConfirmPlanStore
  const remaining = yield* Ref.make<ReadonlyArray<ExpiringConfirmPlan>>([missing, second])
  const removals = yield* Ref.make(0)
  const plans = ConfirmPlanStore.of({
    ...memory,
    expired: Effect.fn("ConfirmPlanStore.expired")((page) =>
      O.match(page.after, { onNone: () => Effect.succeed([missing, second]), onSome: () => Effect.succeed([]) })
    ),
    removeExpired: Effect.fn("ConfirmPlanStore.removeExpired")(function* (plan): Effect.fn.Return<
      void,
      StorageUnavailable
    > {
      const attempt = yield* Ref.getAndUpdate(removals, Num.increment)
      if (plan.generation === second.generation && attempt < failures) {
        return yield* StorageUnavailable.make({ during: "Write" })
      }
      yield* Ref.update(
        remaining,
        A.filter((candidate) => candidate.generation !== plan.generation)
      )
    })
  })
  const sweep = yield* makeConfirmPlanSweep.pipe(Effect.provideService(ConfirmPlanStore, plans))
  return Effect.fnUntraced(function* (): Effect.fn.Return<SweepOutput, never, WorkflowStep> {
    yield* imports
      .import(
        Import.ref(importId),
        [
          ImportStaged.Event.make({
            organizationId,
            fileName: "items.csv",
            rows: 1,
            columns: "by heading",
            by: "ana"
          })
        ],
        { commandId: "stage-sweep-fixture" }
      )
      .pipe(Effect.orDie)
    let authorizations = 0
    const tracer = Tracer.make({
      span: (options) => {
        if (options.name === "ConfirmPlanSweep.remove") authorizations += 1
        return new Tracer.NativeSpan(options)
      }
    })
    yield* sweep().pipe(Effect.withTracer(tracer))
    const plans = yield* Ref.get(remaining)
    const removed = yield* Ref.get(removals)
    return { authorizations, removals: removed, remaining: A.map(plans, (plan) => plan.generation) }
  })
})

const Sweep = Cloudflare.Workflow("Sweep", makeSweep(0))
const SweepD1 = Cloudflare.Workflow("SweepD1", makeSweep(2))

const entrypoint = Cloudflare.Worker(
  "SweepWorker",
  {},
  Effect.gen(function* () {
    const services = yield* Hosted.pipe(Layer.merge(ConfirmPlanStoreMemory), Layer.build)
    yield* Sweep.pipe(Effect.provideContext(services))
    yield* SweepD1.pipe(Effect.provideContext(services))
    return {}
  })
).pipe(
  Effect.provideService(
    Cloudflare.Providers,
    Cloudflare.Providers.of({ kind: "ProviderCollection", providers: {}, get: () => undefined })
  )
)
const stack = { name: "SweepWorker", stage: "test" }

// @ts-expect-error The bridge types its platform constructor inputs as unknown. Workerd supplies its native inputs.
export const SweepWorkflow = Cloudflare.makeWorkflowBridge(WorkflowEntrypoint, { stack, entrypoint })("Sweep")
// @ts-expect-error As above.
export const SweepD1Workflow = Cloudflare.makeWorkflowBridge(WorkflowEntrypoint, { stack, entrypoint })("SweepD1")
export default {}
