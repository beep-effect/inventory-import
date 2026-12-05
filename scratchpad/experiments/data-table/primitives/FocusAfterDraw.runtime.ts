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
import * as P from "effect/Predicate"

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
    O.map(
      O.flatMap(O.fromNullishOr(scope), (within) =>
        A.findFirst(selectors, (selector) => O.fromNullishOr(within.querySelector<HTMLElement>(selector)))
      ),
      (found) => found.focus()
    )
  })
})

/**
 * Where a heading's or a total's menu gives focus back as it closes: to its button without scrolling, since the
 * button sits in a held row and is in view already (the browser's own return scrolls the region under it, by whole
 * screens at the totals row). Focus stays where it went when the person clicked elsewhere to close the menu.
 *
 * @category effects
 */
export const returnFocusInPlace = (event: Event): void => {
  event.preventDefault()
  const lost = P.isNull(document.activeElement) || document.activeElement === document.body
  O.map(
    O.flatMap(
      O.flatMap(
        O.liftPredicate(event.currentTarget, (content): content is Element => content instanceof Element),
        (content) => O.fromNullishOr(content.getAttribute("aria-labelledby"))
      ),
      (id) => O.fromNullishOr(document.getElementById(id))
    ),
    (trigger) => {
      if (lost) trigger.focus({ preventScroll: true })
    }
  )
}
