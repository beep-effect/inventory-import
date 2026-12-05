/**
 * The two derived tables the screen draws, as bindings: the items table, kept in the address, and the "Every type"
 * table, kept in its own atoms. Browser only: the views open at the page's width.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { facetsShown, itemRows, shownRows, tableQuery, tableQueryRefused } from "./DataTable.atoms.ts"
import { itemsAround } from "./DataTable.data.tsx"
import { everyTypeViewBinding, itemsViewBinding } from "./DataTableView.atoms.ts"
import type { DisplayColumn, TableBinding } from "./DerivedTable.binding.ts"
import { openingOf } from "./DerivedTable.binding.ts"
import {
  everyTypeAll,
  everyTypeFacets,
  everyTypeQuery,
  everyTypeRefused,
  everyTypeShown
} from "./EveryType.atoms.ts"
import type { EveryTypeRow } from "./EveryType.data.tsx"
import { everyTypeAround } from "./EveryType.data.tsx"
import { queryWords } from "./primitives/QueryWords.data.ts"
import { itemsNoun } from "./primitives/QueryWords.rules.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"

/**
 * The items table: today's Items columns, kept in the address as today's Items page keeps them.
 *
 * @category bindings
 */
export const itemsBinding = Result.map(
  itemsViewBinding,
  ({ table, view, opened, refused, summary }): TableBinding<ItemRow> => ({
    id: "items",
    label: "Items",
    metadata: table.metadata,
    columns: table.columns,
    query: tableQuery,
    view,
    opened,
    refused: Atom.make((get) => A.appendAll(get(tableQueryRefused), get(refused))),
    shown: shownRows,
    all: itemRows,
    summary,
    facets: facetsShown,
    ...openingOf(table),
    around: itemsAround,
    display: [],
    words: {
      noun: itemsNoun,
      search: queryWords.searchItems,
      noneMatch: queryWords.noItemsMatch,
      none: "No items yet."
    }
  })
)

const optionalFields = [
  "flag",
  "byte",
  "short",
  "integer",
  "long",
  "float",
  "double",
  "decimal",
  "day",
  "instant",
  "size"
] as const

const blanksOf = (row: EveryTypeRow): number =>
  A.length(
    A.filter(optionalFields, (name) => {
      const value: O.Option<unknown> = row[name]
      return O.isNone(value)
    })
  )

// A display-only column, as a held list's column with no value: how many of the row's fields are blank. It cannot be
// sorted, filtered, hidden or searched, and it is held at the end.
const blanksColumn: DisplayColumn<EveryTypeRow> = {
  id: "blanks",
  label: "Blanks",
  width: 88,
  pin: "End",
  cell: (row) => <div className="text-end tabular-nums">{blanksOf(row)}</div>,
  blank: (row) => blanksOf(row) === 0
}

/**
 * The "Every type" table: one column of each data type, kept in its own atoms.
 *
 * @category bindings
 */
export const everyTypeBinding = Result.map(
  everyTypeViewBinding,
  ({ table, view, opened, refused, summary }): TableBinding<EveryTypeRow> => ({
    id: "every-type",
    label: "Every type",
    metadata: table.metadata,
    columns: table.columns,
    query: everyTypeQuery,
    view,
    opened,
    refused: Atom.make((get) => A.appendAll(get(everyTypeRefused), get(refused))),
    shown: everyTypeShown,
    all: everyTypeAll,
    summary,
    facets: everyTypeFacets,
    ...openingOf(table),
    around: everyTypeAround,
    display: [blanksColumn],
    words: {
      noun: { one: "row", many: "rows" },
      search: "Search every type",
      noneMatch: "No rows match these filters.",
      none: "No rows yet."
    }
  })
)
