/**
 * The filter menu's state, keyed by the mounted menu or filter.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { getIsEditableTarget, getIsTableShortcutTarget, shortcutKey } from "./MenuKeys.rules.ts"

const FILTER_SHORTCUT_KEY = "f"

export const FilterSelector = LiteralKit(["Field", "Operator", "Value"])
export type FilterSelector = typeof FilterSelector.Type

/** Whether one filter menu on screen is open, made for each menu (its `useId`). */
export const filterOpenOf = perKey((_instance: string) => Atom.make(false))

/** One filter menu's trigger button, set by the button's ref. */
export const filterTriggerOf = perKey((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+F opens and closes one filter menu, from anywhere in its table (or the page, when its table is the
 * first): the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes
 * no shortcut, as today's `disabled` prop.
 */
export const filterShortcutOf = perKey((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    function onKeyDown(event: KeyboardEvent) {
      const trigger = registry.get(filterTriggerOf(instance))
      if (trigger?.disabled === true) return
      const open = registry.get(filterOpenOf(instance))
      if (!open && !getIsTableShortcutTarget(trigger, event.target)) {
        return
      }
      if (getIsEditableTarget(event.target)) return
      if (shortcutKey(event.key) !== FILTER_SHORTCUT_KEY || !(event.ctrlKey || event.metaKey) || !event.shiftKey) {
        return
      }

      event.preventDefault()
      registry.set(filterOpenOf(instance), !open)
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/** Which of one filter row's lists is open, made for each row (its `useId`). */
export const activeSelectorOf = perKey((_instance: string) => Atom.make<FilterSelector | null>(null))
