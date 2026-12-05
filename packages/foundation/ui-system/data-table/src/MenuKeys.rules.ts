/**
 * Which key presses the menus take, copied from today's `data-table-utils.ts`: a shortcut belongs to the table the
 * focus is in (or to the first table on the page), and never to a box being typed in.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { isKeyAmong, isTagAmong } from "./Text.rules.ts"

const DATA_TABLE_SELECTOR = '[data-slot="data-table"]'

const CELL_EDITOR_SELECTOR = "[data-cell-editor]"

const REMOVE_SHORTCUTS = ["backspace", "delete"]

const EDITABLE_TAGS = ["INPUT", "TEXTAREA", "SELECT"]

/**
 * An element as `isEditableElement` reads it.
 *
 * @category models
 */
export interface EditableElement {
  readonly isContentEditable: boolean
  readonly tagName: string
  readonly closest: (selector: string) => unknown
}

/**
 * Whether an element takes typing, or is part of a cell's open editor: a box, a text area, a select, editable content,
 * or anything inside an element marked `data-cell-editor` (a list's items and a calendar's days are buttons, and a
 * menu's shortcut must not act from them either).
 *
 * @category predicates
 */
export const isEditableElement = (element: EditableElement): boolean =>
  element.isContentEditable ||
  isTagAmong(element.tagName, EDITABLE_TAGS) ||
  !P.isNullish(element.closest(CELL_EDITOR_SELECTOR))

/**
 * Whether a key press lands in a box being typed in, or in a cell's open editor, where a menu's shortcut and the
 * grid's keys must not act.
 *
 * @category predicates
 */
export function getIsEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false

  return isEditableElement(target)
}

/**
 * Whether a key press belongs to the table a menu's trigger is in: pressed inside it, or outside every table while it
 * is the first on the page.
 *
 * @category predicates
 */
export const getIsTableShortcutTarget: {
  /**
   * Data-last: the press's target first, for a pipe from the menu's trigger.
   *
   * **Example** (A trigger outside every table)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { getIsTableShortcutTarget } from "@inventory/data-table/MenuKeys.rules"
   *
   * pipe(null, getIsTableShortcutTarget(null)) // => true
   * ```
   */
  (target: EventTarget | null): (element: Element | null) => boolean
  /**
   * Data-first: the menu's trigger and the press's target.
   *
   * **Example** (No trigger takes every press)
   *
   * ```ts
   * import { getIsTableShortcutTarget } from "@inventory/data-table/MenuKeys.rules"
   *
   * getIsTableShortcutTarget(null, null) // => true
   * ```
   */
  (element: Element | null, target: EventTarget | null): boolean
} = dual(2, (element: Element | null, target: EventTarget | null): boolean => {
  const root = element?.closest(DATA_TABLE_SELECTOR)
  if (P.isNullish(root)) return true

  const targetRoot = target instanceof Element ? O.fromNullOr(target.closest(DATA_TABLE_SELECTOR)) : O.none()
  return O.match(targetRoot, {
    onNone: () => document.querySelector(DATA_TABLE_SELECTOR) === root,
    onSome: (inTable) => inTable === root
  })
})

/**
 * Whether a key removes a row of a menu (Backspace or Delete), as today's.
 *
 * @category predicates
 */
export const getIsRemoveKey = (event: { readonly key: string }): boolean => isKeyAmong(event.key, REMOVE_SHORTCUTS)
