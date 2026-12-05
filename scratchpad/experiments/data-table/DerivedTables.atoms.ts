/**
 * Atoms that combine the derived table’s query and view diagnostics.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Atom from "effect/reactivity/Atom"

/**
 * Refusals from the current query followed by refusals from the current view.
 *
 * @category atoms
 */
export const bindingRefused = (source: {
  readonly query: Atom.Atom<ReadonlyArray<string>>
  readonly view: Atom.Atom<ReadonlyArray<string>>
}): Atom.Atom<ReadonlyArray<string>> => Atom.make((get) => A.appendAll(get(source.query), get(source.view)))
