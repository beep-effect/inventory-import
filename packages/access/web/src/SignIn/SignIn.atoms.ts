/**
 * {@link preloadAuth} fetches Better Auth's client as the person reaches for the sign-in page.
 * {@link readerSignInForms} supplies the forms in the reader's language. {@link accountPressed} tracks the selected
 * test account and {@link formPressed} submits the form. {@link organizationName} holds the name sent to
 * {@link createOrganization} for the first organization.
 * {@link previousLogin} reads the last sign-in method from this browser's cookie when available.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { NewOrganization, readLastLoginMethod } from "@beep/better-auth/ClientSchema"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { Pressable } from "@inventory/form/Form.rules"

import { reportFormPress } from "../Access/AccessForms.runtime.ts"
import { auth } from "../Access/Auth.browser.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import { organizationSlug } from "./OrganizationSlug.browser.ts"
import type { SignInRefused } from "./SignIn.form.ts"
import { signInFormsFor } from "./SignIn.form.ts"
import { OrganizationNameField, organizationMissing, refusedOf } from "./SignIn.form.ts"
import { OrganizationNameRefused } from "./values/OrganizationNameRefused.value.ts"

/**
 * Fetches Better Auth's client as soon as the person reaches for the page, so the press itself does not wait. A
 * client that does not come is logged at Debug; the press that needs it says so, with Reload.
 *
 * **Details**
 *
 * {@link auth} preloads the client. A press that still cannot load it reports {@link ChunkNotLoaded}.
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
 * The first organization's name, kept as typed after a refusal from {@link createOrganization}.
 *
 * @category constants
 */
export const organizationName = Atom.make("")

/**
 * Creates the first organization under the name typed, read as sign-up reads it: trimmed, and refused with "Give the
 * organization a name." when nothing is left, before anything is sent. Better Auth's refusal is said in the app's
 * sentence for its code, as sign-up's is.
 *
 * **Details**
 *
 * {@link OrganizationNameField} checks the name before the request. A blank name produces
 * {@link OrganizationNameRefused} with the message {@link organizationMissing}.
 * {@link organizationSlug} builds the slug from the trimmed name.
 * {@link refusedOf} turns Better Auth's refusal into {@link SignInRefused}.
 */
const createFirstOrganization = Effect.fn("SignIn.createOrganization")(function* (sent: {
  readonly name: string
  readonly onCreated: () => void
}): Effect.fn.Return<void, SignInRefused | OrganizationNameRefused | ChunkNotLoaded> {
  const name = yield* OrganizationNameField.decodeEffect(sent.name).pipe(
    Effect.mapError(() => OrganizationNameRefused.make({ message: organizationMissing }))
  )
  const slug = yield* organizationSlug(name)
  yield* auth
    .createOrganization(NewOrganization.make({ name, slug }))
    .pipe(Effect.catchTag("BetterAuthRefused", flow(refusedOf("CreateOrganization"), Effect.fail)))
  yield* Effect.sync(sent.onCreated)
})

/**
 * Creates the organization, then asks the shell to follow the new session.
 * A blank name fails with {@link OrganizationNameRefused} before anything is sent. A client that fails to load
 * reports {@link ChunkNotLoaded}, and a refusal from Better Auth arrives as {@link SignInRefused}.
 *
 * @category programs
 */
export const createOrganization = Atom.fn((sent: Parameters<typeof createFirstOrganization>[0]) =>
  withPageContext(createFirstOrganization(sent))
)

/**
 * Sign-in forms built by {@link signInFormsFor} with validation messages from {@link readerWording}.
 *
 * @category constants
 */
export const readerSignInForms = Atom.map(readerWording, signInFormsFor)
