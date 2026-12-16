/**
 * A mounted form's atoms: its state, mirrored from TanStack's store so another atom can read it, and the one ref every
 * bound box of the form is given. Each is keyed by the form itself with `perKey`: TanStack's form is marked to be
 * compared by reference (`Eq.byReferenceUnsafe`), so two forms that hold the same values are still two keys.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { StateHolder } from "./Form.rules.ts"
import { drawnIn } from "./FormFocus.browser.ts"

const states = perKey((form: StateHolder<unknown>) =>
  Atom.readable<unknown>((get) => {
    const subscription = form.store.subscribe(() => get.setSelf(form.store.state))
    get.addFinalizer(() => subscription.unsubscribe())
    return form.store.state
  })
)

/**
 * A mounted form's state as an atom, so another atom reads what TanStack's store holds. One atom for each form.
 *
 * **Example** (Reading a form's submission state)
 *
 * ```ts
 * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
 * import { formStateOf } from "@inventory/form/Form.atoms"
 *
 * const form = { store: { state: { isSubmitting: true }, subscribe: () => ({ unsubscribe() {} }) } }
 * const registry = AtomRegistry.make()
 * registry.get(formStateOf(form)).isSubmitting // => true
 * registry.dispose()
 * ```
 *
 * @category getters
 */
export function formStateOf<State>(form: StateHolder<State>): Atom.Atom<State>
// The atoms are keyed by the form, so the atom answered for a form holds that form's state and no other: the signature
// above says so, which the keyed function's own type, one for every form, cannot.
export function formStateOf(form: StateHolder<unknown>): Atom.Atom<unknown> {
  return states(Eq.byReferenceUnsafe(form))
}

/**
 * A bound box's ref: the `<form>` element the box is drawn in (`HTMLInputElement.form`, and a select's, a text
 * area's and the switch's button's), whose first box marked `aria-invalid` is the one to focus, in document order.
 */
const boxRef =
  (form: object) =>
  (box: { readonly form: HTMLFormElement | null } | null): void => {
    if (P.isNotNull(box) && P.isNotNull(box.form)) {
      const drawnForm = box.form
      drawnIn(form, () => O.fromNullishOr(drawnForm.querySelector<HTMLElement>('[aria-invalid="true"]')))
    }
  }

/**
 * The ref every bound box of a form is given, held by an atom: one function for the form, so React does not call it
 * on every draw. Keyed by the form itself, as `formStateOf` is.
 *
 * @category getters
 */
export const boxRefOf = perKey((form: object) => Atom.make(() => ({ ref: boxRef(form) })))
