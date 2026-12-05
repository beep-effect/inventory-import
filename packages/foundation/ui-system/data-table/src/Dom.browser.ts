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
  (selector: string): (element: Element) => boolean
  (element: Element, selector: string): boolean
} = dual(2, (element: Element, selector: string): boolean => O.isSome(O.fromNullOr(element.closest(selector))))

/**
 * An element's attribute, where it has one.
 *
 * @category getters
 */
export const attributeOf: {
  (name: string): (element: Element) => O.Option<string>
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
