/**
 * Read the signed-in account's username with {@link accountUsername} and claim a new one with {@link saveUsername}.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { auth } from "../Access/Auth.browser.ts"
import { sessionView } from "./Session.atoms.ts"

/**
 * The username read from {@link auth} for the current account, refreshed when {@link sessionView} changes.
 *
 * @category constants
 */
export const accountUsername = Atom.make((get) => {
  get(sessionView)
  return auth.currentUsername
})

/**
 * Save the entered username through {@link auth} and refresh {@link accountUsername} to read the authoritative
 * value.
 *
 * @category constants
 */
export const saveUsername = Atom.fn(
  (
    input: { readonly username: Redacted.Redacted<string>; readonly previous: O.Option<Redacted.Redacted<string>> },
    get
  ) => auth.claimUsername(input).pipe(Effect.tap(() => Effect.sync(() => get.refresh(accountUsername))))
)
