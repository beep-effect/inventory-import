/**
 * The model Worker's runtime: every model on Cloudflare's Durable Objects, the confirm-plan sweep, the daily closing
 * of the day's model calls, the seed of the items stored before the model, the finishing of cut-off confirms, the
 * hourly probe recheck and the Worker's `fetch`. The Worker's entry loads this module on its first event, so
 * Cloudflare's startup check evaluates only the entry's class declarations and bindings.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"

import { probeRecheckCron, recheckOnCron } from "@inventory/knowledge-host/ProbeRecheck"

import { backfillWait } from "./BackfillWait.data.ts"
import {
  ConfirmPlanSweep,
  ConfirmPlanSweepLauncher,
  confirmPlanSweepCron,
  confirmPlanSweepLauncher,
  startScheduledConfirmPlanSweep
} from "./ConfirmPlanSweep.host.ts"
import { cutOffConfirmCron, finishConfirmsOnCron } from "./CutOffConfirms.host.ts"
import { closeDaysOnCron, dayCloseCron } from "./DayClose.host.ts"
import { itemSeedCron, seedItemsOnCron } from "./ItemSeed.host.ts"
import { modelServices } from "./ModelServices.layer.ts"
import { HostedModels, modelsWorker } from "./Models.host.ts"
import { modelRetention } from "./Retention.data.ts"

/**
 * The platform of every model of the Worker: Cloudflare's Durable Objects, one set of options (receipts kept for
 * ever, `Retention.data.ts`; a deploy waits up to the stated time for a new view to be filled, `BackfillWait.data.ts`), with the
 * Web Crypto random source, which `Domain.InMemory` provides itself to a test.
 */
const DurableObjects = DomainCloudflare.layerDurableObjects({
  retention: modelRetention,
  backfillTimeout: backfillWait
}).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

/** The runtime's work, in the scope `modelRuntime` opens for it. */
const runtimeIn = Effect.gen(function* () {
  const services = yield* modelServices(DurableObjects).pipe(Layer.build)
  const cron = yield* Cloudflare.Workers.CronEventSourceLive.pipe(Layer.fresh, Layer.build)
  const sweep = yield* ConfirmPlanSweep.pipe(Effect.provideContext(services))
  const sweepContext = Context.add(services, ConfirmPlanSweepLauncher, confirmPlanSweepLauncher(sweep))
  yield* Cloudflare.Workers.cron(confirmPlanSweepCron, (controller) =>
    startScheduledConfirmPlanSweep(controller).pipe(Effect.provideContext(sweepContext))
  ).pipe(Effect.provideContext(cron))
  yield* Cloudflare.Workers.cron(dayCloseCron, () => closeDaysOnCron().pipe(Effect.provideContext(services))).pipe(
    Effect.provideContext(cron)
  )
  yield* Cloudflare.Workers.cron(itemSeedCron, () => seedItemsOnCron().pipe(Effect.provideContext(services))).pipe(
    Effect.provideContext(cron)
  )
  yield* Cloudflare.Workers.cron(cutOffConfirmCron, () =>
    finishConfirmsOnCron().pipe(Effect.provideContext(services))
  ).pipe(Effect.provideContext(cron))
  // The recheck sends its challenges to the knowledge model this Worker hosts, and reads its stores and probes.
  const recheckContext = Context.merge(services, Context.get(services, HostedModels).knowledge)
  yield* Cloudflare.Workers.cron(probeRecheckCron, () =>
    recheckOnCron().pipe(Effect.provideContext(recheckContext))
  ).pipe(Effect.provideContext(cron))
  return yield* modelsWorker.pipe(Effect.provideContext(services))
})

/**
 * Build the Worker's services, declare its Durable Object and Workflow classes, attach the hourly confirm-plan sweep
 * cron trigger, the daily day-close cron trigger, the item seed's cron trigger, the cut-off confirms' cron trigger and
 * the hourly probe recheck's cron trigger, and answer with the models' `fetch`.
 *
 * **Details**
 *
 * Alchemy runs this once at plan time, where it discovers every class and cron trigger the deploy uploads, and once
 * per isolate on the Worker's first event. Once built, its scope is never closed: each model's Api runs its RPC
 * dispatcher in it, and a closed scope would leave every later request waiting on a stopped dispatcher. Since the
 * scope stays open, the cron source is built fresh: a memoized one would outlive the run that built it and attach this
 * run's trigger to an earlier run's Worker. If building fails, the scope is closed with what was built into it.
 *
 * @category programs
 */
export const modelRuntime = Effect.uninterruptibleMask((restore) =>
  Effect.flatMap(Scope.make(), (scope) =>
    restore(runtimeIn).pipe(
      Effect.provideService(Scope.Scope, scope),
      // Built, the scope lives as long as the isolate. Unbuilt, what was built into it is closed.
      Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
    )
  )
)
