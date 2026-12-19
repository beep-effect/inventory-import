/**
 * Browser requests for passing the current Inventory session between two browsers on this origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { HandoffCode } from "@beep/better-auth/ClientSchema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { accountChangeCompleted } from "./Session.atoms.ts"
import { sessionBrowser } from "./SessionBrowser.browser.ts"

/**
 * Use {@link readScalarForm} to read the token entered in the receiving browser with the same
 * {@link HandoffCode} schema as the issued code.
 *
 * @category constructors
 */
export const readHandoff = readScalarForm(HandoffCode)

/**
 * Copy only the {@link HandoffCode} token the person explicitly asked to share.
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
 * Issue a {@link HandoffCode} through {@link sessionBrowser} only after the member presses the button in
 * Settings.
 *
 * @category constants
 */
export const startHandoff = Atom.fn(() => sessionBrowser.startHandoff).pipe(Atom.setIdleTTL(0))

/**
 * Use {@link sessionBrowser} to redeem the token from the {@link HandoffCode} that {@link readHandoff}
 * reads from the form. Then refresh the receiving browser's Inventory identity through
 * {@link accountChangeCompleted}.
 *
 * @category constants
 */
export const redeemHandoff = Atom.fn((token: Redacted.Redacted<string>, get) =>
  sessionBrowser.redeemHandoff({ token }).pipe(
    Effect.tap(() => Effect.sync(() => get.set(accountChangeCompleted, undefined))),
    Effect.asVoid
  )
)
