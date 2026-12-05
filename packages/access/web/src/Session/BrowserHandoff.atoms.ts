/**
 * Browser requests for passing the current Inventory session between two browsers on this origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { request } from "@inventory/client/Http.browser"

import { refreshSession } from "./Session.atoms.ts"

const rejected = () => BetterAuthRefused.make({ status: O.none(), sentence: O.none() })
const codeBody = S.fromJsonString(S.Struct({ token: S.NonEmptyString.pipe(S.RedactedFromValue) }))
const decodeCode = S.decodeUnknownEffect(S.Struct({ token: S.NonEmptyString.pipe(S.RedactedFromValue) }))
const accepted = S.decodeUnknownEffect(S.Struct({ status: S.Literal(true) }))

const post = ({ path, body }: { readonly path: string; readonly body: string }) =>
  request(path, {
    method: "POST",
    body,
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(
    Effect.mapError(rejected),
    Effect.flatMap((response) =>
      response.ok
        ? Effect.tryPromise({ try: () => response.text(), catch: rejected }).pipe(
            Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Unknown)))
          )
        : Effect.fail(rejected())
    )
  )

/**
 * Whether the signed-in browser is showing the handoff dialog.
 *
 * @category constants
 */
export const handoffOpen = Atom.make(false)

/**
 * Issue a code only after the member presses the button in the dialog.
 *
 * @category constants
 */
export const startHandoff = Atom.fn(() =>
  post({ path: "/api/auth/browser-handoff/start", body: "{}" }).pipe(
    Effect.flatMap(decodeCode),
    Effect.map(({ token }) => token)
  )
)

/**
 * Redeem the code submitted by the receiving browser and refresh its Inventory identity.
 *
 * @category constants
 */
export const redeemHandoff = Atom.fn((token: Redacted.Redacted<string>, get) =>
  S.encodeEffect(codeBody)({ token }).pipe(
    Effect.flatMap((body) => post({ path: "/api/auth/browser-handoff/redeem", body })),
    Effect.flatMap(accepted),
    Effect.tap(() => Effect.sync(() => get.set(refreshSession, undefined))),
    Effect.asVoid
  )
)
