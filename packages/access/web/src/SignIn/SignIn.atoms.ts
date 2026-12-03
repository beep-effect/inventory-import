/**
 * The sign-in page's state and actions: Better Auth's client fetched as the person reaches for the page, which form is
 * shown, which press is working, and the first organization's name and its creation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { betterAuthClient } from "@beep/better-auth/Client"
import { BetterAuthRefused, NewOrganization } from "@beep/better-auth/ClientSchema"

import type { Pressable } from "@inventory/form/Form.rules"

import { reportFormPress } from "../Access/AccessForms.runtime.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import { organizationSlug } from "./OrganizationSlug.browser.ts"
import { OrganizationNameField, organizationMissing } from "./SignIn.form.ts"
import { OrganizationNameRefused } from "./values/OrganizationNameRefused.value.ts"
import type { ShownForm } from "./values/ShownForm.value.ts"

/** Fetches Better Auth's client as soon as the person reaches for the page, so the press itself does not wait. */
export const preloadAuth = Atom.fn((_: void) =>
  withPageContext(
    betterAuthClient.preload.pipe(Effect.catchDefect(() => Effect.logDebug("Better Auth preload failed")))
  )
)

/** Which of the page's two forms is shown. */
export const shownForm = Atom.make<ShownForm>("sign-in")

/**
 * The test account whose one-click sign-in was pressed last, so its button, and no other, shows that it is working;
 * none once the form's own button is pressed.
 */
export const accountPressed = Atom.make<O.Option<string>>(O.none())

const pressSignIn = reportFormPress("The sign-in form stopped before it was sent")

/**
 * TanStack checks the boxes before handing what was typed to the form's own submit. The atom is handed the form, not a
 * function: a setter given a function calls it as an updater and passes its result on, so the press would arrive as
 * TanStack's promise and fail every time.
 */
export const formPressed = Atom.fn((form: Pressable) => withPageContext(pressSignIn(() => form.handleSubmit())))

/** The name typed on the page that creates a first organization, kept as typed after a refusal. */
export const organizationName = Atom.make("")

const readName = S.decodeEffect(OrganizationNameField)

/**
 * Creates the first organization under the name typed, read as sign-up reads it: trimmed, and refused with "Give the
 * organization a name." when nothing is left, before anything is sent.
 */
const createFirstOrganization = Effect.fn("SignIn.createOrganization")(function* (sent: {
  readonly name: string
  readonly onCreated: () => void
}): Effect.fn.Return<void, BetterAuthRefused | OrganizationNameRefused> {
  const name = yield* readName(sent.name).pipe(
    Effect.mapError(() => OrganizationNameRefused.make({ message: organizationMissing }))
  )
  const slug = yield* organizationSlug(name)
  yield* betterAuthClient.createOrganization(NewOrganization.make({ name, slug }))
  yield* Effect.sync(sent.onCreated)
})

/** Creates the organization, then asks the shell to follow the new session. */
export const createOrganization = Atom.fn((sent: Parameters<typeof createFirstOrganization>[0]) =>
  withPageContext(createFirstOrganization(sent))
)
