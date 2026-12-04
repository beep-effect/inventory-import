/**
 * data-table: what the screen holds. State is atoms, as in the app: a value the screen holds is `Atom.make`, one worked
 * out from others is `Atom.map`.
 */
import * as Atom from "effect/reactivity/Atom"

/** How many were counted. */
export const counted = Atom.make(0)

/** What the screen says about it. */
export const said = Atom.map(counted, (count) => (count === 1 ? "1 item counted" : `${count} items counted`))
