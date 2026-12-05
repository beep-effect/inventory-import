/**
 * Read and claim the signed-in account's username from its settings.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"
import { actor } from "./Session.atoms.ts"

/**
 * Whether the account's sign-in username setting is open.
 *
 * @category constants
 */
export const usernameSettingsOpen = Atom.make(false)

/**
 * The username on the current account, refreshed when the signed-in identity changes.
 *
 * @category constants
 */
export const accountUsername = Atom.make((get) => {
  get(actor)
  return auth.currentUsername
})

/**
 * Save the entered username and read the authoritative value from the account.
 *
 * @category constants
 */
export const saveUsername = Atom.fn(
  (
    input: { readonly username: Redacted.Redacted<string>; readonly previous: O.Option<Redacted.Redacted<string>> },
    get
  ) => auth.claimUsername(input).pipe(Effect.tap(() => Effect.sync(() => get.refresh(accountUsername))))
)
