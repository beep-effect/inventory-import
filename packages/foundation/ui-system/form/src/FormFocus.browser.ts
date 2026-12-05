/**
 * Move focus to the first invalid field when a form's save is refused. Flush the render before searching for the
 * field so marks are in the DOM when the lookup runs.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as ReactDOM from "react-dom"

/**
 * The first box marked invalid where a form is drawn, in the order its boxes are drawn; none when no box is.
 *
 * @category models
 */
export type FirstMarked = () => O.Option<{ focus(): void }>

// The entry remains reachable only while its TanStack form does.
const firstMarkedOf = new WeakMap<object, FirstMarked>()

/**
 * Says where a form is drawn: how to find its first marked box. A bound box says it as it is drawn (`boxRefOf`), from
 * the `<form>` element it is in, so the layer reaches the element whoever wrote that element's submit.
 *
 * @category programs
 */
export const drawnIn: {
  /**
   * Data-last. Prepare a lookup before the form is mounted.
   *
   * **Example** (Attach the lookup and focus the marked field later)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { drawnIn, focusFirstMarked } from "@inventory/form/FormFocus.browser"
   *
   * const form = {}
   * let focused = false
   * const firstMarked = () => O.some({ focus: () => { focused = true } })
   *
   *
   * const attach = drawnIn(firstMarked)
   * attach(form)
   * focusFirstMarked(form)
   *
   * focused
   * // => true
   * ```
   */
  (firstMarked: FirstMarked): (form: object) => void
  /**
   * Data-first. Register the form and the lookup for its marked field together.
   *
   * **Example** (Keep the lookup attached to its own form)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { drawnIn, focusFirstMarked } from "@inventory/form/FormFocus.browser"
   *
   * const form = {}
   * let focused = false
   * const firstMarked = () => O.some({ focus: () => { focused = true } })
   *
   *
   * drawnIn(form, firstMarked)
   * focusFirstMarked({})
   *
   * focused
   * // => false
   * ```
   */
  (form: object, firstMarked: FirstMarked): void
} = dual(2, (form: object, firstMarked: FirstMarked): void => {
  firstMarkedOf.set(form, firstMarked)
})

/**
 * Move focus to the first marked field after flushing React's render. A form-level refusal leaves focus where it is.
 * decision: 2026-11-29-where-focus-goes-when-a-form-refuses-a-save
 *
 * @category programs
 */
export const focusFirstMarked = (form: object): void => {
  ReactDOM.flushSync(() => undefined)
  O.fromUndefinedOr(firstMarkedOf.get(form)).pipe(
    O.flatMap((firstMarked) => firstMarked()),
    O.map((box) => box.focus())
  )
}
