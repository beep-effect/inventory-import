/**
 * Atoms that combine the derived table’s query and view diagnostics, and each derived table's row held in place.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { Held } from "@inventory/data-table/HoldInPlace.rules"

import type { EveryTypeRow } from "./EveryType.data.tsx"
import type { ItemRow } from "./source/ItemsSource.service.ts"

/**
 * Refusals from the current query followed by refusals from the current view.
 *
 * @category atoms
 */
export const bindingRefused = (source: {
  readonly query: Atom.Atom<ReadonlyArray<string>>
  readonly view: Atom.Atom<ReadonlyArray<string>>
}): Atom.Atom<ReadonlyArray<string>> => Atom.make((get) => A.appendAll(get(source.query), get(source.view)))

/**
 * The items table's edited row held in its place while focus is in it: none until a save answers.
 *
 * @category atoms
 */
export const itemsHold = Atom.make(O.none<Held<ItemRow>>()).pipe(Atom.keepAlive)

/**
 * The "Every type" table's row held in its place: it does not edit, so none is ever held.
 *
 * @category atoms
 */
export const everyTypeHold = Atom.make(O.none<Held<EveryTypeRow>>()).pipe(Atom.keepAlive)
