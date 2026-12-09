/**
 * The model Worker's runtime: every model on Cloudflare's Durable Objects, the confirm-plan sweep and the Worker's
 * `fetch`. The Worker's entry loads this module on its first event, so Cloudflare's startup check evaluates only the
 * entry's class declarations and bindings.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"

import { backfillWait } from "./BackfillWait.data.ts"
import { ConfirmPlanSweep } from "./ConfirmPlanSweep.host.ts"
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
 * Build the Worker's services, declare its Durable Object and Workflow classes, start the confirm-plan sweep and
 * answer with the models' `fetch`.
 *
 * **Details**
 *
 * Alchemy runs this once at plan time, where it discovers every class the deploy uploads, and once per isolate on
 * the Worker's first event.
 *
 * @category programs
 */
export const modelRuntime = Effect.gen(function* () {
  const services = yield* modelServices(DurableObjects).pipe(Layer.build)
  yield* ConfirmPlanSweep.pipe(Effect.provideContext(services))
  return yield* modelsWorker.pipe(Effect.provideContext(services))
}).pipe(Effect.scoped)
