/**
 * What a heading's menu offers, pure: the sort items only on a column that can be sorted, Remove sort only on one that
 * sorts the rows, and Filter… on every column.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { $I } from "../internal/identity.ts"
import type { Condition } from "../table/Condition.ts"
import { conditionsOf, fromFilter } from "../table/QueryEdit.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import type { TableQuery } from "../table/TableQuery.ts"

/**
 * One item of a heading's menu.
 *
 * @category models
 */
export const HeadingItem = LiteralKit(["SortAscending", "SortDescending", "RemoveSort", "Filter"]).pipe(
  $I.annotate("HeadingItem", { description: "One item of a table heading's menu." })
)

/**
 * Runtime type of {@link HeadingItem}.
 *
 * @category models
 */
export type HeadingItem = typeof HeadingItem.Type

/**
 * The items of a heading's menu, in order. Move, hide and pin are not offered (the reading set of slice 2).
 *
 * @category rules
 */
export const headingItems: {
  (
    sorted: O.Option<{ readonly index: number; readonly direction: SortDirection }>
  ): (column: Pick<ResolvedColumn<never>, "sortable">) => ReadonlyArray<HeadingItem>
  (
    column: Pick<ResolvedColumn<never>, "sortable">,
    sorted: O.Option<{ readonly index: number; readonly direction: SortDirection }>
  ): ReadonlyArray<HeadingItem>
} = dual(
  2,
  (
    column: Pick<ResolvedColumn<never>, "sortable">,
    sorted: O.Option<{ readonly index: number; readonly direction: SortDirection }>
  ): ReadonlyArray<HeadingItem> =>
    A.appendAll(
      column.sortable
        ? A.appendAll<HeadingItem, HeadingItem>(
            ["SortAscending", "SortDescending"],
            O.isSome(sorted) ? ["RemoveSort"] : []
          )
        : [],
      ["Filter"]
    )
)

/**
 * The first chip a column's filter popup can edit, with its place: a heading's "Filter…" on a column already filtered
 * opens it, so a second condition on the same column is never added by mistake. None when the column has no such chip.
 *
 * @category rules
 */
export const chipOfColumn: {
  (
    column: Pick<ResolvedColumn<never>, "property">
  ): (query: TableQuery) => O.Option<{ readonly index: number; readonly condition: Condition }>
  (
    query: TableQuery,
    column: Pick<ResolvedColumn<never>, "property">
  ): O.Option<{ readonly index: number; readonly condition: Condition }>
} = dual(
  2,
  (
    query: TableQuery,
    column: Pick<ResolvedColumn<never>, "property">
  ): O.Option<{ readonly index: number; readonly condition: Condition }> =>
    A.findFirst(conditionsOf(query), (filter, index) =>
      pipe(
        fromFilter(filter, { [column.property.name]: column.property.definition }),
        O.filter((condition) => condition.property === column.property.name),
        O.map((condition) => ({ index, condition }))
      )
    )
)
