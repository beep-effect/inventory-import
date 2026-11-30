/** Workerd entrypoint that runs the production sweep through Alchemy's Workflow bridge. */

import { WorkflowEntrypoint } from "cloudflare:workers"

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Tracer from "effect/Tracer"

import * as Cloudflare from "@alchemy.run/cloudflare"
import type { WorkflowStep } from "@alchemy.run/cloudflare/Workflows"
import * as Domain from "@alchemy.run/domain"

import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { ExpiringConfirmPlan } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { HostedModels, modelsOn } from "@inventory/model-app/Models"

import { makeConfirmPlanSweep } from "../../src/ConfirmPlanSweep.host.ts"
import { CatalogTwins, PeopleStillIn } from "../support/binding.ts"
import { importId, missing, organizationId, second } from "../support/sweepPlans.ts"

const Hosted = modelsOn({ platform: Domain.InMemory, sessions: PeopleStillIn, catalogStores: CatalogTwins })

const makeSweep = Effect.gen(function* () {
  const models = yield* HostedModels
  const imports = Context.get(models.catalog, Import)
  const memory = yield* ConfirmPlanStore
  const remaining = yield* Ref.make<ReadonlyArray<ExpiringConfirmPlan>>([missing, second])
  const plans = ConfirmPlanStore.of({
    ...memory,
    expired: Effect.fn("ConfirmPlanStore.expired")((page) =>
      O.match(page.after, { onNone: () => Effect.succeed([missing, second]), onSome: () => Effect.succeed([]) })
    ),
    removeExpired: Effect.fn("ConfirmPlanStore.removeExpired")((plan) =>
      Ref.update(
        remaining,
        A.filter((candidate) => candidate.generation !== plan.generation)
      )
    )
  })
  const sweep = yield* makeConfirmPlanSweep.pipe(Effect.provideService(ConfirmPlanStore, plans))
  return Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly authorizations: number; readonly remaining: ReadonlyArray<string> },
    never,
    WorkflowStep
  > {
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
    return { authorizations, remaining: A.map(plans, (plan) => plan.generation) }
  })
})

const Sweep = Cloudflare.Workflow("Sweep", makeSweep)

const entrypoint = Cloudflare.Worker(
  "SweepWorker",
  {},
  Effect.gen(function* () {
    const services = yield* Layer.build(Layer.merge(Hosted, ConfirmPlanStoreMemory))
    yield* Sweep.pipe(Effect.provideContext(services))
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
export default {}
