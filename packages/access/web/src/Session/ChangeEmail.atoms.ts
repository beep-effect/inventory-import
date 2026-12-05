/**
 * State for changing the signed-in account's address with a code sent to the new address.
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
 * Send a code to the new address.
 *
 * @category constants
 */
export const askEmailChange = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestEmailChange(email).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        get.set(nextAddress, O.some(email))
        get.set(changeEmailDone, false)
      })
    )
  )
)

/**
 * Change the address when the code matches, then read the session again.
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
            get.set(refreshSession, undefined)
          })
        )
      )
  })
)
