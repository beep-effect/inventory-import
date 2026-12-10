/**
 * State used by catalog cell renderers.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Atom from "effect/reactivity/Atom"

/** The current time when the catalog cells render. */
export const renderTime = Atom.make(DateTime.now)
