/**
 * The sort menu's state, keyed by the mounted menu or filter.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { getIsEditableTarget, getIsTableShortcutTarget, shortcutKey } from "./MenuKeys.rules.ts"

const SORT_SHORTCUT_KEY = "s"

/** Whether one sort menu on screen is open, made for each menu (its `useId`). */
export const sortOpenOf = perKey((_instance: string) => Atom.make(false))

/** One sort menu's trigger button, set by the button's ref. */
export const sortTriggerOf = perKey((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+S opens and closes one sort menu, from anywhere in its table (or the page, when its table is the first):
 * the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes no
 * shortcut, as today's `disabled` prop.
 */
export const sortShortcutOf = perKey((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    function onKeyDown(event: KeyboardEvent) {
      const trigger = registry.get(sortTriggerOf(instance))
      if (trigger?.disabled === true) return
      const open = registry.get(sortOpenOf(instance))
      if (!open && !getIsTableShortcutTarget(trigger, event.target)) {
        return
      }
      if (getIsEditableTarget(event.target)) return

      if (shortcutKey(event.key) === SORT_SHORTCUT_KEY && (event.ctrlKey || event.metaKey) && event.shiftKey) {
        event.preventDefault()
        registry.set(sortOpenOf(instance), !open)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/** Which of one sort row's two lists is open, made for each row (its `useId`). */
export const sortSelectorsOf = perKey((_instance: string) =>
  Atom.make<{ readonly field: boolean; readonly direction: boolean }>({ field: false, direction: false })
)
