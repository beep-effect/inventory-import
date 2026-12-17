/**
 * Browser requests for passing the current Inventory session between two browsers on this origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { withStatics } from "@beep/schema/SchemaUtils"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { $I } from "../internal/identity.ts"
import { authAnswer } from "./AuthAnswer.browser.ts"
import { accountChangeCompleted } from "./Session.atoms.ts"

class HandoffCode extends S.Opaque<HandoffCode, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.NonEmptyString.pipe(S.RedactedFromValue, S.annotateKey({ description: "One-time browser handoff token" }))
  }).pipe($I.annotate("HandoffCode", { description: "The code the issuing browser displays for handoff" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ encodeUnknownEffect: S.encodeUnknownEffect(wire) }))
  )
}

/**
 * Read the token entered in the receiving browser with the same schema as the issued code.
 *
 * @category constructors
 */
export const readHandoff = readScalarForm(HandoffCode)

class HandoffAccepted extends S.Opaque<HandoffAccepted, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal(true) }).pipe(
    $I.annotate("HandoffAccepted", { description: "Confirmation that the receiving browser redeemed the handoff code" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const post = ({ path, body }: { readonly path: string; readonly body: string }) =>
  authAnswer({ path, init: { method: "POST", body, headers: { "content-type": "application/json" } } })

/**
 * Copy only a code the person explicitly asked to share.
 *
 * @category programs
 */
export const copyHandoff = Atom.fn((code: Redacted.Redacted<string>) =>
  Effect.tryPromise({
    try: () => navigator.clipboard.writeText(Redacted.value(code)),
    catch: () => "ClipboardUnavailable"
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Issue a code only after the member presses the button in Settings.
 *
 * @category constants
 */
export const startHandoff = Atom.fn(() =>
  post({ path: "/api/auth/browser-handoff/start", body: "{}" }).pipe(
    Effect.flatMap(HandoffCode.decodeUnknownEffect),
    Effect.map(({ token }) => token)
  )
).pipe(Atom.setIdleTTL(0))

/**
 * Redeem the code submitted by the receiving browser and refresh its Inventory identity.
 *
 * @category constants
 */
export const redeemHandoff = Atom.fn((token: Redacted.Redacted<string>, get) =>
  HandoffCode.FromJson.encodeUnknownEffect({ token }).pipe(
    Effect.flatMap((body) => post({ path: "/api/auth/browser-handoff/redeem", body })),
    Effect.flatMap(HandoffAccepted.decodeUnknownEffect),
    Effect.tap(() => Effect.sync(() => get.set(accountChangeCompleted, undefined))),
    Effect.asVoid
  )
)
