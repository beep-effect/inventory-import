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
 * A key press as `takesMenuShortcut` reads it: the press, the menu's trigger, whether the menu is open, and the letter
 * of the menu's shortcut.
 *
 * @category models
 */
export interface MenuShortcutPress {
  readonly event: KeyboardEvent
  readonly trigger: HTMLButtonElement | null
  readonly open: boolean
  readonly letter: string
}

// A trigger that is disabled takes no shortcut, as today's `disabled` prop.
const isDisabled = (trigger: HTMLButtonElement | null): boolean => trigger?.disabled === true

// A press reaches a menu while the menu is open or the press is in its table, and never from a box being typed in.
const reachesMenu = (press: MenuShortcutPress): boolean =>
  (press.open || getIsTableShortcutTarget(press.trigger, press.event.target)) &&
  !getIsEditableTarget(press.event.target)

// The shortcut's letter with Shift and Ctrl (or Cmd).
const isShortcutChord = (press: MenuShortcutPress): boolean =>
  isKeyAmong(press.event.key, [press.letter]) && (press.event.ctrlKey || press.event.metaKey) && press.event.shiftKey

/**
 * Whether a key press opens or closes a menu: its trigger enabled, the menu open or the press in its table, never in a
 * box being typed in, and the press its letter with Shift and Ctrl (or Cmd).
 *
 * @category predicates
 */
export const takesMenuShortcut = (press: MenuShortcutPress): boolean =>
  !isDisabled(press.trigger) && reachesMenu(press) && isShortcutChord(press)

/**
 * Whether a key removes a row of a menu (Backspace or Delete), as today's.
 *
 * @category predicates
 */
export const getIsRemoveKey = (event: { readonly key: string }): boolean => isKeyAmong(event.key, REMOVE_SHORTCUTS)
