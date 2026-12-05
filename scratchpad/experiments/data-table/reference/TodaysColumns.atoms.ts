/**
 * State used by the reference table’s column renderers.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Atom from "effect/reactivity/Atom"

/** The current time when the reference table’s cells render. */
export const todaysRenderTime = Atom.make(DateTime.now)
