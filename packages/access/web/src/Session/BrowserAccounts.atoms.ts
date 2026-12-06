/**
 * Browser-local account choices. Inventory returns names and IDs, and Better Auth keeps the device cookies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { refreshSession } from "./Session.atoms.ts"

const load = (input: { readonly path: string; readonly init: RequestInit }) =>
  request("/api/auth/browser-accounts/" + input.path, {
    ...input.init,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(
    Effect.mapError(BetterAuthRefused.unanswered),
    Effect.flatMap((response) =>
      response.ok
        ? Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
            Effect.flatMap(UnknownValue.FromJson.decodeUnknownEffect)
          )
        : Effect.fail(BetterAuthRefused.unanswered())
    )
  )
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

/**
 * Whether the member is choosing accounts on this browser.
 *
 * @category constants
 */
export const browserAccountsOpen = Atom.make(false)

/**
 * Accounts that Better Auth recognizes in this browser's signed cookies.
 *
 * @category constants
 */
export const browserAccounts = Atom.make(
  load({ path: "list", init: { method: "GET" } }).pipe(Effect.flatMap(BrowserAccountsAnswer.decodeUnknownEffect))
)

/**
 * Keep the active account available when a second account signs in, including sessions created before device switching.
 *
 * @category constants
 */
export const rememberAccount = Atom.fn((current: UserId) =>
  RememberAccount.FromJson.encodeUnknownEffect({ current }).pipe(Effect.flatMap(post("remember")))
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
      Effect.tap(() =>
        Effect.sync(() => {
          get.refresh(browserAccounts)
          get.set(refreshSession, undefined)
          get.set(browserAccountsOpen, false)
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
    Effect.tap(() =>
      Effect.sync(() => {
        get.refresh(remainingAccounts)
        get.refresh(browserAccounts)
        get.set(refreshSession, undefined)
      })
    )
  )
)
