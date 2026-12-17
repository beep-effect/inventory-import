/**
 * The clients the browser's one runtime holds: the client for the app's whole API, seen by the access and the catalog
 * screens through the groups each may call, the member clients of the usage, the catalog and the access models, and
 * the signing page's client of the site's knowledge routes. The one thing
 * a reader must not break: nothing the page loads first imports this module. It brings the API's whole contract and
 * the catalog's domain, so `Api.runtime.ts` asks for it with `import()` as the runtime is built, and the sign-in screen
 * is drawn without waiting for it.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { AccessClient } from "@inventory/access-web/Access.runtime"
import { CatalogClient } from "@inventory/catalog-web/Catalog.runtime"
import { takeEarly } from "@inventory/client/Early.browser"

import { KnowledgeClientLive } from "@/Knowledge/Knowledge.runtime"

import { Api } from "../../api/v1/Api.contract.ts"
import { $I } from "../../internal/identity.ts"
import { AccessMemberClientLive, CatalogClientLive, UsageClientLive } from "./Models.runtime.ts"
import { ofThisPage } from "./OfThisPage.rules.ts"

/**
 * A client derived from the API contract. Its methods, payloads and errors use the same definition as the server.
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
 * Every client the runtime holds. The access and the catalog screens' clients are the one client for the whole API,
 * each seen through the groups it may call.
 *
 * @category layers
 */
export const clients = Layer.mergeAll(
  Layer.mergeAll(
    ApiClient.pipe(Effect.service, Layer.effect(AccessClient)),
    ApiClient.pipe(Effect.service, Layer.effect(CatalogClient))
  ).pipe(Layer.provideMerge(ApiClient.layer)),
  UsageClientLive,
  CatalogClientLive,
  AccessMemberClientLive,
  KnowledgeClientLive.pipe(
    Layer.provide(
      HttpClient.HttpClient.pipe(Effect.service, Effect.map(ofThisPage), Layer.effect(HttpClient.HttpClient))
    ),
    Layer.provide(FetchHttpClient.layer)
  )
)
