/**
 * The cell editors' own state, kept by cell while the page is open: which list value is highlighted in an open list,
 * and whether a day's calendar is open. A key names one cell of one row (`keyOf` of the editor), so two cells never
 * share an entry.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/**
 * Which list value is highlighted in an open list, by its cell: what the notice under it speaks of.
 *
 * @category atoms
 */
export const highlightedOf = perKey((_key: string) => Atom.make<O.Option<string>>(O.none()))

/**
 * Whether a day's calendar is open, by its cell.
 *
 * @category atoms
 */
export const calendarOpenOf = perKey((_key: string) => Atom.make(false))
