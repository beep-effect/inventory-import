/**
 * The browser's requests to Better Auth from an approval page: a fetch client, the cookies it sends, and a body read
 * against a schema whose failure is one sentence the page shows.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"

/**
 * A fetch client for one request from the page.
 *
 * @category programs
 */
export const browserClient = Effect.fnUntraced(function* (): Effect.fn.Return<HttpClient.HttpClient, never> {
  const context = yield* FetchHttpClient.layer.pipe(Layer.build, Effect.scoped)
  return Context.get(context, HttpClient.HttpClient)
})

/**
 * Sends the session cookie with every request the effect makes.
 *
 * @category combinators
 */
export const withCookies = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include" }))

/**
 * Reads a successful response's body as the schema says, or fails with the page's sentence.
 *
 * @category converting
 */
export const decodeBody =
  <CS extends S.Constraint>(expected: { readonly schema: CS; readonly failure: string }) =>
  (response: HttpClientResponse.HttpClientResponse) =>
    response.pipe(
      HttpClientResponse.filterStatusOk,
      Effect.flatMap(HttpIncomingMessage.schemaBodyJson(expected.schema)),
      Effect.mapError(() => expected.failure)
    )
