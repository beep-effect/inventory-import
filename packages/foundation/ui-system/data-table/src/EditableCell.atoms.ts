/**
 * The cell editors' atoms, one of each for every cell (its row and column): which list value is highlighted, and
 * whether a day's calendar is open.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/**
 * Which list value is highlighted in an open list, by its cell: what the notice under it speaks of.
 *
 * @category constructors
 */
export const highlightedOf = perKey((_key: string) => Atom.make<O.Option<string>>(O.none()))

/**
 * Whether a day's calendar is open, by its cell.
 *
 * @category constructors
 */
export const calendarOpenOf = perKey((_key: string) => Atom.make(false))
