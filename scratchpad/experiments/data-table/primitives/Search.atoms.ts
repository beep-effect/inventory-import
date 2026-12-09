/**
 * The search box's scope: the query's search in the shape the design system's box reads, made once per drawn box.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { TableQuery } from "@beep/table-schema/TableQuery"

import { searchedOf } from "./Search.runtime.ts"

/** One drawn search box's link to the table's query. */
export const SearchScope = ScopedAtom.make((query: Atom.Writable<TableQuery>) =>
  Atom.readable((get) => searchedOf(query, get.registry))
)
