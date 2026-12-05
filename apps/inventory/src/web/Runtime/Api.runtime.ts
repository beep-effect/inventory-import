/**
 * Builds the browser runtime and provides its services to the page's atoms.
 * The one thing a reader must not break: the atoms and background work share the same runtime and clients.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { AccessClient } from "@inventory/access-web/Access.runtime"
import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog.runtime"
import { makeApi } from "@inventory/client/Call.runtime"
import { takeEarly } from "@inventory/client/Early.browser"

import { devToolsLayer } from "@/Telemetry/DevTools.layer"
import { browserTelemetry } from "@/Telemetry/Telemetry.layer"

import { Api } from "../../api/v1/Api.contract.ts"
import { apiPrefix } from "../../api/v1/Version.data.ts"
import { $I } from "../../internal/identity.ts"
import { CatalogClientLive, UsageClientLive, catalogLiveReads } from "./Models.runtime.ts"
import { ofThisPage } from "./OfThisPage.rules.ts"

/**
 * A client derived from the API contract. Methods, payloads and errors are all typed from src/api/v1/Api.contract.ts.
 *
 * @category models
 */
export type Client = HttpApiClient.ForApi<typeof Api>

/** Reuses each early GET once; all other calls keep the API runtime's HTTP client and tracing. */
const withEarly = (client: HttpClient.HttpClient): HttpClient.HttpClient =>
  HttpClient.transform(
    client,
    Effect.fnUntraced(function* (response, request): Effect.fn.Return<
      HttpClientResponse.HttpClientResponse,
      HttpClientError.HttpClientError
    > {
      if (request.method !== "GET") return yield* response
      // Keyed by the address within the site, as it was asked for: an absolute URL is read for its path and query.
      const answer = S.decodeOption(S.URLFromString)(request.url).pipe(
        O.match({
          onNone: () => request.url,
          onSome: (url) => `${url.pathname}${url.search}`
        }),
        takeEarly
      )
      return yield* O.match(answer, {
        onNone: () => response,
        onSome: Effect.map((native: Response) => HttpClientResponse.fromWeb(request, native))
      })
    })
  )

/**
 * The browser's client for all groups of the app's API.
 *
 * @category services
 */
export interface ApiClientShape extends Client {}

class ApiClient extends Context.Service<ApiClient, ApiClientShape>()($I.id("ApiClient")) {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.gen(function* () {
      // Same origin: the browser sends the session cookie with every call, so nothing names the actor here.
      const client = yield* HttpApiClient.make(Api, { transformClient: (client) => client.pipe(withEarly, ofThisPage) })
      const system: ApiClientShape["system"] = client.system
      const identity: ApiClientShape["identity"] = client.identity
      const activity: ApiClientShape["activity"] = client.activity
      const imports: ApiClientShape["imports"] = client.imports
      const items: ApiClientShape["items"] = client.items
      const people: ApiClientShape["people"] = client.people
      const assistant: ApiClientShape["assistant"] = client.assistant
      return ApiClient.of({ system, identity, activity, imports, items, people, assistant })
    })
  ).pipe(Layer.provide(FetchHttpClient.layer))
}

/**
 * The browser's one runtime: the API client, each model's member client and, in development when `VITE_EFFECT_DEVTOOLS=true`, Effect DevTools
 * (`../Telemetry/DevTools.layer.ts`). Reading a file and restoring saved progress run here too (`catalogRuntime()`, the catalog screens' binding of it),
 * so DevTools has one connection and a Cancel anywhere interrupts the fiber it started.
 *
 * @category constructors
 */
export const appRuntime = ManagedRuntime.make(
  Layer.mergeAll(
    // The access and the catalog screens' clients are this one client, each seen through the groups it may call.
    Layer.mergeAll(
      ApiClient.pipe(Effect.service, Layer.effect(AccessClient)),
      ApiClient.pipe(Effect.service, Layer.effect(CatalogClient))
    ).pipe(Layer.provideMerge(ApiClient.layer)),
    UsageClientLive,
    CatalogClientLive,
    devToolsLayer
  ).pipe(Layer.provideMerge(browserTelemetry))
)

// One runtime under hot reload (development only; a production build has no `import.meta.hot`): when Vite runs this
// module again after an edit, the runtime it replaces is disposed first, so its DevTools socket and its model
// WebSocket close instead of living on beside the new ones.
const hot = O.fromUndefinedOr(import.meta.hot)
if (O.isSome(hot))
  hot.value.dispose(() => {
    Effect.runForkWith(Context.empty())(appRuntime.disposeEffect)
  })

/**
 * The same runtime's services as a layer, for the atom registry (`provideApi` from `@inventory/client/Api.runtime`): the atoms
 * call the API through this one client, so there is one connection to DevTools and one set of traces.
 *
 * @category layers
 */
export const appLayer = Layer.effectContext(appRuntime.contextEffect)

// The catalog screens start uploads and prefetch outside any component, so they are bound to this runtime here, once,
// before anything of theirs runs.
configureCatalog({
  ...makeApi(appRuntime, CatalogClient),
  runtime: appRuntime,
  apiPrefix,
  model: O.some(catalogLiveReads)
})
