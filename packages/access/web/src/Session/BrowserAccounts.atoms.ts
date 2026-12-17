/**
 * Browser-local account choices. Inventory returns names and IDs, and Better Auth keeps the device cookies.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { withFreshAccount } from "@beep/better-auth/Client"
import { withStatics } from "@beep/schema/SchemaUtils"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { withAccountSelection } from "./AccountSelection.browser.ts"
import { authAnswer } from "./AuthAnswer.browser.ts"
import { withFreshSignIn } from "./FreshSignIn.atoms.ts"
import { accountChangeCompleted, refreshSession } from "./Session.atoms.ts"

const load = (input: { readonly path: string; readonly init: RequestInit }) =>
  authAnswer({ path: "/api/auth/browser-accounts/" + input.path, init: input.init })
class BrowserAccountsAnswer extends S.Opaque<BrowserAccountsAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    current: UserId,
    accounts: S.Array(S.Struct({ id: UserId, name: S.String, email: AccountEmail }))
  }).pipe(
    $I.annotate("BrowserAccountsAnswer", {
      description: "The active account and the accounts remembered in this browser"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class RememberAccount extends S.Opaque<RememberAccount, { readonly brand: unique symbol }>()(
  S.Struct({ current: UserId }).pipe(
    $I.annotate("RememberAccount", { description: "An account to remember on this browser" })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ encodeUnknownEffect: S.encodeUnknownEffect(wire) }))
  )
}

class SelectAccount extends S.Opaque<SelectAccount, { readonly brand: unique symbol }>()(
  S.Struct({ current: UserId, account: UserId }).pipe(
    $I.annotate("SelectAccount", { description: "The active account and the remembered account to change" })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ encodeUnknownEffect: S.encodeUnknownEffect(wire) }))
  )
}

class BrowserAccountAccepted extends S.Opaque<BrowserAccountAccepted, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal(true) }).pipe(
    $I.annotate("BrowserAccountAccepted", { description: "Confirmation that the browser account operation succeeded" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const post = (path: string) => (body: string) =>
  load({ path, init: { method: "POST", body, headers: { "content-type": "application/json" } } }).pipe(
    Effect.flatMap(BrowserAccountAccepted.decodeUnknownEffect)
  )

const readAccounts = load({ path: "list", init: { method: "GET" } }).pipe(
  Effect.flatMap(BrowserAccountsAnswer.decodeUnknownEffect)
)

/**
 * Bind the first request and any fresh retry to the account displayed in Settings.
 *
 * @category combinators
 */
export const withDisplayedAccount =
  (email: AccountEmail) =>
  <A, E, R>(request: Effect.Effect<A, E, R>) =>
    readAccounts.pipe(
      Effect.flatMap(({ current, accounts }) =>
        Effect.fromOption(A.findFirst(accounts, (account) => account.id === current && Eq.equals(account.email, email)))
      ),
      Effect.flatMap(({ id }) => request.pipe(withFreshAccount(id), withFreshSignIn))
    )

/**
 * Accounts that Better Auth recognizes in this browser's signed cookies.
 *
 * @category constants
 */
export const browserAccounts = Atom.make(readAccounts)

/**
 * Keep the active account available when a second account signs in, including sessions created before device switching.
 *
 * @category constants
 */
export const rememberAccount = Atom.fn((current: UserId) =>
  RememberAccount.FromJson.encodeUnknownEffect({ current }).pipe(Effect.flatMap(post("remember")), withAccountSelection)
)

/**
 * Apply a selection to the account menu the member actually saw and refresh the signed-in identity.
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
    SelectAccount.FromJson.encodeUnknownEffect({ current: input.current, account: input.account }).pipe(
      Effect.flatMap(post(input.path)),
      withAccountSelection,
      Effect.tap(() =>
        Effect.sync(() => {
          if (input.path === "select") return get.set(accountChangeCompleted, undefined)
          get.refresh(browserAccounts)
        })
      )
    )
)

const decodeRemaining = S.decodeUnknownEffect(
  S.Struct({ accounts: S.Array(S.Struct({ id: UserId, name: S.String, email: AccountEmail })) })
)
class ContinueAccount extends S.Opaque<ContinueAccount, { readonly brand: unique symbol }>()(
  S.Struct({ account: UserId }).pipe(
    $I.annotate("ContinueAccount", { description: "The account a browser continues with after a session ends" })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ encodeUnknownEffect: S.encodeUnknownEffect(wire) }))
  )
}

/**
 * Accounts still signed in on this browser after the active one's session ended. Empty while an account is active.
 *
 * @category constants
 */
export const remainingAccounts = Atom.make(
  load({ path: "remaining", init: { method: "GET" } }).pipe(Effect.flatMap(decodeRemaining))
)

/**
 * Open the account someone chose on the signed-out page, then ask who is signed in again.
 *
 * @category constants
 */
export const continueAsAccount = Atom.fn((account: UserId, get) =>
  ContinueAccount.FromJson.encodeUnknownEffect({ account }).pipe(
    Effect.flatMap(post("continue")),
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
