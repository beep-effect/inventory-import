/**
 * The app as layers, without the Cloudflare runtime: worker.main.ts gives it the D1 binding and the environment, and the
 * tests give it a test database and their own settings. One Layer is built for the life of the isolate:
 * routes <- handlers <- services <- database, sign-in, model clients and settings.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import { dual, memoize } from "effect/Function"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import * as OpenApi from "effect/http-api/OpenApi"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as SqlClient from "effect/sql/SqlClient"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { D1 } from "@beep/d1/D1"
import { RequestValidationLive } from "@beep/locale/RequestValidationLayer"
import type { OpenRouter } from "@beep/openrouter/OpenRouter"

import { AgentConfigurationRoute } from "@inventory/access-host/AgentConfiguration"
import { authReferenceUrl } from "@inventory/access-host/AuthReference"
import { testAccountReservations } from "@inventory/access-host/Config"
import type { AccessLive } from "@inventory/access-host/Host"
import { KeyItemsRoute } from "@inventory/access-host/KeyItems"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, mcpRouteWith } from "@inventory/access-host/McpItems"
import { readerMiddleware } from "@inventory/access-host/ReaderMiddleware"
import { SignInRoute, offlineAccessRoute } from "@inventory/access-host/SignIn"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { CatalogLive } from "@inventory/catalog-host/Host"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { VersionedItemsD1 } from "@inventory/catalog-host/VersionedItemsD1"
import type { Identity } from "@inventory/kernel/Identity"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"
import { KnowledgeMcp } from "@inventory/knowledge-host/KnowledgeMcp"
import { KnowledgeRoutes } from "@inventory/knowledge-host/KnowledgeRoutes"
import { CatalogStoresD1, ImportLinesFromCatalogD1 } from "@inventory/model-app/CatalogHost"

import { OperatorApi, operatorOpenApiPath } from "../api/Operator.contract.ts"
import { Api, docsPath, openApiPath } from "../api/v1/Api.contract.ts"
import { sessionCookieScheme } from "../api/v1/Document.rules.ts"
import type { AddressLimit } from "./AddressLimit.service.ts"
import { LimitedByAddress } from "./AddressLimit.service.ts"
import { unanswered, unsecuredAnswer } from "./ApiResponse.rules.ts"
import { Handlers } from "./App.handlers.ts"
import type { ComparisonFeedSettings } from "./ComparisonFeed.config.ts"
import { FoundingAccounts } from "./FoundingAccounts.service.ts"
import { KnowledgeOverModel } from "./Knowledge.layer.ts"
import { ModelLive } from "./Model.layer.ts"
import { ModelRoute } from "./Model.route.ts"
import { Models } from "./Models.service.ts"
import {
  HostedViewReader,
  ImportCommandsOverCatalog,
  MemberCommandsOverAccess,
  ModelAllowanceOverUsage,
  StageUploadOverCatalog,
  UploadCommandsOverCatalog
} from "./Models.service.ts"
import * as Observability from "./Observability.layer.ts"
import type { PurchasingBinding } from "./Purchasing.route.ts"
import { purchasingRoutes } from "./Purchasing.route.ts"
import { RequestTelemetry } from "./RequestTelemetry.service.ts"
import { SameOriginLive } from "./SameOrigin.layer.ts"
import { withSecurityHeaders } from "./Security.rules.ts"
import { HttpTracing, OtlpProxyRoute, RequestMetrics, RequestReference } from "./Telemetry.layer.ts"

/** Cache the JSON on first read as HttpApiBuilder does, without registering another POST. */
const operatorDocument = memoize((api: typeof OperatorApi) => api.pipe(OpenApi.fromApi, HttpServerResponse.jsonUnsafe))

/**
 * The name the reference page's document selector gives the app's own API.
 *
 * @category constants
 */
export const inventoryReferenceTitle = "Inventory API"

