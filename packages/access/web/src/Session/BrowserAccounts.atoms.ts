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
const BrowserAccountsAnswer = S.Struct({
  current: UserId,
  accounts: S.Array(S.Struct({ id: UserId, name: S.String, email: AccountEmail }))
}).pipe(withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) })))

const RememberAccount = S.Struct({ current: UserId }).pipe(
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
)

const SelectAccount = S.Struct({ current: UserId, account: UserId }).pipe(
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
)

const BrowserAccountAccepted = S.Struct({ status: S.Literal(true) }).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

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
  RememberAccount.FromJson.encodeEffect({ current }).pipe(Effect.flatMap(post("remember")))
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
    SelectAccount.FromJson.encodeEffect({ current: input.current, account: input.account }).pipe(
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
