/**
 * Hosts the usage and catalog models on Durable Objects. The site reaches the Worker over a private service binding.
 * Both models share a platform and workflow engine, including receipt retention and deployment backfill limits.
 * The Worker resolves each session against the site’s database and sends telemetry to the stage’s collector.
 *
 * **Details**
 *
 * decision: 2026-11-26-separate-model-worker
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"

import { address } from "./Address.data.ts"
import { backfillWait } from "./BackfillWait.data.ts"
import { bindingsFromStack } from "./Bindings.rules.ts"
import { ConfirmPlanSweep } from "./ConfirmPlanSweep.host.ts"
import { modelServices } from "./ModelServices.layer.ts"
import { modelsWorker } from "./Models.host.ts"
import { modelRetention } from "./Retention.data.ts"

/**
 * The bindings the stack gives this Worker beyond its own Durable Objects (`Bindings.rules.ts`), from the one entry the stack
 * may import (the boundaries law's row for the model's Worker).
 *
 * @category services
 */
export { ModelWorkerEnv } from "./Bindings.rules.ts"

/** The optional Worker name assigned by the stack.
 *
 * @category services
 */
export { ModelWorkerName } from "./Bindings.rules.ts"

/** Build the binding map supplied by the stack.
 *
 * @category constructors
 */
export { modelWorkerEnv } from "./Bindings.rules.ts"

/** The collector the stack gives this Worker (`Telemetry.layer.ts`), and its schema, from the same one entry. */
/**
 * Where the model's Worker sends its own telemetry
 *
 * **Details**
 *
 * The collector the stack gives this Worker (`Telemetry.layer.ts`), and its schema, from the same one entry.
 *
 * @category models
 */
export { Collector } from "./Telemetry.layer.ts"

/** Supply the telemetry collector used by the model Worker.
 *
 * @category services
 */
export { ModelWorkerCollector } from "./Telemetry.layer.ts"

/** The fraction of request traces selected for export.
 *
 * @category constants
 */
export { traceSamplingRate } from "./TraceSampling.config.ts"

/**
 * The platform of every model of the Worker: Cloudflare's Durable Objects, one set of options (receipts kept for
 * ever, `Retention.data.ts`; a deploy waits up to the stated time for a new view to be filled, `BackfillWait.data.ts`), with the
 * Web Crypto random source, which `Domain.InMemory` provides itself to a test.
 */
const DurableObjects = DomainCloudflare.layerDurableObjects({
  retention: modelRetention,
  backfillTimeout: backfillWait
}).pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

const ModelRuntime = Effect.gen(function* () {
  const services = yield* modelServices(DurableObjects).pipe(Layer.build)
  yield* ConfirmPlanSweep.pipe(Effect.provideContext(services))
  return yield* modelsWorker.pipe(Effect.provideContext(services))
}).pipe(Effect.scoped)

/**
 * Declares the model Worker and its Durable Object classes. Each model name identifies persisted state, so
 * renaming a deployed model selects a fresh namespace. The stack supplies the database and signing secret.
 *
 * @category programs
 */
export default class ModelWorker extends Cloudflare.Worker<ModelWorker>()(
  "ModelWorker",
  bindingsFromStack({
    main: import.meta.url,
    ...address,
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, invocationLogs: true }
    }
  }),
  ModelRuntime
) {}