/**
 * The name the reference page's document selector gives Better Auth's routes.
 *
 * @category constants
 */
export const authReferenceTitle = "Authentication"

/**
 * How the reference page is set up. Every option is one Scalar reads; none loads anything from another origin.
 *
 * - `withDefaultFonts: false`: no font request, so the page stays one request.
 * - `showDeveloperTools: "never"`: Scalar's top bar ("Share", "Generate SDKs", its AI tools) sends the document to
 *   scalar.com, which the page's policy (`connect-src 'self'`, Security.rules.ts) blocks, so the buttons would be dead
 *   ends. The fix that keeps the policy is to hide the bar, not to widen it. Effect's `ScalarConfig` does not list
 *   the option; the bundled Scalar reads it (default "localhost"), and the object is passed to it as it is.
 * - `showOperationId`: the id is what the browser's client calls (`api.imports.takeBack`).
 * - `defaultOpenAllTags`: seven groups and 29 operations read as one page, and the browser's own find works.
 * - `favicon`: the app's, from this origin.
 * - `authentication`: the session cookie is the one scheme (`sessionCookieScheme`, Document.rules.ts). On "Send", Scalar
 *   logs a console warning that it is "trying to add a Cookie header": it does that for any scheme sent in a cookie,
 *   with this option or without it, and a browser never lets a page set that header. The request still carries the
 *   real session cookie, which the browser adds itself, so "Try it" works; the warning is Scalar's, and harmless.
 *   Better Auth's document names its scheme the same (`sessionCookieScheme` in the access host's `AuthReference` module).
 * - `sources`: two documents on one page, picked from the page's document selector. "Inventory API" is the document
 *   Effect embeds (the helper always adds `content`, and a source without its own takes it); "Authentication" is
 *   Better Auth's, fetched from this origin (`authReferenceUrl`, served in development only), with `content: null`
 *   so the embedded one does not win over its `url`. The documents are never merged: both define a schema named
 *   `Member`, and each keeps its own servers, so a request sent from either goes to its own base (/api/v1 or
 *   /api/auth). Scalar 1.81, the version Effect bundles, reads `sources` as its multi-document configuration;
 *   Effect's `ScalarConfig` does not list it, and the object is passed to Scalar as it is.
 */
const scalarOptions = {
  withDefaultFonts: false,
  showDeveloperTools: "never",
  showOperationId: true,
  defaultOpenAllTags: true,
  favicon: "/favicon.svg",
  authentication: { preferredSecurityScheme: sessionCookieScheme },
  sources: [
    { title: inventoryReferenceTitle, slug: "inventory-api", default: true },
    { title: authReferenceTitle, slug: "authentication", url: authReferenceUrl, content: null }
  ]
}

/**
 * The API reference page (Scalar) at /api/v1/docs, in a development build only. Decided here, at module level, so a
 * production build drops it and the 3 MB Scalar bundle with it: production serves the OpenAPI document and no page.
 * Its bundled script, not `HttpApiScalar.layerCdn`, which loads an unpinned script from a CDN with no integrity
 * check; the page's own content security policy is in Security.rules.ts.
 *
 * @category layers
 */
export const DocsRoute = import.meta.env.DEV
  ? HttpApiScalar.layer(Api, { path: docsPath, scalar: scalarOptions })
  : Layer.empty

/**
 * The offline rehearsal's site: its loopback origin, where the build was given one, the feed's settings, where the
 * inventory feed is offered, and whether a draft prepared offline may be shared.
 *
 * @category models
 */
export interface OfflineSite {
  readonly origin: O.Option<string>
  readonly feed: O.Option<ComparisonFeedSettings>
  readonly sharing: boolean
}

const offlineOrigin = (site: OfflineSite | undefined) => O.flatMap(O.fromUndefinedOr(site), ({ origin }) => origin)
const offeredFeed = (site: OfflineSite | undefined) => O.flatMap(O.fromUndefinedOr(site), ({ feed }) => feed)

