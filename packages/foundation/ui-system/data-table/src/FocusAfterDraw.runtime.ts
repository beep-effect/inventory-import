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

import { focusIsLost } from "./Dom.browser.ts"

/**
 * After the next draw, focuses the first element the selectors find inside `scope`, in their order; nothing when none
 * is there.
 *
 * @category programs
 */
export const focusAfterDraw: {
  /**
   * Data-last: the selectors first, for one focus rule asked of each scope.
   *
   * **Example** (Focus a dialog's first field)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { focusAfterDraw } from "@inventory/data-table/FocusAfterDraw.runtime"
   *
   * export const focusFirstField = (scope: Element | null): void => pipe(scope, focusAfterDraw(["input", "button"]))
   * ```
   */
  (selectors: ReadonlyArray<string>): (scope: Element | null) => void
  /**
   * Data-first: the scope and the selectors.
   *
   * **Example** (Put the caret back in the search)
   *
   * ```ts
   * import { focusAfterDraw } from "@inventory/data-table/FocusAfterDraw.runtime"
   *
   * export const focusSearch = (scope: Element | null): void => focusAfterDraw(scope, ["input[type=search]"])
   * ```
   */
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

/**
 * Where a heading's or a total's menu gives focus back as it closes: to its button without scrolling, since the
 * button sits in a held row and is in view already (the browser's own return scrolls the region under it, by whole
 * screens at the totals row). Focus stays where it went when the person clicked elsewhere to close the menu.
 *
 * @category programs
 */
export const returnFocusInPlace = (event: Event): void => {
  event.preventDefault()
  const lost = focusIsLost()
  O.liftPredicate(event.currentTarget, (content): content is Element => content instanceof Element).pipe(
    O.flatMap((content) => O.fromNullishOr(content.getAttribute("aria-labelledby"))),
    O.flatMap((id) => O.fromNullishOr(document.getElementById(id))),
    O.map((trigger) => {
      if (lost) trigger.focus({ preventScroll: true })
    })
  )
}
