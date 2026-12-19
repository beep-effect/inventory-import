/**
 * What closing the Add person dialog lets go of. The dialog does not hold its form (its fields draw it, so a
 * reopened dialog starts blank), and each form has its own submit atom, so the form drawn names itself through
 * {@link drawnFormOf} and {@link letGoOfAdd} resets that form's submit only.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { readerWording } from "@inventory/client/Reader.atoms"
import type { OpenedForm } from "@inventory/form/Form.rules"

import { addPersonFormFor } from "./AddPerson.form.ts"

/**
 * The add-person form built by {@link addPersonFormFor} with validation messages from {@link readerWording}.
 *
 * @category constants
 */
export const readerAddPersonForm = Atom.map(readerWording, addPersonFormFor)

/** The id of the Add person form the dialog draws now. None once the person closed it. */
const drawnAddPerson = Atom.make<O.Option<OpenedForm["formId"]>>(O.none()).pipe(Atom.keepAlive)

/**
 * Mounted by the dialog's form as it is drawn, by the form id from {@link OpenedForm}: names it as the one drawn.
 * A form drawn later takes its place, and {@link letGoOfAdd} clears the selection; a form the dialog closed on its
 * own (an add that went through) stays named until then, and resetting its submit lets go of nothing.
 *
 * @category constructors
 */
export const drawnFormOf = perKey((formId: OpenedForm["formId"]) =>
  Atom.make((get) => {
    get.set(drawnAddPerson, O.some(formId))
  })
)

/**
 * Closing the dialog lets go of an add on its way, at once: the form identified by {@link drawnFormOf} has its own
 * submit reset on {@link readerAddPersonForm}, so its answer neither toasts nor closes anything after the person
 * closed it.
 *
 * @category programs
 */
export const letGoOfAdd = Atom.fn((_: void, get) =>
  Effect.sync(() => {
    O.map(get(drawnAddPerson), (formId) => get.set(get(readerAddPersonForm).submitOf({ formId }), Atom.Reset))
    get.set(drawnAddPerson, O.none())
  })
)
