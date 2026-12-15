/**
 * Reads an atom's previous value. The initializer runs only when the atom has no previous value.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

/** The atom's previous value, or `initial`'s when it has none. */
const previous: {
  <T>(initial: () => T): (get: Atom.AtomContext) => T
  <T>(get: Atom.AtomContext, initial: () => T): T
} = dual(2, <T>(get: Atom.AtomContext, initial: () => T): T => O.getOrElse(get.self<T>(), initial))

/**
 * AtomContext has no previous value on its first read; subsequent reads retain that exact value.
 *
 * @category constants
 */
export const AtomContext = { previous }
