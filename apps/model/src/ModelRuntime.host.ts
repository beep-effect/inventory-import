/**
 * The model Worker's runtime: every model on Cloudflare's Durable Objects, the confirm-plan sweep and the Worker's
 * `fetch`. The Worker's entry loads this module on its first event, so Cloudflare's startup check evaluates only the
 * entry's class declarations and bindings.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"

import { backfillWait } from "./BackfillWait.data.ts"
import {
  ConfirmPlanSweep,
  ConfirmPlanSweepLauncher,
  confirmPlanSweepCron,
  confirmPlanSweepLauncher,
  startScheduledConfirmPlanSweep
} from "./ConfirmPlanSweep.host.ts"
import { modelServices } from "./ModelServices.layer.ts"
import { modelsWorker } from "./Models.host.ts"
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

/**
 * Build the Worker's services, declare its Durable Object and Workflow classes, attach the hourly confirm-plan sweep
 * cron trigger and answer with the models' `fetch`.
 *
 * **Details**
 *
 * Alchemy runs this once at plan time, where it discovers every class and cron trigger the deploy uploads, and once
 * per isolate on the Worker's first event. Its scope is never closed: each model's Api runs its RPC dispatcher in it,
 * and a closed scope would leave every later request waiting on a stopped dispatcher. Since the scope stays open, the
 * cron source is built fresh: a memoized one would outlive the run that built it and attach this run's trigger to an
 * earlier run's Worker.
 *
 * @category programs
 */
export const modelRuntime = Effect.gen(function* () {
  const services = yield* modelServices(DurableObjects).pipe(Layer.build)
  const cron = yield* Cloudflare.Workers.CronEventSourceLive.pipe(Layer.fresh, Layer.build)
  const sweep = yield* ConfirmPlanSweep.pipe(Effect.provideContext(services))
  const sweepContext = Context.add(services, ConfirmPlanSweepLauncher, confirmPlanSweepLauncher(sweep))
  yield* Cloudflare.Workers.cron(confirmPlanSweepCron, (controller) =>
    startScheduledConfirmPlanSweep(controller).pipe(Effect.provideContext(sweepContext))
  ).pipe(Effect.provideContext(cron))
  return yield* modelsWorker.pipe(Effect.provideContext(services))
}).pipe(Effect.provideServiceEffect(Scope.Scope, Scope.make()))
