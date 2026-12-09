/**
 * Where focus goes after a control removes itself: a removed sort key's Remove, "Reset sorting" and the toolbar's Reset
 * each leave the page, and the browser then drops focus to the body. An addition after today's, which does the same:
 * focus moves, once the table has drawn the change, to the control the person reaches for next.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * After the next draw, focuses the first element the selectors find inside `scope`, in their order; nothing when none
 * is there.
 *
 * @category effects
 */
export const focusAfterDraw: {
  (selectors: ReadonlyArray<string>): (scope: Element | null) => void
  (scope: Element | null, selectors: ReadonlyArray<string>): void
} = dual(2, (scope: Element | null, selectors: ReadonlyArray<string>): void => {
  requestAnimationFrame(() => {
    O.fromNullishOr(scope).pipe(
      O.flatMap((within) =>
        A.findFirst(selectors, (selector) => O.fromNullishOr(within.querySelector<HTMLElement>(selector)))
      ),
      O.map((found) => found.focus())
    )
  })
})
