/**
 * Browser requests for passing the current Inventory session between two browsers on this origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { request } from "@inventory/client/Http.browser"

import { refreshSession } from "./Session.atoms.ts"

const HandoffCode = S.Struct({ token: S.NonEmptyString.pipe(S.RedactedFromValue) }).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
)

const HandoffAccepted = S.Struct({ status: S.Literal(true) }).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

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
    Effect.mapError(BetterAuthRefused.unanswered),
    Effect.flatMap((response) =>
      response.ok
        ? Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
            Effect.flatMap(UnknownValue.FromJson.decodeUnknownEffect)
          )
        : Effect.fail(BetterAuthRefused.unanswered())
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
    Effect.flatMap(HandoffCode.decodeUnknownEffect),
    Effect.map(({ token }) => token)
  )
)

/**
 * Redeem the code submitted by the receiving browser and refresh its Inventory identity.
 *
 * @category constants
 */
export const redeemHandoff = Atom.fn((token: Redacted.Redacted<string>, get) =>
  HandoffCode.FromJson.encodeEffect({ token }).pipe(
    Effect.flatMap((body) => post({ path: "/api/auth/browser-handoff/redeem", body })),
    Effect.flatMap(HandoffAccepted.decodeUnknownEffect),
    Effect.tap(() => Effect.sync(() => get.set(refreshSession, undefined))),
    Effect.asVoid
  )
)