/** Answers only where a draft may be shared, so the page can say so before it prepares the browser. */
const SharingAvailableRoute = HttpRouter.add(
  "GET",
  "/api/draft-sharing/available",
  Effect.succeed(HttpServerResponse.empty({ status: 204 }))
)

/**
 * The inventory feed's routes, where the offline rehearsal offers it. No other build carries their code.
 *
 * @category layers
 */
export const feedRoutes = (options: {
  readonly production: boolean
  readonly offlinePreview?: OfflineSite | undefined
}) =>
  import.meta.env.MODE !== "offline-rehearsal" || !options.production
    ? Layer.empty
    : O.all({ origin: offlineOrigin(options.offlinePreview), settings: offeredFeed(options.offlinePreview) }).pipe(
        O.match({
          onNone: () => Layer.empty,
          onSome: (site) =>
            Effect.promise(() => import("./ComparisonFeed.layer.ts")).pipe(
              Effect.map(({ comparisonFeed }) => comparisonFeed(site)),
              Layer.unwrap
            )
        })
      )

/**
 * The HttpApi with its OpenAPI document, Better Auth's routes at /api/auth/* beside it (@inventory/access-host/SignIn),
 * the route a page reaches the models by (/api/model/*, Model.route.ts), the knowledge routes beside the MCP route
 * (/knowledge/*, `KnowledgeRoutes`), the knowledge MCP route with its read tools only (/knowledge/mcp, `KnowledgeMcp`),
 * and the middleware every request passes
 * through, needing the services and `BetterAuth`. `identity` is the `Identity` middleware's
 * implementation: the caller chooses it (worker.main.ts passes `SessionIdentityLive`, which reads the session; the tests
 * pass the header identity, `IdentityLive`), so this file never pulls one into a build.
 *
 * @category layers
 */
export const makeRoutes = <E, R>(options: {
  readonly development: boolean
  readonly docs: boolean
  readonly offlinePreview?: OfflineSite | undefined
  readonly identity: Layer.Layer<Identity, E, R>
  /** The coarse limit's counter (AddressLimit.service.ts): the Worker's binding, or none in a test that is not about it. */
  readonly limit: Layer.Layer<AddressLimit>
}) =>
  Layer.mergeAll(
    HttpApiBuilder.layer(Api, { openapiPath: openApiPath }),
    HttpRouter.add(
      "GET",
      operatorOpenApiPath,
      Effect.sync(() => operatorDocument(OperatorApi))
    ),
    SignInRoute,
    import.meta.env.MODE !== "offline-rehearsal" || options.development
      ? Layer.empty
      : O.match(offlineOrigin(options.offlinePreview), {
          onNone: () => Layer.empty,
          onSome: (origin) =>
            Layer.merge(
              offlineAccessRoute({
                origin,
                feed: O.isSome(offeredFeed(options.offlinePreview)),
                sharing: options.offlinePreview?.sharing === true
              }),
              options.offlinePreview?.sharing === true ? SharingAvailableRoute : Layer.empty
            )
        }),
    Models.pipe(
      Effect.map((models) => mcpRouteWith(O.some(models.catalogMcp))),
      Layer.unwrap
    ),
    KnowledgeRoutes,
    KnowledgeMcp,
    AgentConfigurationRoute,
    KeyItemsRoute,
    options.docs ? DocsRoute : Layer.empty,
    OtlpProxyRoute,
    ModelRoute,
    RequestMetrics,
    RequestReference,
    LimitedByAddress.pipe(Layer.provide(options.limit))
  ).pipe(
    Layer.provide(Handlers),
    Layer.provide(options.identity),
    Layer.provide(readerMiddleware({ development: options.development })),
    Layer.provide(SameOriginLive),
    Layer.provide(RequestValidationLive),
    Layer.provide(HttpApiMiddleware.layerProblemDetails({ includeDetails: true }))
  )

