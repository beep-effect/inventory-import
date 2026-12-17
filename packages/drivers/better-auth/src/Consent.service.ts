/**
 * Browser requests for OAuth approval. Keep the signed query and redirect out of diagnostic output.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"

import { BetterAuthRefused } from "./BetterAuthClient.schema.ts"
import { $I } from "./internal/identity.ts"

class PublicClient extends S.Opaque<PublicClient, { readonly brand: unique symbol }>()(
  S.Struct({
    client_name: S.OptionFromOptionalNullOr(S.String).annotateKey({ description: "The registered application name" })
  }).pipe($I.annotate("PublicClient", { description: "The public OAuth client details" }))
) {}

class ConsentRedirect extends S.Opaque<ConsentRedirect, { readonly brand: unique symbol }>()(
  S.Struct({
    redirect: S.Literal(true).annotateKey({ description: "The server asks the browser to continue" }),
    url: S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "The client callback with its result" })
  }).pipe($I.annotate("ConsentRedirect", { description: "The callback after a consent decision" }))
) {}

/** Decode only a successful response made with the browser session.
 * @category combinators
 */
export const grantResponse =
  <Schema extends S.Codec<unknown, unknown>>(schema: Schema) =>
  <E>(request: Effect.Effect<HttpClientResponse.HttpClientResponse, E, HttpClient.HttpClient>) =>
    FetchHttpClient.layer.pipe(
      Layer.build,
      Effect.flatMap((context) => request.pipe(Effect.provideContext(context))),
      Effect.scoped,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpIncomingMessage.schemaBodyJson(schema)),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include" }),
      Effect.mapError(() => BetterAuthRefused.make({ status: O.none(), sentence: O.none() }))
    )

/** Look up the name of the application asking for access.
 * @category programs
 */
export const publicClientName = (id: string) =>
  HttpClient.get(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`).pipe(
    grantResponse(PublicClient),
    Effect.map((client) => client.client_name)
  )

/** Return the signed authorization request and the person's choice to the issuer.
 * @category programs
 */
export const answerConsent = ({
  accept,
  query
}: {
  readonly accept: boolean
  readonly query: Redacted.Redacted<string>
}) =>
  HttpClient.post("/api/auth/oauth2/consent", {
    body: HttpBody.jsonUnsafe({ accept, oauth_query: Redacted.value(query) })
  }).pipe(
    grantResponse(ConsentRedirect),
    Effect.map((answer) => answer.url)
  )
