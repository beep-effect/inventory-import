/**
 * {@link preloadAuth} fetches Better Auth's client as the person reaches for the sign-in page.
 * {@link readerSignInForms} supplies the forms in the reader's language. {@link accountPressed} tracks the selected
 * test account and {@link formPressed} submits the form.
 * {@link previousLogin} reads the last sign-in method from this browser's cookie when available.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { readLastLoginMethod } from "@beep/better-auth/ClientSchema"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { Pressable } from "@inventory/form/Form.rules"

import { reportFormPress } from "../Access/AccessForms.runtime.ts"
import { auth } from "../Access/Auth.browser.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import { signInFormsFor } from "./SignIn.form.ts"

/**
 * Fetches Better Auth's client as soon as the person reaches for the page, so the press itself does not wait. A
 * client that does not come is logged at Debug; the press that needs it says so, with Reload.
 *
 * **Details**
 *
 * {@link auth} preloads the client. A press that still cannot load it reports `ChunkNotLoaded`.
 *
 * @category programs
 */
export const preloadAuth = Atom.fn(() => withPageContext(auth.preload))

/**
 * The method {@link readLastLoginMethod} reads from this browser's cookie when the signed-out page mounts.
 *
 * @category constants
 */
export const previousLogin = Atom.make(() =>
  O.flatMap(O.fromNullishOr(globalThis.document?.cookie), readLastLoginMethod)
)

/**
 * The {@link AccountEmail} of the test account whose one-click sign-in button was pressed last. Only that button
 * shows that it is working. Pressing the form's own button clears the selection.
 *
 * @category constants
 */
export const accountPressed = Atom.make<O.Option<AccountEmail>>(O.none())

const pressSignIn = reportFormPress("The sign-in form stopped before it was sent")

/**
 * TanStack checks the boxes before handing what was typed to the form's own submit. The atom is handed the
 * {@link Pressable} form, not a function: a setter given a function calls it as an updater and passes its result
 * on, so the press would arrive as TanStack's promise and fail every time.
 * {@link reportFormPress} logs a rejected submission promise. The submit atom handles its own refusals.
 *
 * @category programs
 */
export const formPressed = Atom.fn((form: Pressable) => withPageContext(pressSignIn(() => form.handleSubmit())))

/**
 * Sign-in forms built by {@link signInFormsFor} with validation messages from {@link readerWording}.
 *
 * @category constants
 */
export const readerSignInForms = Atom.map(readerWording, signInFormsFor)
