/**
 * The atoms of the table's search box: the query's search as the box takes it, its text and its change, and one scope
 * for each drawn box.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"
import type { TableQuery } from "@beep/table-schema/TableQuery"

import { searchBox } from "./DataTableSearch.runtime.ts"
import { setSearch } from "./QueryEdit.rules.ts"

/**
 * The query's search as the box takes it: its text, and its change, which writes the text into the query (cut at 200
 * characters). One query gives the same text atom on every call, so a screen may ask for it while it draws.
 *
 * @category constructors
 */
export const searchTextOf: (query: Atom.Writable<TableQuery>) => Atom.Writable<string> = perKey(
  (query: Atom.Writable<TableQuery>): Atom.Writable<string> =>
    Atom.writable(
      (get) => get(query).search,
      (ctx, text: string) => ctx.set(query, setSearch(ctx.get(query), text))
    )
)

/**
 * One drawn box's own, made when the box is first drawn from the id of its field and the search's text: what was
 * typed, the pause before it is asked for (`Atom.debounce`), and the keys that put the caret in it.
 *
 * @category constants
 */
export const SearchBoxScope = ScopedAtom.make(
  (input: { readonly fieldId: string; readonly text: Atom.Writable<string> }) =>
    Atom.readable((get) => searchBox(input, get.registry))
)
