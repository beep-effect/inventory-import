/**
 * State for the two steps of sign-in by email code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"
import { refreshSession } from "../Session/Session.atoms.ts"

/**
 * The address awaiting its code.
 *
 * @category constants
 */
export const destination = Atom.make(O.none<Redacted.Redacted<string>>())
/**
 * Send a sign-in code for the entered address.
 *
 * @category constants
 */
export const ask = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestCode(email).pipe(Effect.tap(() => Effect.sync(() => get.set(destination, O.some(email)))))
)
/**
 * Redeem the entered code and refresh the session.
 *
 * @category constants
 */
export const redeem = Atom.fn((code: Redacted.Redacted<string>, get) =>
  O.match(get(destination), {
    onNone: () => Effect.void,
    onSome: (email) =>
      auth.redeemCode({ email, code }).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            get.set(destination, O.none())
            get.set(refreshSession, undefined)
          })
        )
      )
  })
)
