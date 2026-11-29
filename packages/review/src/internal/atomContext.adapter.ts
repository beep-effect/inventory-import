/**
 * Reads an atom's previous value. The initializer runs only when the atom has no previous value.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

/** AtomContext has no previous value on its first read; subsequent reads retain that exact value. */
export const AtomContext = {
  previous: <T>(get: Atom.AtomContext, initial: () => T): T => O.getOrElse(get.self<T>(), initial)
}
