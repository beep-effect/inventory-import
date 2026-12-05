/**
 * The model's Worker: a second, Effect-native Worker that hosts the app's models on Durable Objects, the usage model
 * first (Benjamin, 2026-11-26: "A second app, apps/model"), and the catalog's (host-14). The stack declares it and binds it to the site's Worker
 * (`packages/infra/src/Inventory.stack.ts`), which is the only way in: it has no `workers.dev` address and no
 * domain (`Address.data.ts`), so neither of its Apis answers on a public address, past the site's cross-site check.
 * `bun run dev` and `bun run beep infra dev` run it beside the site's Worker, on a port of its own (`Address.data.ts`);
 * plain Vite (`bun run --cwd apps/inventory dev`) does not.
 *
 * **Details**
 *
 * Who a call acts as is read here (`Session.layer.ts`, on the one session lookup over Better Auth on Alchemy's package,
 * `SignIn.layer.ts`, and the member directory, both on the site's D1 database, which the stack binds: `Bindings.rules.ts`). What
 * its platform states: how long its dedupe rows are kept (host-07, `Retention.data.ts`) and how long a deploy waits for a
 * new view to be filled (host-08, `BackfillWait.data.ts`). Where its own spans and metrics go is the stage's collector, as
 * the stack hands it (host-05, `Telemetry.layer.ts`). The one thing not to break: every model the Worker hosts is provided
 * the same `layerDurableObjects(...)` options, so they share one platform and one workflow engine
 * (`@alchemy.run/domain/src/Cloudflare/index.ts`, `layerDurableObjects`): that is `modelsOn` (`Models.host.ts`), which its
 * test calls too.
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
 * The model's Worker. Its Durable Objects are declared by the platform itself as each model's Layer is built, named
 * after the model: at Domain version 1 one class a model (`Usage.Domain`, `Catalog.Domain`), each block a route of it
 * named `<Model>.<class>` (`Catalog.ImportAggregate`; `@alchemy.run/domain/src/Cloudflare/DomainClass.ts`), so
 * a model renamed after a deploy Benjamin keeps starts empty. Its bindings beyond its own objects are the stack's
 * (`Bindings.rules.ts`): the site's D1 database and the site's sign-in secret.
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
