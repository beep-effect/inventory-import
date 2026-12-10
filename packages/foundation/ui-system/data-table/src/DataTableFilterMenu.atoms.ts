/**
 * The filter menu's atoms, one of each for every menu or row on screen (its `useId`): whether the menu is open, its
 * trigger, its Ctrl+Shift+F shortcut, and which of a row's lists is open.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { takesMenuShortcut } from "./MenuKeys.rules.ts"

const filterShortcutKey = "f"

/**
 * Whether one filter menu on screen is open, made for each menu (its `useId`).
 *
 * @category constructors
 */
export const filterMenuOpenOf = perKey((_instance: string) => Atom.make(false))

/**
 * One filter menu's trigger button, set by the button's ref.
 *
 * @category constructors
 */
export const filterMenuTriggerOf = perKey((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+F opens and closes one filter menu, from anywhere in its table (or the page, when its table is the
 * first): the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes
 * no shortcut, as today's `disabled` prop.
 *
 * @category constructors
 */
export const filterMenuShortcutOf = perKey((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    function onKeyDown(event: KeyboardEvent) {
      const open = registry.get(filterMenuOpenOf(instance))
      const trigger = registry.get(filterMenuTriggerOf(instance))
      if (takesMenuShortcut({ event, trigger, open, letter: filterShortcutKey })) {
        event.preventDefault()
        registry.set(filterMenuOpenOf(instance), !open)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/**
 * Which of one filter row's lists is open (the field, the comparison or the value), made for each row (its `useId`);
 * none while none is.
 *
 * @category constructors
 */
export const filterRowListOf = perKey((_instance: string) => Atom.make<O.Option<string>>(O.none()))
