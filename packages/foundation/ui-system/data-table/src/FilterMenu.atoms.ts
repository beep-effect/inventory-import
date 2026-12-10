/**
 * The filter menu's scope: its rows over the table's query, made once per drawn menu. The rows still being written
 * are the menu's own; every complete row is a condition of the query, read from it and written to it.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { TableQuery } from "@beep/table-schema/TableQuery"

import { menuJoin, menuRows, queryOfRows } from "./FilterMenu.rules.ts"
import { FilterMenuState } from "./values/FilterMenuState.value.ts"

/**
 * One drawn filter menu's link to the table's query.
 *
 * @category constants
 */
export const FilterMenuScope = ScopedAtom.make((query: Atom.Writable<TableQuery>) => {
  // The rows as the menu last wrote them, with the join it keeps while fewer than two conditions show one.
  const held = Atom.keepAlive(Atom.make(FilterMenuState.make({ rows: [], join: "And", made: 0 })))
  return Atom.writable(
    (get): FilterMenuState => {
      const now = get(query)
      const kept = get(held)
      return FilterMenuState.make({
        rows: menuRows(kept.rows, now),
        join: menuJoin(now, kept.join),
        made: kept.made
      })
    },
    (ctx, next: FilterMenuState) => {
      ctx.set(held, next)
      ctx.set(query, queryOfRows(ctx.get(query), next.rows, next.join))
    }
  )
})
