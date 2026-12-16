/**
 * State for verifying an address with an emailed code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"

/**
 * Whether the signed-in verify dialog is open.
 *
 * @category constants
 */
export const verifyAddressOpen = Atom.make(false)

/**
 * The address awaiting its verification code.
 *
 * @category constants
 */
export const verifyDestination = Atom.make(O.none<Redacted.Redacted<string>>())

/**
 * Whether the last code verified the address.
 *
 * @category constants
 */
export const verifyDone = Atom.make(false)

/**
 * Send a verification code for the entered address.
 *
 * @category constants
 */
export const askVerification = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestVerification(email).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        get.set(verifyDestination, O.some(email))
        get.set(verifyDone, false)
      })
    )
  )
)

/**
 * Redeem the entered code.
 *
 * @category constants
 */
export const confirmVerification = Atom.fn((code: Redacted.Redacted<string>, get) =>
  O.match(get(verifyDestination), {
    onNone: () => Effect.void,
    onSome: (email) =>
      auth.verifyEmail({ email, code }).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            get.set(verifyDone, true)
            get.set(verifyDestination, O.none())
          })
        )
      )
  })
)
