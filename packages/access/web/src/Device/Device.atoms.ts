/**
 * The device approval page's code, the review of that code, and Approve and Deny. Looking up a code claims it for the
 * signed-in member. Approve and Deny post that code back to Better Auth.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { location } from "@inventory/ui/Route.atoms"

import { browserClient, decodeBody, withCookies } from "../Access/AuthRequest.browser.ts"
import { $I } from "../internal/identity.ts"
import { deviceWords } from "./Device.data.ts"

// literal-case: Better Auth's device endpoint writes the status in lower case
const DeviceStatus = LiteralKit(["pending", "approved", "denied"]).pipe(
  $I.annotate("DeviceStatus", { description: "Where a user code stands" })
)

type DeviceStatus = typeof DeviceStatus.Type

class ReviewBody extends S.Opaque<ReviewBody, { readonly brand: unique symbol }>()(
  S.Struct({
    status: DeviceStatus.pipe(S.annotateKey({ description: "Whether the code is pending, approved or denied" })),
    client_id: S.OptionFromOptionalNullOr(S.String).pipe(S.annotateKey({ description: "The client asking" }))
  }).pipe($I.annotate("ReviewBody", { description: "What Better Auth says about a user code" }))
) {}

class DeviceClient extends S.Opaque<DeviceClient, { readonly brand: unique symbol }>()(
  S.Struct({
    client_name: S.OptionFromOptionalNullOr(S.String).pipe(
      S.annotateKey({ description: "The name the client registered, when it registered one" })
    )
  }).pipe($I.annotate("DeviceClient", { description: "The public fields of the client a code was issued to" }))
) {}

class Saved extends S.Opaque<Saved, { readonly brand: unique symbol }>()(
  S.Struct({
    success: S.Literal(true).pipe(S.annotateKey({ description: "The choice was stored" }))
  }).pipe($I.annotate("Saved", { description: "Approve or deny stored the choice" }))
) {}

class Refusal extends S.Opaque<Refusal, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.String.pipe(S.annotateKey({ description: "Why the choice was refused" }))
  }).pipe($I.annotate("Refusal", { description: "A refusal the page can read" }))
) {}

/**
 * A user code the member can approve or deny, and the registered name of the client asking, when it gave one.
 *
 * @category models
 */
export type DeviceReview = {
  readonly status: DeviceStatus
  readonly name: O.Option<string>
}

/**
 * The code typed on the page, before Continue.
 *
 * @category constants
 */
export const draftCode = Atom.make("")

/**
 * The code Continue submitted. An address that already carries `user_code` is used until this is set.
 *
 * @category constants
 */
export const submittedCode = Atom.make(O.none<string>())

/**
 * The code to review: the one submitted on the page, or the one on the address.
 *
 * @category getters
 */
export const requestedCode: Atom.Atom<O.Option<string>> = Atom.readable((get) =>
  O.orElse(get(submittedCode), () =>
    O.fromNullishOr(get(location).params.get("user_code")).pipe(O.filter(Str.isNonEmpty))
  )
)

const clientName = (id: string) =>
  browserClient().pipe(
    Effect.flatMap((client) =>
      client.get(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`).pipe(withCookies)
    ),
    Effect.flatMap(decodeBody({ schema: DeviceClient, failure: deviceWords.unnamed })),
    Effect.map((client) => client.client_name),
    Effect.orElseSucceed(() => O.none<string>())
  )

const reviewOf = Effect.fn("device.reviewOf")(function* (code: string): Effect.fn.Return<DeviceReview, string> {
  const client = yield* browserClient()
  const response = yield* client.get(`/api/auth/device?user_code=${encodeURIComponent(code)}`).pipe(
    withCookies,
    Effect.mapError(() => deviceWords.unreadable)
  )
  const review = yield* decodeBody({ schema: ReviewBody, failure: deviceWords.unreadable })(response)
  const name = yield* O.match(review.client_id, {
    onNone: () => Effect.succeed(O.none<string>()),
    onSome: clientName
  })
  return { status: review.status, name }
})

/**
 * The client and status for the code on the page. No code yet is an empty review, not a failure.
 *
 * @category getters
 */
export const deviceReview = Atom.make((get) =>
  O.match(get(requestedCode), {
    onNone: () => Effect.succeed(O.none<DeviceReview>()),
    onSome: (code) => reviewOf(code).pipe(Effect.asSome)
  })
)

/**
 * Whether the code on the page is read and still waits for Approve or Deny.
 *
 * @category predicates
 */
export const devicePending: Atom.Atom<boolean> = Atom.map(
  deviceReview,
  (review) =>
    AsyncResult.isSuccess(review) &&
    !review.waiting &&
    O.exists(review.value, (read) => DeviceStatus.is.pending(read.status))
)

const refusalOf = (response: HttpClientResponse.HttpClientResponse) =>
  HttpIncomingMessage.schemaBodyJson(Refusal)(response).pipe(
    Effect.map((refusal) => refusal.message),
    Effect.orElseSucceed(() => deviceWords.unsaved),
    Effect.flatMap(Effect.fail)
  )

const decide = (choice: { readonly code: string; readonly approve: boolean }) =>
  browserClient().pipe(
    Effect.flatMap((client) =>
      client
        .post(`/api/auth/device/${choice.approve ? "approve" : "deny"}`, {
          body: HttpBody.jsonUnsafe({ userCode: choice.code })
        })
        .pipe(withCookies)
    ),
    Effect.mapError(() => deviceWords.unsaved),
    Effect.flatMap((response) =>
      response.status >= 200 && response.status < 300
        ? decodeBody({ schema: Saved, failure: deviceWords.unsaved })(response)
        : refusalOf(response)
    ),
    Effect.as(choice.approve ? deviceWords.approved : deviceWords.denied)
  )

/**
 * Posts Approve or Deny for the code on the page. The result is the sentence the page shows.
 *
 * @category programs
 */
export const decideDevice = Atom.fn((approve: boolean, get) =>
  O.match(get(requestedCode), {
    onNone: () => Effect.fail(deviceWords.missing),
    onSome: (code) => decide({ code, approve })
  })
)

/**
 * Whether Approve or Deny is being saved.
 *
 * @category predicates
 */
export const deviceSaving: Atom.Atom<boolean> = Atom.map(
  decideDevice,
  (decision) => AsyncResult.isSuccess(decision) && decision.waiting
)
