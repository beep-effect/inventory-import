/**
 * What the page's elements answer, read as Options where the browser answers `null`.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * Whether an element is inside one that matches `selector` (or matches it itself).
 *
 * @category predicates
 */
export const isWithin: {
  /**
   * Data-last: the selector first, for a check asked of each element an event reaches.
   *
   * **Example** (Ignore clicks inside a menu)
   *
   * ```ts
   * import { isWithin } from "./Dom.browser.ts"
   *
   * const insideMenu = isWithin("[role=menu]")
   * export const onPointerDown = (event: PointerEvent): boolean => event.target instanceof Element && !insideMenu(event.target)
   * ```
   */
  (selector: string): (element: Element) => boolean
  /**
   * Data-first: the element and the selector it may be inside.
   *
   * **Example** (Ask whether focus moved into a popup)
   *
   * ```ts
   * import { isWithin } from "./Dom.browser.ts"
   *
   * export const stillInPopup = (event: FocusEvent): boolean =>
   *   event.relatedTarget instanceof Element && isWithin(event.relatedTarget, "[data-slot=popover-content]")
   * ```
   */
  (element: Element, selector: string): boolean
} = dual(2, (element: Element, selector: string): boolean => O.isSome(O.fromNullOr(element.closest(selector))))

/**
 * An element's attribute, where it has one.
 *
 * @category getters
 */
export const attributeOf: {
  /**
   * Data-last: the attribute's name first, for a reader asked of each element.
   *
   * **Example** (Read each row's key)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { attributeOf } from "./Dom.browser.ts"
   *
   * export const rowKeys = (rows: ReadonlyArray<Element>) => A.getSomes(A.map(rows, attributeOf("data-row")))
   * ```
   */
  (name: string): (element: Element) => O.Option<string>
  /**
   * Data-first: the element and the attribute's name.
   *
   * **Example** (Read the column a cell belongs to)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { attributeOf } from "./Dom.browser.ts"
   *
   * export const columnOf = (cell: Element): string => O.getOrElse(attributeOf(cell, "data-column"), () => "")
   * ```
   */
  (element: Element, name: string): O.Option<string>
} = dual(2, (element: Element, name: string): O.Option<string> => O.fromNullOr(element.getAttribute(name)))

/**
 * Whether no element of the page holds focus: none at all, or the page's body.
 *
 * @category predicates
 */
export const focusIsLost = (): boolean =>
  O.match(O.fromNullOr(document.activeElement), {
    onNone: () => true,
    onSome: (active) => active === document.body
  })

/**
 * How tall an element is drawn, where the page has it: none drawn takes no room.
 *
 * @category getters
 */
export const drawnHeight = (element: O.Option<Element>): number =>
  O.match(element, { onNone: () => 0, onSome: (found) => found.getBoundingClientRect().height })
