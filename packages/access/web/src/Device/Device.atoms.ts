/**
 * A link can fill the code. Continue claims it for the displayed account, so the member can switch first.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { answerDevice, reviewDevice } from "@beep/better-auth/Client"

import { location } from "@inventory/ui/Route.atoms"

import { grantLabels, grantLocked, makeGrant } from "../Consent/Grant.atoms.ts"
import * as GrantState from "../Consent/Grant.state.ts"

/** The device page's translated tab title.
 * @category constants
 */
export const deviceTitle = Atom.map(grantLabels, (say) => say("DeviceTitle"))

/** Keep a link's code private until it is shown in the input.
 * @category constants
 */
export const linkedCode = Atom.map(location, ({ params }) =>
  O.map(O.fromNullishOr(params.get("user_code")), Redacted.make)
)

const submitted = Atom.make(O.none<Redacted.Redacted<string>>())

/** Every submission runs a new lookup, even when retrying the same code.
 * @category constants
 */
export const deviceReview = Atom.make((get) =>
  O.match(get(submitted), {
    onNone: () => Effect.succeedNone,
    onSome: (code) => reviewDevice(code).pipe(Effect.map((client) => O.some({ code, client })))
  })
)

/** The decision always uses the reviewed code.
 * @category constants
 */
export const deviceGrant = makeGrant({
  review: deviceReview,
  send: ({ request, accept }) => answerDevice({ code: request.code, accept })
})

/** Clear a previous refusal or start a new lookup.
 * @category constants
 */
export const submitDevice = Atom.fnSync((code: O.Option<Redacted.Redacted<string>>, get) => {
  if (get(grantLocked) || get(deviceReview).waiting || GrantState.State.guards.Saving(get(deviceGrant.state))) return
  get.set(submitted, code)
})
