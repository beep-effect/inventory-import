/**
 * The sort menu's atoms, one of each for every menu or row on screen (its `useId`): whether the menu is open, its
 * trigger, its Ctrl+Shift+S shortcut, and which of a row's two lists is open.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { getIsEditableTarget, getIsTableShortcutTarget } from "./MenuKeys.rules.ts"
import { isKeyAmong } from "./Text.rules.ts"

const sortShortcutKey = "s"

/**
 * Whether one sort menu on screen is open, made for each menu (its `useId`).
 *
 * @category constructors
 */
export const sortMenuOpenOf = perKey((_instance: string) => Atom.make(false))

/**
 * One sort menu's trigger button, set by the button's ref.
 *
 * @category constructors
 */
export const sortMenuTriggerOf = perKey((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+S opens and closes one sort menu, from anywhere in its table (or the page, when its table is the first):
 * the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes no
 * shortcut, as today's `disabled` prop.
 *
 * @category constructors
 */
export const sortMenuShortcutOf = perKey((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    function onKeyDown(event: KeyboardEvent) {
      const trigger = registry.get(sortMenuTriggerOf(instance))
      if (trigger?.disabled === true) return
      const open = registry.get(sortMenuOpenOf(instance))
      if (!open && !getIsTableShortcutTarget(trigger, event.target)) {
        return
      }
      if (getIsEditableTarget(event.target)) return

      if (isKeyAmong(event.key, [sortShortcutKey]) && (event.ctrlKey || event.metaKey) && event.shiftKey) {
        event.preventDefault()
        registry.set(sortMenuOpenOf(instance), !open)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/**
 * Which of one sort row's two lists is open, made for each row (its `useId`).
 *
 * @category constructors
 */
export const sortItemListsOf = perKey((_instance: string) =>
  Atom.make<{ readonly field: boolean; readonly direction: boolean }>({ field: false, direction: false })
)
