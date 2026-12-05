/**
 * The device approval page's code, the review of that code, and Approve and Deny. Looking up a code claims it for the
 * signed-in member. Approve and Deny post that code back to Better Auth.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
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

const clientName = (id: string) =>
  Effect.tryPromise({
    try: async () => {
      const response = await fetch(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`, {
        credentials: "include"
      })
      if (!response.ok) return deviceWords.unnamed
      return await response.json()
    },
    catch: () => deviceWords.unnamed
  }).pipe(
    Effect.orElseSucceed(() => deviceWords.unnamed),
    Effect.map((body) =>
      O.match(S.decodeUnknownOption(PublicClient)(body), {
        onNone: () => deviceWords.unnamed,
        onSome: (client) => named(client)
      })
    )
  )

const reviewOf = Effect.fn("device.reviewOf")(function* (code: string): Effect.fn.Return<DeviceReview, string> {
  const body = yield* Effect.tryPromise({
    try: async () => {
      const response = await fetch(`/api/auth/device?user_code=${encodeURIComponent(code)}`, { credentials: "include" })
      if (!response.ok) throw new Error("missing")
      return await response.json()
    },
    catch: () => deviceWords.unreadable
  })
  const review = yield* S.decodeUnknownEffect(ReviewBody)(body).pipe(Effect.mapError(() => deviceWords.unreadable))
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
  return reviewOf(code).pipe(Effect.map(O.some))
})

const refusalOf = (body: unknown): string =>
  O.match(S.decodeUnknownOption(Refusal)(body), {
    onNone: () => deviceWords.unsaved,
    onSome: (refusal) => refusal.message
  })

/**
 * Posts Approve or Deny for the code on the page. The result is the sentence the page shows.
 *
 * @category atoms
 */
export const decideDevice = Atom.fn((approve: boolean, get) => {
  const code = get(requestedCode)
  if (code.length === 0) return Effect.fail(deviceWords.missing)
  return Effect.tryPromise({
    try: async () => {
      const response = await fetch(`/api/auth/device/${approve ? "approve" : "deny"}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userCode: code })
      })
      if (!response.ok) throw await response.json()
      return await response.json()
    },
    catch: (body) => refusalOf(body)
  }).pipe(
    Effect.flatMap((body) => S.decodeUnknownEffect(Saved)(body).pipe(Effect.mapError(() => deviceWords.unsaved))),
    Effect.map(() => (approve ? deviceWords.approved : deviceWords.denied))
  )
})
