/**
 * Read the public application before answering its signed OAuth query.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { answerConsent, publicClientName } from "@beep/better-auth/Client"

import { location } from "@inventory/ui/Route.atoms"

import { grantLabels, makeGrant } from "./Grant.atoms.ts"

/** The consent page's translated tab title.
 * @category constants
 */
export const consentTitle = Atom.map(grantLabels, (say) => say("ConsentTitle"))

/** An address without a client cannot be approved.
 * @category constants
 */
export const consentReview = Atom.make((get) => {
  const { params } = get(location)
  const id = O.fromNullishOr(params.get("client_id")).pipe(O.filter(Str.isNonEmpty))
  if (O.isNone(id)) return Effect.succeedNone
  const query = Redacted.make(params.toString())
  return publicClientName(id.value).pipe(Effect.map((name) => O.some({ client: { id: id.value, name }, query })))
})

/** Only follow the redirect returned for the reviewed query.
 * @category constants
 */
export const consentGrant = makeGrant({
  review: consentReview,
  send: ({ request, accept }) =>
    answerConsent({ accept, query: request.query }).pipe(
      Effect.flatMap((url) => Effect.sync(() => window.location.assign(Redacted.value(url))))
    )
})
