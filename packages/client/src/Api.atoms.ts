/**
 * The two atoms of the API's seam that need no runtime: the registry an atom is read in, and a read's answer alone. The
 * one thing a reader must not break: `answerOf` keeps the same answer object for as long as the server answers the
 * same, so what is built from it is never built again for an answer that did not change.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

/** The registry an atom is read in: a component reads it with `useAtomValue(registryOf)` to press a write (`press`). */
export const registryOf: Atom.Atom<AtomRegistry.AtomRegistry> = Atom.readable((get) => get.registry)

/**
 * Only a read's answer: None until there is one, and the same object for as long as the server answers the same.
 * What is built from a read's data (a table's columns, a review of every row) is built from this, never from the read
 * itself: the read's `AsyncResult` is a new object every time it is asked again (waiting, then answered), and
 * everything built on it would be built again, twice per refresh, for an answer that did not change.
 *
 * Made once, beside the read, not inside another atom's read (each call makes a new atom).
 *
 * @example const facetValues = answerOf(itemFacets) // then: Atom.readable((get) => buildColumns(get(facetValues)))
 */
export const answerOf = <A, E>(read: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Atom.Atom<O.Option<A>> =>
  Atom.withEquality(
    Atom.readable((get) => AsyncResult.value(get(read))),
    O.makeEquivalence((a, b) => a === b)
  )
