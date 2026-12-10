/**
 * The group menu's atoms: whether one menu on screen is open, and whether one grouping row's field list is.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/**
 * Whether one group menu on screen is open, made for each menu (its `useId`).
 *
 * @category constructors
 */
export const groupMenuOpenOf = perKey((_instance: string) => Atom.make(false))

/**
 * One grouping row's field list, open or not, made for each row (its menu's `useId` and its column).
 *
 * @category constructors
 */
export const groupFieldListOf = perKey((_instance: string) => Atom.make(false))
