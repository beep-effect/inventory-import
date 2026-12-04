/**
 * The filter menu's scope: its rows over the table's query, made once per drawn menu. The rows still being written
 * are the menu's own; every complete row is a condition of the query, read from it and written to it.
 *
 * @packageDocumentation
 */
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { Join } from "../table/Condition.ts"
import type { FilterMenuRow } from "../table/FilterMenu.ts"
import { menuRows, queryOfRows } from "../table/FilterMenu.rules.ts"
import { conditionsOf, joinOf } from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "../table/TableQuery.ts"

/**
 * What the menu shows and writes: its rows, the join between them and how many rows it has made (the next row's key).
 *
 * @category models
 */
export interface FilterMenuState {
  readonly rows: ReadonlyArray<FilterMenuRow>
  readonly join: Join
  readonly made: number
}

/** One drawn filter menu's link to the table's query. */
export const FilterMenuScope = ScopedAtom.make((query: Atom.Writable<TableQuery>) => {
  // The rows as the menu last wrote them, with the join it keeps while fewer than two conditions show one.
  const held = Atom.keepAlive(Atom.make<FilterMenuState>({ rows: [], join: "And", made: 0 }))
  return Atom.writable(
    (get): FilterMenuState => {
      const now = get(query)
      const kept = get(held)
      return {
        rows: menuRows(kept.rows, now),
        join: conditionsOf(now).length > 1 ? joinOf(now) : kept.join,
        made: kept.made
      }
    },
    (ctx, next: FilterMenuState) => {
      ctx.set(held, next)
      ctx.set(query, queryOfRows(ctx.get(query), next.rows, next.join))
    }
  )
})
