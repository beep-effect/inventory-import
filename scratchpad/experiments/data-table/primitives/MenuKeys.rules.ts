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

const REMOVE_SHORTCUTS = ["backspace", "delete"]

/** Read the invariant spelling of a shortcut, independent of Shift or keyboard layout case. */
const lowerCaseText = S.decodeOption(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase())))

export const shortcutKey = (key: string): string => {
  const decoded = lowerCaseText(key)
  return O.isSome(decoded) ? decoded.value : key
}

/**
 * Whether a key press lands in a box being typed in, where a menu's shortcut must not act.
 *
 * @category predicates
 */
export function getIsEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false

  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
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

/**
 * Whether a key removes a row of a menu (Backspace or Delete), as today's.
 *
 * @category predicates
 */
export const getIsRemoveKey = (event: { readonly key: string }): boolean =>
  A.contains(REMOVE_SHORTCUTS, shortcutKey(event.key))
