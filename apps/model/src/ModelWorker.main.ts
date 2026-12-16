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

import * as Cloudflare from "@alchemy.run/cloudflare"

import { address } from "./Address.data.ts"
import { bindingsFromStack } from "./Bindings.rules.ts"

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
 * The models, the sweep and the sign-in code, loaded on the Worker's first event and not when Cloudflare starts the
 * script: Cloudflare limits startup to one second of CPU, and evaluating them at startup came close enough to fail
 * some uploads. Alchemy still runs this at plan time, so it discovers every class.
 */
const ModelRuntime = Effect.promise(() => import("./ModelRuntime.host.ts")).pipe(
  Effect.flatMap((runtime) => runtime.modelRuntime)
)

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