/**
 * The catalog's items as the MCP list, over whatever provides `ImportStore`.
 *
 * @category layers
 */
export const McpItemsFromImports = Layer.effect(
  McpItemSource,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    const list: McpItemSourceShape["list"] = (organizationId: OrganizationId) =>
      imports.items(organizationId).pipe(
        Effect.flatMap((rows) =>
          StoredItem.Collection.encodeEffect(rows).pipe(
            Effect.flatMap(S.decodeEffect(S.Array(S.Json))),
            Effect.catch(() => Effect.die(Invariant.make({ message: "A stored item did not encode as JSON for MCP" })))
          )
        )
      )
    return McpItemSource.of({ list })
  }).pipe(Effect.withSpan("App.mcpItems"))
)

/**
 * Every service the handlers use, on a given model service, the app's models and the one session lookup: the Worker
 * passes `ModelLive` (its key), the models where they run (over the binding, or in memory under plain Vite) and
 * `SessionLookupLive`; the tests none or a scripted model, the models in memory and the header lookup. Built once and
 * shared by the Worker and the tests, so a service added here is added everywhere.
 *
 * @category layers
 */
export const servicesWith = <E, R, ME, MR, SE, SR>(options: {
  /** Access membership and audit storage shared by identity and the services. */
  readonly access: typeof AccessLive
  readonly ai: Layer.Layer<OpenRouter, E, R>
  readonly production: boolean
  /** Where the app's models run (`Models.ts`): over the service binding, or in this Worker's memory. */
  readonly models: Layer.Layer<Models, ME, MR>
  /** The session lookup shared by the app and the in-memory model host. */
  readonly sessions: Layer.Layer<SessionLookup, SE, SR>
}) => {
  // The access context (its ports on D1 and the session answer) and the model. Its audit trail reads the confirm and
  // take-back lines from the catalog's model (`ImportLineSource`), which alone keeps them.
  const base = Layer.mergeAll(options.access(options).pipe(Layer.provide(ImportLinesFromCatalogD1)), options.ai)
  // The app's models, the session lookup beside them, and the gateway to the day's model allowance through them.
  const reach = options.models.pipe(Layer.provideMerge(options.sessions), Layer.provide(base))
  const gateway = ModelAllowanceOverUsage.pipe(Layer.provide(reach))
  // The catalog: its two stores on D1, and suggestions and the table assistant, which use the model and the allowance.
  const catalog = CatalogLive.pipe(Layer.provide(Layer.merge(base, gateway)))
  const mcpItems = McpItemsFromImports.pipe(Layer.provide(catalog))
  // Confirm, Take back and Remove send their commands to the catalog's model, reading its rows and plans on D1, the
  // items a confirm compares with, each with its version, and the confirms whose plan is staged and that have not ended.
  const commands = ImportCommandsOverCatalog.pipe(
    Layer.provide(Layer.mergeAll(reach, catalog, CatalogStoresD1, VersionedItemsD1))
  )
  const memberCommands = MemberCommandsOverAccess.pipe(Layer.provide(reach))
  // The knowledge routes: who calls, from the request's own credential, and the knowledge model reached as that caller.
  const knowledge = KnowledgeOverModel.pipe(Layer.provide(Layer.merge(base, reach)))
  return Layer.mergeAll(
    base,
    reach,
    gateway,
    HostedViewReader.pipe(Layer.provide(Layer.merge(reach, base))),
    StageUploadOverCatalog.pipe(Layer.provide(reach)),
    UploadCommandsOverCatalog.pipe(Layer.provide(reach)),
    // The people acts, sent to the access model.
    memberCommands,
    catalog,
    mcpItems,
    knowledge,
    commands,
    // The download of the rows not imported reads the rows the model's Result step lists.
    ImportResultStoreD1
  )
}

