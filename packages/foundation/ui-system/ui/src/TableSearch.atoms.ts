/**
 * The atoms of a table search box: one scope per drawn box, holding what was typed, the pause before it is asked for
 * and the keys that put the caret in it.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { Searched } from "./TableSearch.runtime.ts"
import { makeBox } from "./TableSearch.runtime.ts"

/**
 * One box's own, made when the box is first drawn from the id of its field and the table it searches: what was typed,
 * the pause before it is asked for (`Atom.debounce`), and the keys that put the caret in it.
 *
 * @category constants
 */
export const BoxScope = ScopedAtom.make((input: { readonly fieldId: string; readonly table: Searched }) =>
  Atom.readable((get) => makeBox(input, get.registry))
)
