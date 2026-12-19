/**
 * Browser-local account choices. Inventory returns names and IDs, and Better Auth keeps the device cookies.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Atom from "effect/reactivity/Atom"

import { withFreshAccount } from "@beep/better-auth/Client"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { UserId } from "@inventory/kernel/Ids"

import { withAccountSelection } from "./AccountSelection.browser.ts"
import { withFreshSignIn } from "./FreshSignIn.atoms.ts"
import { accountChangeCompleted, refreshSession } from "./Session.atoms.ts"
import { sessionBrowser } from "./SessionBrowser.browser.ts"

/**
 * Bind the first request through {@link withFreshAccount} and any retry through {@link withFreshSignIn} to the
 * account displayed in Settings.
 *
 * @category combinators
 */
export const withDisplayedAccount =
  (email: AccountEmail) =>
  <A, E, R>(request: Effect.Effect<A, E, R>) =>
    sessionBrowser.list.pipe(
      Effect.flatMap(({ current, accounts }) =>
        Effect.fromOption(A.findFirst(accounts, (account) => account.id === current && Eq.equals(account.email, email)))
      ),
      Effect.flatMap(({ id }) => request.pipe(withFreshAccount(id), withFreshSignIn))
    )

/**
 * Accounts that Better Auth recognizes in this browser's signed cookies. {@link changeBrowserAccount} refreshes
 * this list after removing an account and {@link continueAsAccount} refreshes it after reopening one.
 *
 * @category constants
 */
export const browserAccounts = Atom.make(sessionBrowser.list)

/**
 * Keep the active account available when a second account signs in, including sessions created before device switching.
 *
 * @category constants
 */
export const rememberAccount = Atom.fn((current: UserId) =>
  sessionBrowser.remember({ current }).pipe(withAccountSelection)
)

/**
 * Apply a selection to the account menu the member actually saw. Selecting an account triggers {@link accountChangeCompleted} and removing one refreshes {@link browserAccounts}.
 *
 * @category constants
 */
export const changeBrowserAccount = Atom.fn(
  (
    input: {
      readonly path: "select" | "remove"
      readonly current: UserId
      readonly account: UserId
    },
    get
  ) =>
    sessionBrowser[input.path]({ current: input.current, account: input.account }).pipe(
      withAccountSelection,
      Effect.tap(() =>
        Effect.sync(() => {
          if (input.path === "select") return get.set(accountChangeCompleted, undefined)
          get.refresh(browserAccounts)
        })
      )
    )
)

/**
 * Accounts still signed in on this browser after the active one's session ended. Empty while an account is active.
 * {@link continueAsAccount} opens one of the remaining accounts.
 *
 * @category constants
 */
export const remainingAccounts = Atom.make(sessionBrowser.remaining)

/**
 * Open the account chosen on the signed-out page. On success, refresh both {@link remainingAccounts} and
 * {@link browserAccounts}, then ask who is signed in through {@link refreshSession}.
 *
 * @category constants
 */
export const continueAsAccount = Atom.fn((account: UserId, get) =>
  sessionBrowser.continue({ account }).pipe(
    withAccountSelection,
    Effect.tap(() =>
      Effect.sync(() => {
        get.refresh(remainingAccounts)
        get.refresh(browserAccounts)
        get.set(refreshSession, undefined)
      })
    )
  )
)