/**
 * The whole app on a given database, identity and sign-in. The caller provides the ConfigProvider for server settings.
 * `production` picks the log format's default and the sign-in defaults; `docs` mounts the API reference page; `auth`
 * is Better Auth on the D1 binding (`signIn` in SignIn.layer.ts), which the identity, the session answer and /api/auth/* share;
 * `http` is how it reaches the collector, so a test can answer for it without the network.
 *
 * @category layers
 */
export const makeApp = <E, R, IE, IR, AE, AR, ME, MR, SE, SR>(options: {
  /** Access membership and audit storage shared by identity and the services. */
  readonly access: typeof AccessLive
  readonly database: Layer.Layer<D1 | D1Client.D1Client | SqlClient.SqlClient, E, R>
  readonly identity: Layer.Layer<Identity, IE, IR>
  readonly auth: Layer.Layer<BetterAuth, AE, AR>
  readonly production: boolean
  readonly docs: boolean
  readonly offlinePreview?: OfflineSite | undefined
  /** How the app reaches other services (the collector): fetch in the Worker. */
  readonly http: Layer.Layer<HttpClient.HttpClient>
  /** The coarse limit in front of sign-in and the model: the Worker's rate-limit binding (AddressLimit.service.ts). */
  readonly limit: Layer.Layer<AddressLimit>
  /** Where the app's models run (`Models.ts`), chosen by worker.main.ts. */
  readonly models: Layer.Layer<Models, ME, MR>
  /** The one session lookup (`SessionLookupLive` in the Worker). */
  readonly sessions: Layer.Layer<SessionLookup, SE, SR>
  readonly purchasing?: PurchasingBinding | undefined
}) => {
  const observability = Observability.layer({ production: options.production })
  return makeRoutes({
    development: !options.production,
    docs: options.docs,
    offlinePreview: options.offlinePreview,
    identity: options.identity,
    limit: options.limit
  }).pipe(
    Layer.merge(purchasingRoutes(options.purchasing)),
    Layer.merge(feedRoutes(options)),
    Layer.provide(options.http),
    Layer.provide(FoundingAccounts.layer),
    Layer.provide(
      servicesWith({
        access: options.access,
        production: options.production,
        models: options.models,
        sessions: options.sessions,
        ai: ModelLive({ production: options.production })
      }).pipe(Layer.provide(observability))
    ),
    Layer.provide(testAccountReservations(options)),
    // Auth captures the configured logger for SDK callbacks and logs during its own build.
    Layer.provide(options.auth.pipe(Layer.provide(observability))),
    Layer.provide(options.database.pipe(Layer.provide(observability))),
    Layer.provide(HttpServer.layerServices),
    // Endpoint handlers capture their build context. Install logging on the serving runtime so the
    // request can supply its own OTLP logger when the handler runs.
    Layer.merge(observability),
    Layer.provideMerge(HttpTracing)
  )
}

/**
 * The app as the Worker's entry runs it: `serve` answers one request, `dispose` closes the app's layer. Both are
 * Effects, so nothing here runs one: the entry (worker.main.ts) does, and a test yields them.
 *
 * @category models
 */
export type Served = {
  readonly serve: (request: Request) => Effect.Effect<Response>
  readonly dispose: Effect.Effect<void>
}

/**
 * The response with the API's security headers. If the API reference page cannot be read to hash its scripts, the
 * answer is a 500 that still carries them: nothing leaves without the headers.
 */
const secured = (request: Request) => (response: Response) =>
  withSecurityHeaders(response, request).pipe(
    Effect.catch(() =>
      Effect.logError("The response could not be given its security headers").pipe(Effect.as(unsecuredAnswer()))
    )
  )

/**
 * `answer` served in the services of `edge` (the hashing the headers need, and whatever `answer` asks for), each
 * response secured; `dispose` closes the router's layer and `edge`. A request the app could not answer at all is
 * `unanswered`: never a rejection, which the platform would answer with its own page and no headers.
 */
