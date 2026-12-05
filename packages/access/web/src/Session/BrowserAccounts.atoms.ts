/**
 * Browser-local account choices. Inventory returns names and IDs, and Better Auth keeps the device cookies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

import { refreshSession } from "./Session.atoms.ts"

const refused = () => BetterAuthRefused.make({ status: O.none(), sentence: O.none() })
const load = (input: { readonly path: string; readonly init: RequestInit }) =>
  request("/api/auth/browser-accounts/" + input.path, {
    ...input.init,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(
    Effect.mapError(refused),
    Effect.flatMap((response) =>
      response.ok
        ? Effect.tryPromise({ try: () => response.text(), catch: refused }).pipe(
            Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Unknown)))
          )
        : Effect.fail(refused())
    )
  )
const decodeList = S.decodeUnknownEffect(
  S.Struct({
    current: UserId,
    accounts: S.Array(S.Struct({ id: UserId, name: S.String, email: AccountEmail }))
  })
)
const currentBody = S.fromJsonString(S.Struct({ current: UserId }))
const selectionBody = S.fromJsonString(S.Struct({ current: UserId, account: UserId }))
const accepted = S.decodeUnknownEffect(S.Struct({ status: S.Literal(true) }))
const post = (path: string) => (body: string) =>
  load({ path, init: { method: "POST", body, headers: { "content-type": "application/json" } } }).pipe(
    Effect.flatMap(accepted)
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
  load({ path: "list", init: { method: "GET" } }).pipe(Effect.flatMap(decodeList))
)

/**
 * Keep the active account available when a second account signs in, including sessions created before device switching.
 *
 * @category constants
 */
export const rememberAccount = Atom.fn((current: UserId) =>
  S.encodeEffect(currentBody)({ current }).pipe(Effect.flatMap(post("remember")))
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
    S.encodeEffect(selectionBody)({ current: input.current, account: input.account }).pipe(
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
const continueBody = S.fromJsonString(S.Struct({ account: UserId }))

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
  S.encodeEffect(continueBody)({ account }).pipe(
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
