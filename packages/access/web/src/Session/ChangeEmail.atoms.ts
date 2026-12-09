/**
 * State for changing the signed-in account's address: a code to the current address, then a code to the new one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"
import { refreshSession } from "./Session.atoms.ts"

/**
 * Whether the change-email dialog is open.
 *
 * @category constants
 */
export const changeEmailOpen = Atom.make(false)

/**
 * Whether a code has been asked for at the current address.
 *
 * @category constants
 */
export const currentCodeAsked = Atom.make(false)

/**
 * The new address awaiting its code.
 *
 * @category constants
 */
export const nextAddress = Atom.make(O.none<Redacted.Redacted<string>>())

/**
 * Whether the last code changed the address.
 *
 * @category constants
 */
export const changeEmailDone = Atom.make(false)

/**
 * Send a code to the current address.
 *
 * @category constants
 */
export const askCurrentCode = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestVerification(email).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        get.set(nextAddress, O.none())
        get.set(changeEmailDone, false)
        get.set(currentCodeAsked, true)
      })
    )
  )
)

/**
 * Send a code to the new address once the current address's code matches.
 *
 * @category constants
 */
export const askEmailChange = Atom.fn(
  (input: { readonly email: Redacted.Redacted<string>; readonly code: Redacted.Redacted<string> }, get) =>
    auth.requestEmailChange(input).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          get.set(nextAddress, O.some(input.email))
          get.set(changeEmailDone, false)
        })
      )
    )
)

/**
 * Change the address when the new address's code matches, then read the session again.
 *
 * @category constants
 */
export const confirmEmailChange = Atom.fn((code: Redacted.Redacted<string>, get) =>
  O.match(get(nextAddress), {
    onNone: () => Effect.void,
    onSome: (email) =>
      auth.changeEmail({ email, code }).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            get.set(changeEmailDone, true)
            get.set(nextAddress, O.none())
            get.set(currentCodeAsked, false)
            get.set(refreshSession, undefined)
          })
        )
      )
  })
)
