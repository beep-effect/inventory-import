/**
 * The device approval page's code, the review of that code, and Approve and Deny. Looking up a code claims it for the
 * signed-in member. Approve and Deny post that code back to Better Auth.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as Atom from "effect/reactivity/Atom"

import { location } from "@inventory/ui/Route.atoms"

import { $I } from "../internal/identity.ts"
import { deviceWords } from "./Device.data.ts"

const ReviewBody = S.Struct({
  status: S.String.pipe(S.annotateKey({ description: "Whether the code is pending, approved or denied" })),
  client_id: S.String.pipe(S.annotateKey({ description: "The client asking" }), S.optionalKey),
  scope: S.String.pipe(S.annotateKey({ description: "The scope asked for" }), S.optionalKey)
}).pipe($I.annotate("ReviewBody", { description: "What Better Auth says about a user code" }))

const PublicClient = S.Struct({
  client_name: S.String.pipe(S.annotateKey({ description: "The name the client registered" }), S.optionalKey)
}).pipe($I.annotate("PublicClient", { description: "The public fields of a registered OAuth client" }))

const Saved = S.Struct({
  success: S.Literal(true).pipe(S.annotateKey({ description: "The choice was stored" }))
}).pipe($I.annotate("Saved", { description: "Approve or deny stored the choice" }))

const Refusal = S.Struct({
  message: S.String.pipe(S.annotateKey({ description: "Why the choice was refused" }))
}).pipe($I.annotate("Refusal", { description: "A refusal the page can read" }))

/**
 * A user code the member can approve or deny.
 *
 * @category models
 */
export type DeviceReview = {
  readonly status: string
  readonly name: string
}

/**
 * The code typed on the page, before Continue.
 *
 * @category atoms
 */
export const draftCode = Atom.make("")

/**
 * The code Continue submitted. An address that already carries `user_code` is used until this is set.
 *
 * @category atoms
 */
export const submittedCode = Atom.make("")

/**
 * The code to review: the one submitted on the page, or the one on the address.
 *
 * @category atoms
 */
export const requestedCode = Atom.readable((get) => {
  const submitted = get(submittedCode)
  if (submitted.length > 0) return submitted
  return O.match(O.fromNullishOr(get(location).params.get("user_code")), {
    onNone: () => "",
    onSome: (code) => code
  })
})

const named = (client: { readonly client_name?: string }): string =>
  O.match(O.fromNullishOr(client.client_name), { onNone: () => deviceWords.unnamed, onSome: (name) => name })

const browserClient = Effect.fnUntraced(function* (): Effect.fn.Return<HttpClient.HttpClient, never> {
  const context = yield* FetchHttpClient.layer.pipe(Layer.build, Effect.scoped)
  return Context.get(context, HttpClient.HttpClient)
})

const withCookies = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provideService(FetchHttpClient.RequestInit, { credentials: "include" }))

const decodeBody =
  <CS extends S.Constraint>(expected: { readonly schema: CS; readonly failure: string }) =>
  (response: HttpClientResponse.HttpClientResponse) =>
    response.pipe(
      HttpClientResponse.filterStatusOk,
      Effect.flatMap(HttpIncomingMessage.schemaBodyJson(expected.schema)),
      Effect.mapError(() => expected.failure)
    )

const clientName = (id: string) =>
  browserClient().pipe(
    Effect.flatMap((client) =>
      client.get(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`).pipe(withCookies)
    ),
    Effect.flatMap(decodeBody({ schema: PublicClient, failure: deviceWords.unnamed })),
    Effect.map(named),
    Effect.orElseSucceed(() => deviceWords.unnamed)
  )

const reviewOf = Effect.fn("device.reviewOf")(function* (code: string): Effect.fn.Return<DeviceReview, string> {
  const client = yield* browserClient()
  const response = yield* client
    .get(`/api/auth/device?user_code=${encodeURIComponent(code)}`)
    .pipe(withCookies, Effect.mapError(() => deviceWords.unreadable))
  const review = yield* decodeBody({ schema: ReviewBody, failure: deviceWords.unreadable })(response)
  const name = yield* O.match(O.fromNullishOr(review.client_id), {
    onNone: () => Effect.succeed(deviceWords.unnamed),
    onSome: clientName
  })
  return { status: review.status, name }
})

/**
 * The client and status for the code on the page. No code yet is an empty review, not a failure.
 *
 * @category atoms
 */
export const deviceReview = Atom.make((get) => {
  const code = get(requestedCode)
  if (code.length === 0) return Effect.succeed(O.none<DeviceReview>())
  return reviewOf(code).pipe(Effect.asSome)
})

const refusalOf = (response: HttpClientResponse.HttpClientResponse) =>
  HttpIncomingMessage.schemaBodyJson(Refusal)(response).pipe(
    Effect.map((refusal) => refusal.message),
    Effect.orElseSucceed(() => deviceWords.unsaved),
    Effect.flatMap(Effect.fail)
  )

/**
 * Posts Approve or Deny for the code on the page. The result is the sentence the page shows.
 *
 * @category atoms
 */
export const decideDevice = Atom.fn((approve: boolean, get) => {
  const code = get(requestedCode)
  if (code.length === 0) return Effect.fail(deviceWords.missing)
  return browserClient().pipe(
    Effect.flatMap((client) =>
      client
        .post(`/api/auth/device/${approve ? "approve" : "deny"}`, { body: HttpBody.jsonUnsafe({ userCode: code }) })
        .pipe(withCookies)
    ),
    Effect.mapError(() => deviceWords.unsaved),
    Effect.flatMap((response) =>
      response.status >= 200 && response.status < 300
        ? decodeBody({ schema: Saved, failure: deviceWords.unsaved })(response)
        : refusalOf(response)
    ),
    Effect.as(approve ? deviceWords.approved : deviceWords.denied)
  )
})
