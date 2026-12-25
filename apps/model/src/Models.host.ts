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
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64Url from "effect/encoding/Base64Url"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import * as Domain from "@alchemy.run/domain"
import * as DomainAi from "@alchemy.run/domain/Ai"

import type { AccessModelPorts } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { demoFoundingOn } from "@inventory/access-domain/People/DemoFounding.handler"
import type { DemoClaimsShape, DemoFoundingShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import type { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { UsernameReads, Usernames } from "@inventory/access-domain/Username/Username.model"
import { UsernameServerApi } from "@inventory/access-domain/Username/UsernameServer.api"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { viewReader } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { ViewReader } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import type { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import type { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import type { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { TeamChannel } from "@inventory/catalog-domain/Import/TeamChannel.external"
import type { TeamChannelSetting } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import type { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import type { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import type { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import type { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import type { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import type { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { ViewReaderFromSettings, serveAssistant } from "@inventory/catalog-host/ViewReader"
import { Invariant } from "@inventory/kernel/Invariant"
import { ItemPieceWrites } from "@inventory/kernel/OrganizationRecords"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { KnowledgeModelPorts } from "@inventory/knowledge-domain/Knowledge.model"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"

import { AccessHosted } from "./Access.host.ts"
import { CallAllowanceOverUsage } from "./CallAllowance.layer.ts"
import { CatalogHosted } from "./Catalog.host.ts"
import { CatalogMcp, catalogMcpSession, itemReads } from "./CatalogMcp.layer.ts"
import { serveDemoFounding } from "./DemoFounding.host.ts"
import type { Departure } from "./Departure.host.ts"
import { serveDeparture } from "./Departure.host.ts"
import { KnowledgeHosted } from "./Knowledge.host.ts"
import type { HostedApis } from "./Model.route.ts"
import { routeByModel } from "./Model.route.ts"
import { itemPieceWrites, protectPlatform } from "./OrganizationWrites.host.ts"
import { AccessAdminSession, AccessSession, CatalogSession, KnowledgeSession, UsageSession } from "./Session.layer.ts"
import { UsageHosted, usageServed } from "./Usage.host.ts"
import { $I } from "./internal/identity.ts"

/**
 * Build a request for the private catalog tools using the membership verified by the site's OAuth grant check.
 *
 * @category constructors
 */
export { catalogMcpRequest } from "./CatalogMcp.layer.ts"

/**
 * Apply the hosted model's WebSocket membership check when the site serves a member API in memory.
 *
 * @category combinators
 */
export { serveMemberRequest } from "./Session.layer.ts"

/**
 * Build and serve the operator's removal coordinator.
 *
 * @category constructors
 */
export { depart, departureOn } from "./Departure.host.ts"

/**
 * Private paths for history, removal and the access model's three APIs.
 *
 * @category constants
 */
export { accessAdminPath, accessMemberPath, accessServerPath, departurePath, historyPath } from "./Model.route.ts"

/**
 * Only the two item queries, using the headers of each request.
 *
 * @category constants
 */
export const assistantTools = DomainAi.toToolkit(CatalogMemberApi, { expose: itemReads })

// Reuse the member middleware, including expiry and impersonation, before lowering the authenticated actor.
// No header can select the agent or raise its role.
const assistantSession = (session: Session["Service"]) =>
  Session.of((effect, call) =>
    session(
      Effect.updateService(effect, CurrentActor, (actor) =>
        Actor.make(
          Struct.assign(actor, {
            role: viewReader.maxRole,
            agent: O.some(viewReader)
          })
        )
      ),
      call
    )
  )

/** The usage model with the Worker's session in front of it. */
const usageModel = Layer.merge(UsageSession, UsageHosted)

const usernameModel = Usernames.layer(UsernameReads, { legacyData: false })

/** The catalog's model with the Worker's session in front of it. */
const catalogModel = Layer.merge(CatalogSession, CatalogHosted)

/** The access model with the Worker's two sessions in front of it: a member's, and a named operator's own. */
const accessModel = Layer.mergeAll(AccessSession, AccessAdminSession, AccessHosted)

/** The knowledge model with the Worker's member session in front of it. */
const knowledgeModel = Layer.merge(KnowledgeSession, KnowledgeHosted)

/**
 * Each model the Worker hosts, built, in a context of its own: what its Apis are resolved in, and what an in-process
 * client of it is given.
 *
 * @category services
 */
export interface HostedModelsShape {
  /** Read-only tools hosted on this catalog with their own viewer-capped session. */
  readonly assistant: Effect.Success<typeof assistantTools.toolkit>
  /** The model Worker's provider, used only after the site has counted the request. */
  readonly reader: ViewReader["Service"]
  readonly sessions: SessionLookup["Service"]
  /** The private username registry for this deployment. */
  readonly usernames: Context.Context<Layer.Success<typeof usernameModel> | Domain.ReceiptKey>
  /** The usage model, its session and its internals. */
  readonly usage: Context.Context<Layer.Success<typeof usageModel> | Domain.ReceiptKey>
  /** The private, grant-authenticated catalog reads. */
  readonly catalogMcp: HostedApis["catalogMcp"]
  /** The catalog's model, its session and its internals. */
  readonly catalog: Context.Context<Layer.Success<typeof catalogModel> | Domain.ReceiptKey>
  /** The access model, its session and its internals. */
  readonly access: Context.Context<Layer.Success<typeof accessModel> | Domain.ReceiptKey>
  /** Organization departure is available only with the associated write gate. */
  readonly departure: O.Option<Departure>
  /** The access model's private operation for verified demo claims. */
  readonly demoFounding: DemoFoundingShape
  /** The knowledge model, its session and its internals. */
  readonly knowledge: Context.Context<Layer.Success<typeof knowledgeModel> | Domain.ReceiptKey>
}

/**
 * The models of the Worker, each built on the one platform, the one session lookup and the stores of the catalog, of
 * the access model and of the knowledge model.
 *
 * @category services
 */
export class HostedModels extends Context.Service<HostedModels, HostedModelsShape>()($I.id("HostedModels")) {}

/** What a host's `catalogStores` gives the catalog's model: its stores, the suggester and the scorer. */
type CatalogHostServices =
  | DraftStore
  | ItemRowStore
  | ConfirmPlanStore
  | HeldItems
  | ItemPages
  | ImportBatchStore
  | ImportResultStore
  | TakeBackPreviewStore
  | SuggestionStore
  | Context.Service.Identifier<typeof Suggester>
  | Context.Service.Identifier<typeof SuggesterStatus>
  | Context.Service.Identifier<typeof Decider>
  | Context.Service.Identifier<typeof DeciderStatus>
  | Context.Service.Identifier<typeof TeamChannel>
  | TeamChannelSetting
  | Context.Service.Identifier<typeof ImportMailer>
  | ImportListStore

/**
 * What a host gives `modelsOn`: its platform, the session lookup, the catalog's, access's and knowledge's stores and
 * the receipt key.
 */
type ModelsHost<A, E, R, E2, R2, E3, R3, E4, R4, E5, R5, E6, R6> = {
  readonly platform: Layer.Layer<A | Domain.Platform, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly catalogStores: Layer.Layer<CatalogHostServices, E3, R3>
  readonly receipts: Layer.Layer<Domain.ReceiptKey, E4, R4>
  readonly accessStores: Layer.Layer<AccessModelPorts, E5, R5>
  readonly knowledgeStores: Layer.Layer<KnowledgeModelPorts, E6, R6>
  readonly departure?: Departure
  readonly demoClaims?: DemoClaimsShape
}

/**
 * Every model of the Worker on `platform`, with the Worker's session in front of each, every session and every guarded
 * read judged by `sessions`, the one session lookup: the usage model, the catalog's (host-14), the access model's and
 * the knowledge model's. The platform, the lookup and the stores are built once and each model is built over them, so
 * they share one platform and one workflow engine, and each keeps its own context. The catalog's projections and
 * queries write and read `catalogStores`, which also supplies the suggester and the scorer: the Worker's D1 stores
 * (`CatalogStoresD1`), on a test database or their twins in a test. The access model's projection and queries write
 * and read `accessStores` the same way (`AccessStoresD1`, or `AccessModelStoresMemory` in a test), and the knowledge
 * model's `knowledgeStores` (`KnowledgeStoresD1`, or `KnowledgeModelStoresMemory` in a test). Every model's Apis sign
 * their receipts with the one key `receipts` builds, so
 * a member's read waits for a write the server's Api took (`Domain.ReceiptKey`): without it, a read sent with the receipt of a write it may not yet
 * see is refused at once. This is what the Worker exports apart from its platform, so a test builds it whole on the
 * memory host.
 *
 * @category constructors
 */
export const modelsOn = <A, E, R, E2, R2, E3, R3, E4, R4, E5, R5, E6, R6>(
  host: ModelsHost<A, E, R, E2, R2, E3, R3, E4, R4, E5, R5, E6, R6>
) =>
  Layer.effect(
    HostedModels,
    Effect.gen(function* () {
      const built = yield* Layer.build(
        Layer.mergeAll(host.platform, host.sessions, host.catalogStores, host.accessStores, host.knowledgeStores)
      )
      const departure: HostedModelsShape["departure"] = O.fromUndefinedOr(host.departure)
      const shared = O.isNone(departure)
        ? built
        : Context.add(
            built,
            Domain.Platform,
            protectPlatform({
              platform: Context.get(built, Domain.Platform),
              records: departure.value.records,
              stores: departure.value.stores
            })
          )
      const receipts = yield* Layer.build(host.receipts)
      const usageBuilt = yield* Layer.build(usageModel).pipe(Effect.provideContext(shared))
      const usage: HostedModelsShape["usage"] = Context.merge(usageBuilt, receipts)
      // The catalog's passes take their model calls from the usage model built here, not over a binding.
      const allowance = yield* Layer.build(CallAllowanceOverUsage).pipe(Effect.provideContext(usageBuilt))
      const catalogContext = Context.merge(shared, allowance)
      const catalogBuilt = yield* Layer.build(catalogModel).pipe(
        Effect.provideContext(
          O.isNone(departure)
            ? catalogContext
            : Context.add(catalogContext, ItemPieceWrites, itemPieceWrites(departure.value.records))
        )
      )
      const catalog: HostedModelsShape["catalog"] = Context.merge(catalogBuilt, receipts)
      const toolContext = yield* Layer.build(assistantTools.layer).pipe(
        Effect.provideContext(Context.add(catalog, Session, assistantSession(Context.get(catalog, Session))))
      )
      const assistant: HostedModelsShape["assistant"] = yield* Effect.provideContext(
        assistantTools.toolkit,
        toolContext
      )
      const model = yield* Layer.build(ViewReaderFromSettings.pipe(Layer.provide(FetchHttpClient.layer), Layer.orDie))
      const reader: HostedModelsShape["reader"] = Context.get(model, ViewReader)
      const usernamesBuilt = yield* Layer.build(usernameModel).pipe(Effect.provideContext(shared))
      const usernames: HostedModelsShape["usernames"] = Context.merge(usernamesBuilt, receipts)
      const accessBuilt = yield* Layer.build(accessModel).pipe(Effect.provideContext(shared))
      const access: HostedModelsShape["access"] = Context.merge(accessBuilt, receipts)
      const sessions: HostedModelsShape["sessions"] = Context.get(shared, SessionLookup)
      const catalogMcp: HostedModelsShape["catalogMcp"] = yield* HttpRouter.toHttpEffect(
        CatalogMcp.pipe(Layer.provide(Layer.succeedContext(Context.add(catalog, Session, catalogMcpSession(sessions)))))
      ).pipe(
        Effect.catchTag("IllegalArgumentError", (cause) =>
          Effect.die(Invariant.make({ message: `The static catalog MCP registration is invalid. ${cause.message}` }))
        )
      )
      const found: DemoFoundingShape["found"] = O.match(O.fromUndefinedOr(host.demoClaims), {
        onNone: () => () => Effect.fail(DemoEntryRefused.make({})),
        onSome: (claims) => {
          const open = demoFoundingOn({ claims, sessions })
          return (grant: DemoGrant) => open(grant).pipe(Effect.provideContext(access))
        }
      })
      const demoFounding: HostedModelsShape["demoFounding"] = { found }
      const knowledgeBuilt = yield* Layer.build(knowledgeModel).pipe(Effect.provideContext(shared))
      const knowledge: HostedModelsShape["knowledge"] = Context.merge(knowledgeBuilt, receipts)
      return HostedModels.of({
        departure,
        assistant,
        reader,
        sessions,
        usage,
        catalogMcp,
        catalog,
        usernames,
        access,
        demoFounding,
        knowledge
      })
    })
  )

/**
 * What the Worker answers: its `fetch`, with each model it hosts at that model's two addresses (`Model.route.ts`): the
 * usage model, the catalog's, the access model's (at its own three addresses) and the knowledge model's, each model's
 * Apis resolved in its own context. Resolved once, when the Worker starts, on the models `modelsOn` provides.
 *
 * @category programs
 */
export const modelsWorker = Effect.gen(function* () {
  const models = yield* HostedModels
  const hosted: HostedApis = {
    assistant: serveAssistant({ toolkit: models.assistant, reader: models.reader, sessions: models.sessions }),
    catalogMcp: models.catalogMcp,
    usernameServer: yield* Effect.provideContext(UsernameServerApi, models.usernames),
    usage: yield* Effect.provideContext(usageServed, models.usage),
    catalog: {
      member: yield* Effect.provideContext(CatalogMemberApi, models.catalog),
      server: yield* Effect.provideContext(CatalogServerApi, models.catalog)
    },
    access: {
      member: yield* Effect.provideContext(AccessMemberApi, models.access),
      server: yield* Effect.provideContext(AccessServerApi, models.access)
    },
    accessAdmin: yield* Effect.provideContext(AccessAdminApi, models.access),
    history: O.match(models.departure, {
      onNone: () => Effect.succeed(HttpServerResponse.empty({ status: 404 })),
      onSome: ({ history, records }) =>
        O.match(history, {
          onNone: () => Effect.succeed(HttpServerResponse.empty({ status: 404 })),
          onSome: (git) => git.serve({ records, sessions: models.sessions })
        })
    }),
    departure: serveDeparture(models),
    demoFounding: serveDemoFounding(models.demoFounding.found),
    knowledge: {
      member: yield* Effect.provideContext(KnowledgeMember, models.knowledge),
      server: yield* Effect.provideContext(KnowledgeServer, models.knowledge)
    }
  }
  return { fetch: routeByModel(hosted) }
})

/**
 * The Worker's answer on its host's `platform`, `sessions`, `catalogStores`, `accessStores` and `knowledgeStores`, with its `telemetry`
 * exporter: what `Effect.provide(Layer.merge(modelsOn(host), telemetry))` does, the library's own form
 * (`DomainCloudflare.layerDurableObjects`'s example), written out: the models, the exporter and each Api's RPC dispatcher held
 * by the caller's scope, which must outlive every request, and its `fetch` given their services. The type-check reserves `Effect.provide` with a Layer for an
 * entry point it cannot tell this is. The exporter is the Worker's (`Telemetry.layer.ts`), or none in a test, which records
 * its spans with a tracer of its own.
 *
 * @see {@link modelsOn} for the stores and suggestion systems the host supplies
 * @category programs
 */
export const workerOn = <A, E, R, E2, R2, E3, R3, E4, R4, E5, R5, E6, R6, E7, R7>(
  host: ModelsHost<A, E, R, E2, R2, E4, R4, E5, R5, E6, R6, E7, R7> & { readonly telemetry: Layer.Layer<never, E3, R3> }
) =>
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
