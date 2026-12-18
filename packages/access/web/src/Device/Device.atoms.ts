/**
 * A link fills the input through {@link linkedCode}. The member can switch accounts before Continue calls
 * {@link submitDevice} to start {@link deviceReview} for the displayed account.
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

/**
 * The device page's tab title, translated through {@link grantLabels}.
 *
 * @category constants
 */
export const deviceTitle = Atom.map(grantLabels, (say) => say("DeviceTitle"))

/**
 * Keep the user code from the {@link location} query private until the page displays it in the input.
 *
 * @category constants
 */
export const linkedCode = Atom.map(location, ({ params }) =>
  O.map(O.fromNullishOr(params.get("user_code")), Redacted.make)
)

const submitted = Atom.make(O.none<Redacted.Redacted<string>>())

/** Each code sent through {@link submitDevice} triggers a fresh {@link reviewDevice} lookup, even on retry.
 * @category constants
 */
export const deviceReview = Atom.make((get) =>
  O.match(get(submitted), {
    onNone: () => Effect.succeedNone,
    onSome: (code) => reviewDevice(code).pipe(Effect.map((client) => O.some({ code, client })))
  })
)

/**
 * {@link makeGrant} binds the decision to {@link deviceReview} so {@link answerDevice} receives the reviewed code.
 *
 * @category constants
 */
export const deviceGrant = makeGrant({
  review: deviceReview,
  send: ({ request, accept }) => answerDevice({ code: request.code, accept })
})

/** Clear a previous refusal in {@link deviceGrant} or start a new lookup through {@link deviceReview}.
 * Submissions are ignored while {@link grantLocked} is true, a lookup is pending or a decision is saving.
 * @category constants
 */
export const submitDevice = Atom.fnSync((code: O.Option<Redacted.Redacted<string>>, get) => {
  if (get(grantLocked) || get(deviceReview).waiting || GrantState.State.guards.Saving(get(deviceGrant.state))) return
  get.set(submitted, code)
})
