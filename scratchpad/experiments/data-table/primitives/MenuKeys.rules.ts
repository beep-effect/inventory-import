/**
 * Which key presses the menus take, copied from today's `data-table-utils.ts`: a shortcut belongs to the table the
 * focus is in (or to the first table on the page), and never to a box being typed in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

const DATA_TABLE_SELECTOR = '[data-slot="data-table"]'

const CELL_EDITOR_SELECTOR = "[data-cell-editor]"

const REMOVE_SHORTCUTS = ["backspace", "delete"]

/** Read the invariant spelling of a shortcut, independent of Shift or keyboard layout case. */
const lowerCaseText = S.decodeOption(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase())))

/** A shortcut's key in its invariant spelling: compared where it is read. */
export const shortcutKey = (key: string): O.Option<string> => lowerCaseText(key)

// The tags that take typing, as an element's tag name reads in lower case.
const EDITABLE_TAGS = ["input", "textarea", "select"]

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
  O.exists(lowerCaseText(element.tagName), (tag) => A.contains(EDITABLE_TAGS, tag)) ||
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
  (target: EventTarget | null): (element: Element | null) => boolean
  (element: Element | null, target: EventTarget | null): boolean
} = dual(2, (element: Element | null, target: EventTarget | null): boolean => {
  const root = element?.closest(DATA_TABLE_SELECTOR)
  if (P.isNullish(root)) return true

  const targetRoot = target instanceof Element ? target.closest(DATA_TABLE_SELECTOR) : null
  if (P.isNotNull(targetRoot)) return targetRoot === root

  return document.querySelector(DATA_TABLE_SELECTOR) === root
})

// A trigger that is disabled takes no shortcut, as today's `disabled` prop.
const isDisabled = (trigger: HTMLButtonElement | null): boolean => trigger?.disabled === true

/**
 * Whether a key press reaches a menu: its trigger enabled, the menu open or the press in its table, and never in a box
 * being typed in.
 *
 * @category predicates
 */
export const reachesMenu: {
  (open: boolean, target: EventTarget | null): (trigger: HTMLButtonElement | null) => boolean
  (trigger: HTMLButtonElement | null, open: boolean, target: EventTarget | null): boolean
} = dual(
  3,
  (trigger: HTMLButtonElement | null, open: boolean, target: EventTarget | null): boolean =>
    !isDisabled(trigger) && (open || getIsTableShortcutTarget(trigger, target)) && !getIsEditableTarget(target)
)

/**
 * Whether a key press is a menu's shortcut: its letter with Shift and Ctrl (or Cmd).
 *
 * @category predicates
 */
export const isMenuShortcut: {
  (letter: string): (event: KeyboardEvent) => boolean
  (event: KeyboardEvent, letter: string): boolean
} = dual(
  2,
  (event: KeyboardEvent, letter: string): boolean =>
    O.exists(shortcutKey(event.key), (key) => key === letter) && (event.ctrlKey || event.metaKey) && event.shiftKey
)

/**
 * Whether a key removes a row of a menu (Backspace or Delete), as today's.
 *
 * @category predicates
 */
export const getIsRemoveKey = (event: { readonly key: string }): boolean =>
  O.exists(shortcutKey(event.key), (key) => A.contains(REMOVE_SHORTCUTS, key))
