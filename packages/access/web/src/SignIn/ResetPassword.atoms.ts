/**
 * State for setting a new password with an emailed code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"

/**
 * The address awaiting its reset code.
 *
 * @category constants
 */
export const resetDestination = Atom.make(O.none<Redacted.Redacted<string>>())

/**
 * Whether the last code set a new password.
 *
 * @category constants
 */
export const resetDone = Atom.make(false)

/**
 * Send a reset code for the entered address.
 *
 * @category constants
 */
export const askReset = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestPasswordReset(email).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        get.set(resetDestination, O.some(email))
        get.set(resetDone, false)
      })
    )
  )
)

/**
 * Set the new password when the code matches.
 *
 * @category constants
 */
export const confirmReset = Atom.fn(
  (input: { readonly code: Redacted.Redacted<string>; readonly password: Redacted.Redacted<string> }, get) =>
    O.match(get(resetDestination), {
      onNone: () => Effect.void,
      onSome: (email) =>
        auth.resetPassword({ email, code: input.code, password: input.password }).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              get.set(resetDone, true)
              get.set(resetDestination, O.none())
            })
          )
        )
    })
)
