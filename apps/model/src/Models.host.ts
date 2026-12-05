/**
 * The model's Worker as it is put together, apart from the platform it runs on: every model it hosts, the Worker's
 * own session in front of each, and the Worker's answer built from them. The Worker gives it Cloudflare's Durable
 * Objects and the one session lookup over its D1 binding (`ModelWorker.main.ts`), and its test gives it `Domain.InMemory`
 * and the same lookup over stores in memory (`sessionsOver`, `SignIn.layer.ts`), so the test calls the Worker's own
 * composition and not one put together beside it: only the platform and the stores differ, and what the Worker reads
 * from its bindings is the harness test's (`apps/inventory/test/stack`). The one thing not to break: every model of
 * the Worker is provided the one platform it is given, so they share one platform and one workflow engine
 * (`@alchemy.run/domain/src/Cloudflare/index.ts`, `layerDurableObjects`), and the session in front of them is the
 * Worker's (`Session.layer.ts`), never one a caller chooses. And each model is built in a context of its own: a built
 * model is one service, `Model.Internals` (`@alchemy.run/domain/src/Model.ts:83-123`), which its Apis read when they
 * are resolved (`@alchemy.run/domain/src/Api.ts:730-734`), so two models merged into one context would leave the
 * first one's Apis reading the second's (seen: "TakeCall is served, but no hosted aggregate handles it").
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { UsernameReads, Usernames } from "@inventory/access-domain/Username/Username.model"
import { UsernameServerApi } from "@inventory/access-domain/Username/UsernameServer.api"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import type { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import type { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import type { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import { CatalogHosted } from "./Catalog.host.ts"
import type { HostedApis } from "./Model.route.ts"
import { routeByModel } from "./Model.route.ts"
import { CatalogServerSession, CatalogSession, UsageSession } from "./Session.layer.ts"
import { UsageHosted, usageServed } from "./Usage.host.ts"
import { $I } from "./internal/identity.ts"

/**
 * Apply the hosted model's WebSocket membership check when the site serves a member API in memory.
 *
 * @category combinators
 */
export { serveMemberRequest } from "./Session.layer.ts"

/** The usage model with the Worker's session in front of it. */
const usageModel = Layer.merge(UsageSession, UsageHosted)

const usernameModel = Usernames.layer(UsernameReads, { legacyData: false })

/** The catalog's model with the Worker's session in front of it. */
const catalogModel = Layer.merge(CatalogSession, CatalogHosted)

/**
 * Each model the Worker hosts, built, in a context of its own: what its Apis are resolved in, and what an in-process
 * client of it is given.
 *
 * @category models
 */
export interface HostedModelsShape {
  /** The private username registry for this deployment. */
  readonly usernames: Context.Context<Layer.Success<typeof usernameModel>>
  /** The usage model, its session and its internals. */
  readonly usage: Context.Context<Layer.Success<typeof usageModel>>
  /** The catalog's model, its session and its internals. */
  readonly catalog: Context.Context<Layer.Success<typeof catalogModel>>
  /**
   * The same catalog model behind the server Api's session (`CatalogServerSession`), which reads the agent the site's
   * Worker names: what the server Api is resolved in, and what an in-process client of it is given.
   */
  readonly catalogServer: Context.Context<Layer.Success<typeof catalogModel>>
}

/**
 * The models of the Worker, each built on the one platform, the one session lookup and the catalog's stores.
 *
 * @category services
 */
export class HostedModels extends Context.Service<HostedModels, HostedModelsShape>()($I.id("HostedModels")) {}

/**
 * Every model of the Worker on `platform`, with the Worker's session in front of each, every session and every guarded
 * read judged by `sessions`, the one session lookup: the usage model and the catalog's (host-14), the access model's
 * at move 6. The platform, the lookup and the stores are built once and each model is built over them, so they share
 * one platform and one workflow engine, and each keeps its own context. The catalog's projections and queries write
 * and read `catalogStores`: the stores on D1 in the Worker (`catalogStoresOn`), on a test database or their twins
 * in a test. This is what the Worker exports apart from its platform, so a test builds it whole on the memory host.
 */
export const modelsOn = <A, E, R, E2, R2, E3, R3>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly catalogStores: Layer.Layer<
    | DraftStore
    | ItemRowStore
    | ConfirmPlanStore
    | HeldItems
    | ImportBatchStore
    | ImportResultStore
    | TakeBackPreviewStore,
    E3,
    R3
  >
}) =>
  Layer.effect(
    HostedModels,
    Effect.gen(function* () {
      const shared = yield* Layer.build(Layer.mergeAll(host.platform, host.sessions, host.catalogStores))
      const usage: HostedModelsShape["usage"] = yield* Layer.build(usageModel).pipe(Effect.provideContext(shared))
      const catalog: HostedModelsShape["catalog"] = yield* Layer.build(catalogModel).pipe(Effect.provideContext(shared))
      // The built model, with the server Api's session in place of the member's: one model, two sessions.
      const serverSession = yield* Layer.build(CatalogServerSession).pipe(Effect.provideContext(shared))
      const catalogServer: HostedModelsShape["catalogServer"] = Context.merge(catalog, serverSession)
      const usernames: HostedModelsShape["usernames"] = yield* Layer.build(usernameModel).pipe(
        Effect.provideContext(shared)
      )
      return HostedModels.of({ usage, catalog, catalogServer, usernames })
    })
  )

/**
 * What the Worker answers: its `fetch`, with each model it hosts at that model's two addresses (`Model.route.ts`): the
 * usage model and the catalog's, each model's Apis resolved in its own context. Resolved once, when the Worker
 * starts, on the models `modelsOn` provides.
 */
export const modelsWorker = Effect.gen(function* () {
  const models = yield* HostedModels
  const hosted: HostedApis = {
    usernameServer: yield* Effect.provideContext(UsernameServerApi, models.usernames),
    usage: yield* Effect.provideContext(usageServed, models.usage),
    catalog: {
      member: yield* Effect.provideContext(CatalogMemberApi, models.catalog),
      server: yield* Effect.provideContext(CatalogServerApi, models.catalogServer)
    }
  }
  return { fetch: routeByModel(hosted) }
})

/**
 * The Worker's answer on its host's `platform`, `sessions` and `catalogStores`, with its `telemetry` exporter: what
 * `Effect.provide(Layer.merge(modelsOn(host), telemetry))` does, the library's own form
 * (`DomainCloudflare.layerDurableObjects`'s example), written out: the models and the exporter built in a scope of the
 * Worker's start, and its `fetch` given their services. The type-check reserves `Effect.provide` with a Layer for an
 * entry point it cannot tell this is. The exporter is the Worker's (`Telemetry.layer.ts`), or none in a test, which records
 * its spans with a tracer of its own.
 */
export const workerOn = <A, E, R, E2, R2, E3, R3, E4, R4>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly catalogStores: Layer.Layer<
    | DraftStore
    | ItemRowStore
    | ConfirmPlanStore
    | HeldItems
    | ImportBatchStore
    | ImportResultStore
    | TakeBackPreviewStore,
    E4,
    R4
  >
  readonly telemetry: Layer.Layer<never, E3, R3>
}) =>
  Layer.merge(modelsOn(host), host.telemetry).pipe(
    Layer.build,
    Effect.flatMap((services) => Effect.provideContext(modelsWorker, services)),
    Effect.scoped
  )
