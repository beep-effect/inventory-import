/**
 * What the View list last said about a column moving in it, for its live region, and what its search box holds: one
 * list is open at a time.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

/**
 * The View list's last sentence about a move or a reset; empty until a column moves or the columns are reset.
 *
 * @category constants
 */
export const viewListSaid = Atom.make("")

/**
 * The View list's search text: emptied as the list opens or closes, and when "Reset columns" is chosen, so the list
 * it leaves shows every column rather than "No columns found." under a search that named only the reset.
 *
 * @category constants
 */
export const viewListSearch = Atom.make("")
