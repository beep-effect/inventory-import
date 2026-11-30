/**
 * The model's Worker: a second, Effect-native Worker that hosts the app's models on Durable Objects, the usage model
 * first (Benjamin, 2026-11-26: "A second app, apps/model"), and the catalog's (host-14). The stack declares it and binds it to the site's Worker
 * (`packages/infra/src/Inventory.stack.ts`), which is the only way in: it has no `workers.dev` address and no
 * domain (`Address.data.ts`), so neither of its Apis answers on a public address, past the site's cross-site check.
 * `bun run dev` does not run it ("Keep Vite; dev:alchemy beside it"): `bun run dev:alchemy` does, beside the site's
 * Worker, on a port of its own (`Address.data.ts`).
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

import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"

import { address } from "./Address.data.ts"
import { backfillWait } from "./BackfillWait.data.ts"
import { bindingsFromStack, boundDatabase } from "./Bindings.rules.ts"
import { catalogStoresOn } from "./Catalog.host.ts"
import { ConfirmPlanSweep } from "./ConfirmPlanSweep.host.ts"
import { modelD1 } from "./Database.layer.ts"
import { modelsOn, modelsWorker } from "./Models.host.ts"
import { modelRetention } from "./Retention.data.ts"
import { authDatabaseOver, secureCookiesSetting, sessionsOver } from "./SignIn.layer.ts"
import { ModelObservability } from "./Telemetry.layer.ts"

/**
 * The bindings the stack gives this Worker beyond its own Durable Objects (`Bindings.rules.ts`), from the one entry the stack
 * may import (the boundaries law's row for the model's Worker).
 */
export { ModelWorkerEnv, modelWorkerEnv } from "./Bindings.rules.ts"

/** The collector the stack gives this Worker (`Telemetry.layer.ts`), and its schema, from the same one entry. */
export { Collector, ModelWorkerCollector } from "./Telemetry.layer.ts"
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

/**
 * The one session lookup on this Worker (`sessionsOver`, which its test runs over stores in memory): Better Auth on
 * Alchemy's package (`SignIn.layer.ts`) and the member directory, both over the site's D1 database, which the stack binds
 * here under `databaseBinding` (`Bindings.rules.ts`). Read when the Worker starts: its bindings, and
 * whether the site's cookie is a Secure one. Nothing is queried then; the database is opened in each execution.
 */
const SessionsOnWorker = Layer.unwrap(
  Effect.gen(function* () {
    const env = yield* Cloudflare.WorkerEnvironment
    const secureCookies = yield* secureCookiesSetting
    const database = boundDatabase(env)
    return sessionsOver({
      auth: authDatabaseOver(database),
      directory: MemberDirectoryD1.pipe(Layer.provide(modelD1(database))),
      secureCookies
    })
  })
)

/**
 * The catalog's two stores on this Worker (`catalogStoresOn`): `DraftRows` and `ItemRows` written, and the catalog's
 * reads answered, over the site's D1 database, the one the session lookup reads, which the stack migrates with the
 * site's migrations (`0011_item_rows.sql` among them). Read when the Worker starts, as the session lookup is; nothing is
 * queried then.
 */
const CatalogStoresOnWorker = Layer.unwrap(
  Effect.gen(function* () {
    const env = yield* Cloudflare.WorkerEnvironment
    return boundDatabase(env).pipe(modelD1, catalogStoresOn)
  })
)

const ConfirmPlansOnWorker = Layer.unwrap(
  Effect.gen(function* () {
    const env = yield* Cloudflare.WorkerEnvironment
    return ConfirmPlanStoreD1.pipe(Layer.provide(modelD1(boundDatabase(env))))
  })
)

const ModelRuntime = Effect.gen(function* () {
  const models = modelsOn({
    platform: DurableObjects,
    sessions: SessionsOnWorker,
    catalogStores: CatalogStoresOnWorker
  })
  const services = yield* Layer.build(Layer.mergeAll(models, ConfirmPlansOnWorker, ModelObservability))
  yield* ConfirmPlanSweep.pipe(Effect.provideContext(services))
  return yield* modelsWorker.pipe(Effect.provideContext(services))
}).pipe(Effect.scoped)

/**
 * The model's Worker. Its Durable Objects are declared by the platform itself as each model's Layer is built, named
 * after the model: at Domain version 1 one class a model (`Usage.Domain`, `Catalog.Domain`), each block a route of it
 * named `<Model>.<class>` (`Catalog.ImportAggregate`; `@alchemy.run/domain/src/Cloudflare/DomainClass.ts`), so
 * a model renamed after a deploy Benjamin keeps starts empty. Its bindings beyond its own objects are the stack's
 * (`Bindings.rules.ts`): the site's D1 database and the site's sign-in secret.
 */
export default class ModelWorker extends Cloudflare.Worker<ModelWorker>()(
  "ModelWorker",
  bindingsFromStack({ main: import.meta.url, ...address }),
  ModelRuntime
) {}
