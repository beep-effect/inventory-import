/**
 * Builds each model’s APIs in a separate context. Resolving two models in the same context can make the first API
 * dispatch commands against the second model’s aggregates. All models share one platform, workflow engine and
 * Worker-owned session lookup. Tests exercise this composition with the in-memory platform and stores.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64Url from "effect/encoding/Base64Url"

import * as Domain from "@alchemy.run/domain"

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
import type { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import type { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import { CallAllowanceOverUsage } from "./CallAllowance.adapter.ts"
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
 * @category services
 */
export interface HostedModelsShape {
  /** The private username registry for this deployment. */
  readonly usernames: Context.Context<Layer.Success<typeof usernameModel> | Domain.ReceiptKey>
  /** The usage model, its session and its internals. */
  readonly usage: Context.Context<Layer.Success<typeof usageModel> | Domain.ReceiptKey>
  /** The catalog's model, its session and its internals. */
  readonly catalog: Context.Context<Layer.Success<typeof catalogModel> | Domain.ReceiptKey>
  /**
   * The same catalog model behind the server Api's session (`CatalogServerSession`), which reads the agent the site's
   * Worker names: what the server Api is resolved in, and what an in-process client of it is given.
   */
  readonly catalogServer: Context.Context<Layer.Success<typeof catalogModel> | Domain.ReceiptKey>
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
 * and read `catalogStores`: the Worker's D1 stores (`CatalogStoresD1`), on a test database or their twins
 * in a test. Every model's Apis sign their receipts with the one key `receipts` builds, so a member's read waits for a
 * write the server's Api took (`Domain.ReceiptKey`): without it, a read sent with the receipt of a write it may not yet
 * see is refused at once. This is what the Worker exports apart from its platform, so a test builds it whole on the
 * memory host.
 *
 * @category constructors
 */
export const modelsOn = <A, E, R, E2, R2, E3, R3, E4, R4>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly catalogStores: Layer.Layer<
    | DraftStore
    | ItemRowStore
    | ConfirmPlanStore
    | HeldItems
    | ItemPages
    | ImportBatchStore
    | ImportResultStore
    | TakeBackPreviewStore
    | SuggestionStore
    | Context.Service.Identifier<typeof Suggester>,
    E3,
    R3
  >
  readonly receipts: Layer.Layer<Domain.ReceiptKey, E4, R4>
}) =>
  Layer.effect(
    HostedModels,
    Effect.gen(function* () {
      const shared = yield* Layer.build(Layer.mergeAll(host.platform, host.sessions, host.catalogStores))
      const receipts = yield* Layer.build(host.receipts)
      const usageBuilt = yield* Layer.build(usageModel).pipe(Effect.provideContext(shared))
      const usage: HostedModelsShape["usage"] = Context.merge(usageBuilt, receipts)
      // The catalog's passes take their model calls from the usage model built here, not over a binding.
      const allowance = yield* Layer.build(CallAllowanceOverUsage).pipe(Effect.provideContext(usageBuilt))
      const catalogBuilt = yield* Layer.build(catalogModel).pipe(
        Effect.provideContext(Context.merge(shared, allowance))
      )
      const catalog: HostedModelsShape["catalog"] = Context.merge(catalogBuilt, receipts)
      // The built model, with the server Api's session in place of the member's: one model, two sessions.
      const serverSession = yield* Layer.build(CatalogServerSession).pipe(Effect.provideContext(shared))
      const catalogServer: HostedModelsShape["catalogServer"] = Context.merge(catalog, serverSession)
      const usernamesBuilt = yield* Layer.build(usernameModel).pipe(Effect.provideContext(shared))
      const usernames: HostedModelsShape["usernames"] = Context.merge(usernamesBuilt, receipts)
      return HostedModels.of({ usage, catalog, catalogServer, usernames })
    })
  )

/**
 * What the Worker answers: its `fetch`, with each model it hosts at that model's two addresses (`Model.route.ts`): the
 * usage model and the catalog's, each model's Apis resolved in its own context. Resolved once, when the Worker
 * starts, on the models `modelsOn` provides.
 *
 * @category programs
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
 * (`DomainCloudflare.layerDurableObjects`'s example), written out: the models, the exporter and each Api's RPC dispatcher held
 * by the caller's scope, which must outlive every request, and its `fetch` given their services. The type-check reserves `Effect.provide` with a Layer for an
 * entry point it cannot tell this is. The exporter is the Worker's (`Telemetry.layer.ts`), or none in a test, which records
 * its spans with a tracer of its own.
 *
 * @category programs
 */
export const workerOn = <A, E, R, E2, R2, E3, R3, E4, R4, E5, R5>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly catalogStores: Layer.Layer<
    | DraftStore
    | ItemRowStore
    | ConfirmPlanStore
    | HeldItems
    | ItemPages
    | ImportBatchStore
    | ImportResultStore
    | TakeBackPreviewStore
    | SuggestionStore
    | Context.Service.Identifier<typeof Suggester>,
    E4,
    R4
  >
  readonly receipts: Layer.Layer<Domain.ReceiptKey, E5, R5>
  readonly telemetry: Layer.Layer<never, E3, R3>
}) =>
  Layer.merge(modelsOn(host), host.telemetry).pipe(
    Layer.build,
    Effect.flatMap((services) => Effect.provideContext(modelsWorker, services))
  )

/**
 * A receipt key made at random when it is built, for a host whose every Api runs in this one process: a test, or the
 * site's in-process models. A Worker's isolates each build their own, so the deployed model Worker signs with the
 * stack's secret instead (`ModelServices.layer.ts`).
 *
 * @category layers
 */
export const processReceiptKey: Layer.Layer<Domain.ReceiptKey> = Layer.unwrap(
  Effect.gen(function* () {
    const bytes = yield* SecureRandom.SecureRandom.use((random) => random.randomBytes(32))
    return Domain.SecretReceiptKey(Redacted.make(Base64Url.encode(bytes)))
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
