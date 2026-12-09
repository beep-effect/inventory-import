/**
 * The group menu's state, keyed by the mounted menu or filter.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/** Whether one group menu on screen is open, made for each menu (its `useId`). */
export const groupOpenOf = perKey((_instance: string) => Atom.make(false))

/** One grouping row's field list, open or not, made for each row (its menu's `useId` and its column). */
export const groupFieldOpenOf = perKey((_instance: string) => Atom.make(false))