const servedIn: {
  <R>(
    answer: (request: Request) => Effect.Effect<Response, never, R>,
    dispose: Effect.Effect<void>
  ): <ER>(edge: ManagedRuntime.ManagedRuntime<R | Digest.Digest, ER>) => Served
  <R, ER>(
    edge: ManagedRuntime.ManagedRuntime<R | Digest.Digest, ER>,
    answer: (request: Request) => Effect.Effect<Response, never, R>,
    dispose: Effect.Effect<void>
  ): Served
} = dual(
  3,
  <R, ER>(
    edge: ManagedRuntime.ManagedRuntime<R | Digest.Digest, ER>,
    answer: (request: Request) => Effect.Effect<Response, never, R>,
    dispose: Effect.Effect<void>
  ): Served => ({
    serve: (request) =>
      edge.contextEffect.pipe(
        Effect.flatMap((context) =>
          answer(request).pipe(Effect.flatMap(secured(request)), Effect.provideContext(context))
        ),
        Effect.catchCause(unanswered)
      ),
    dispose: Effect.all([dispose, edge.disposeEffect], { concurrency: "unbounded", discard: true })
  })
)

/**
 * The app served: every response leaves with the API's security headers. The router's web handler is a promise, the
 * library's edge, taken in here; it answers every request, failures included, so it never rejects.
 *
 * @category constructors
 */
export const toServe = <E>(app: Layer.Layer<never, E, HttpRouter.HttpRouter>): Served => {
  const memoMap = Layer.makeMemoMapUnsafe()
  const { dispose, handler } = HttpRouter.toWebHandler(app, {
    memoMap,
    disableLogger: true,
    middleware: Observability.requestLogging
  })
  const edge = ManagedRuntime.make(Digest.layerWebCrypto, { memoMap })
  return servedIn(
    edge,
    (request) => Effect.promise(() => handler(request)),
    Effect.promise(() => dispose())
  )
}

/**
 * The Worker's app: `toServe`, and each request also runs with its own tracing (RequestTelemetry.service.ts: Effect DevTools
 * and OTLP), finished after the router has answered by `afterAnswer`. The entry hands that work to the platform's
 * `waitUntil`; the response does not wait for the flush.
 *
 * @category constructors
 */
export const toTracedServe = <E, TE>(options: {
  readonly app: Layer.Layer<never, E, HttpRouter.HttpRouter>
  readonly telemetry: Layer.Layer<RequestTelemetry, TE>
  readonly afterAnswer: (work: Effect.Effect<void>) => Effect.Effect<void>
}): Served & { readonly ready: Effect.Effect<void, TE> } => {
  const memoMap = Layer.makeMemoMapUnsafe()
  const { dispose, handler, ready } = HttpRouter.toWebHandler(options.app, {
    memoMap,
    disableLogger: true,
    middleware: Observability.requestLogging
  })
  const edge = ManagedRuntime.make(Layer.merge(options.telemetry, Digest.layerWebCrypto), { memoMap })
  const answer = Effect.fnUntraced(function* (request: Request): Effect.fn.Return<Response, never, RequestTelemetry> {
    const telemetry = yield* RequestTelemetry
    // After the answer: finish this request's tracing, inside this request, so the runtime lets its I/O through.
    // On every exit, not only an answer: a request that died or was interrupted hands its tracing on too, so a
    // scope `begin` opened is never left open with its exporters' fibers alive in the isolate.
    return yield* Effect.acquireUseRelease(
      telemetry.begin,
      (scope) => Effect.promise(() => handler(request, scope.context)),
      (scope) => options.afterAnswer(scope.done)
    )
  })
  return {
    ...servedIn(
      edge,
      answer,
      Effect.promise(() => dispose())
    ),
    ready: Effect.all([Effect.promise(() => ready()), edge.contextEffect], { concurrency: 1, discard: true })
  }
}
