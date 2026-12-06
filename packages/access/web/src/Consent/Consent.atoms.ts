/**
 * The consent screen's reads and its Allow and Deny presses. The address carries the signed authorization query.
 * Allow and Deny post it back to Better Auth, which redirects the client with a code or with `access_denied`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { location } from "@inventory/ui/Route.atoms"

import { $I } from "../internal/identity.ts"

/** The public fields of a registered OAuth client; a client that registered no name reads as "This application". */
class PublicClient extends S.Opaque<PublicClient, { readonly brand: unique symbol }>()(
  S.Struct({
    client_name: S.String.pipe(
      S.withDecodingDefaultTypeKey(Effect.succeed("This application")),
      S.annotateKey({ description: "The name the client registered" })
    )
  }).pipe($I.annotate("PublicClient", { description: "The public fields of a registered OAuth client" }))
) {}

/** The consent endpoint's redirect. */
class ConsentRedirect extends S.Opaque<ConsentRedirect, { readonly brand: unique symbol }>()(
  S.Struct({
    redirect: S.Literal(true).pipe(S.annotateKey({ description: "Better Auth always asks the page to follow `url`" })),
    url: S.String.pipe(S.annotateKey({ description: "Where the client goes next" }))
  }).pipe($I.annotate("ConsentRedirect", { description: "The consent endpoint's redirect" }))
) {}

/** The schema an answer's body is read by, and the words said when it is not. */
interface BodyReading<CS extends S.Constraint> {
  readonly schema: CS
  readonly failure: string
}

/**
 * The client id on the consent address, when the authorization redirect put one there.
 *
 * @category getters
 */
export const consentClientId: Atom.Atom<O.Option<string>> = Atom.map(location, ({ params }) =>
  O.fromNullishOr(params.get("client_id"))
)

const signedQuery = Atom.map(location, ({ params }) => params.toString())

const browserClient = Effect.fnUntraced(function* (): Effect.fn.Return<HttpClient.HttpClient, never> {
  const context = yield* FetchHttpClient.layer.pipe(Layer.build, Effect.scoped)
  return Context.get(context, HttpClient.HttpClient)
})

const withCookies = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include" }))

const decodeBody: {
  <CS extends S.Constraint>(
    reading: BodyReading<CS>
  ): (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<CS["Type"], string, CS["DecodingServices"]>
  <CS extends S.Constraint>(
    response: HttpClientResponse.HttpClientResponse,
    reading: BodyReading<CS>
  ): Effect.Effect<CS["Type"], string, CS["DecodingServices"]>
} = dual(
  2,
  <CS extends S.Constraint>(
    response: HttpClientResponse.HttpClientResponse,
    reading: BodyReading<CS>
  ): Effect.Effect<CS["Type"], string, CS["DecodingServices"]> =>
    response.pipe(
      HttpClientResponse.filterStatusOk,
      Effect.flatMap(HttpIncomingMessage.schemaBodyJson(reading.schema)),
      Effect.mapError(() => reading.failure)
    )
)

/**
 * The registered client's name. A missing client reads as a failure the screen says in words.
 *
 * @category getters
 */
export const consentClientName: Atom.Atom<AsyncResult.AsyncResult<string, string>> = Atom.make((get) => {
  const id = get(consentClientId)
  if (O.isNone(id)) return Effect.fail("This address does not name a client.")
  const unread = "This client could not be read."
  return browserClient().pipe(
    Effect.flatMap((client) =>
      client.get(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id.value)}`).pipe(withCookies)
    ),
    Effect.mapError(() => unread),
    Effect.flatMap(decodeBody({ schema: PublicClient, failure: unread })),
    Effect.map((client) => client.client_name)
  )
})

/**
 * Posts Allow or Deny. A successful answer leaves this page for the address Better Auth returns.
 *
 * @category programs
 */
export const decideConsent = Atom.fn((accept: boolean, get) => {
  const unsaved = "The choice could not be saved."
  return browserClient().pipe(
    Effect.flatMap((client) =>
      client
        .post("/api/auth/oauth2/consent", {
          body: HttpBody.jsonUnsafe({ accept, oauth_query: get(signedQuery) })
        })
        .pipe(withCookies)
    ),
    Effect.mapError(() => unsaved),
    Effect.flatMap(decodeBody({ schema: ConsentRedirect, failure: unsaved })),
    Effect.tap((answer) => Effect.sync(() => window.location.assign(answer.url)))
  )
})
