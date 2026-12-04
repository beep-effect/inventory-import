/**
 * Where focus goes when a form refuses a save: to the first box marked invalid where the form is drawn (Benjamin,
 * 2026-11-29, "where focus goes when a form refuses a save"). The rule this file protects: the marks are drawn before
 * the box is looked for, so focus never lands on a box a refusal has not reached yet.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as ReactDOM from "react-dom"

/** The first box marked invalid where a form is drawn, in the order its boxes are drawn; none when no box is. */
export type FirstMarked = () => O.Option<{ focus(): void }>

// Keyed by TanStack's form: an entry goes with its form (`docs/standards/engineering.md`, WeakMap).
const firstMarkedOf = new WeakMap<object, FirstMarked>()

/**
 * Says where a form is drawn: how to find its first marked box. A bound box says it as it is drawn (`boxRefOf`), from
 * the `<form>` element it is in, so the layer reaches the element whoever wrote that element's submit.
 *
 * @category programs
 */
export const drawnIn: {
  (firstMarked: FirstMarked): (form: object) => void
  (form: object, firstMarked: FirstMarked): void
} = dual(2, (form: object, firstMarked: FirstMarked): void => {
  firstMarkedOf.set(form, firstMarked)
})

/**
 * Moves focus to the form's first marked box once the marks are drawn (Benjamin, 2026-11-29, "where focus goes when a
 * form refuses a save"). A refusal is put on TanStack's store, which React draws a render later, so the render is
 * flushed first; a refusal said only of the form marks no box and moves nothing.
 *
 * @category programs
 */
export const focusFirstMarked = (form: object): void => {
  ReactDOM.flushSync(() => undefined)
  O.map(
    O.flatMap(O.fromUndefinedOr(firstMarkedOf.get(form)), (firstMarked) => firstMarked()),
    (box) => box.focus()
  )
}
