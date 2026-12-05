/**
 * What the View list last said about a column moving in it, for its live region: one list is open at a time.
 *
 * @packageDocumentation
 */
import * as Atom from "effect/reactivity/Atom"

/**
 * The View list's last sentence about a move; empty until a column moves.
 *
 * @category atoms
 */
export const viewListSaid = Atom.make("")
