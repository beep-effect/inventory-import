/**
 * The two derived tables the screen draws, as bindings: the items table, kept in the address, and the "Every type"
 * table, kept in its own atoms. Browser only: the views open at the page's width.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { facetsShown, itemRows, shownRows, tableQuery, tableQueryRefused } from "./DataTable.atoms.ts"
import {
  itemsAlwaysShown,
  itemsAround,
  itemsDefaultOrder,
  itemsFilterKinds,
  itemsHeadings,
  itemsQuickFacets,
  itemsRangeFilters,
  itemsTable
} from "./DataTable.data.tsx"
import {
  everyTypeOpenedView,
  everyTypeSummary,
  everyTypeView,
  tableOpened,
  tableSummary,
  tableView,
  tableViewRefused
} from "./DataTableView.atoms.ts"
import type { DisplayColumn, HeadingMode, TableBinding } from "./DerivedTable.binding.ts"
import {
  everyTypeAll,
  everyTypeFacets,
  everyTypeKey,
  everyTypeQuery,
  everyTypeQuickFacets,
  everyTypeRangeFilters,
  everyTypeRefused,
  everyTypeShown
} from "./EveryType.atoms.ts"
import type { EveryTypeRow } from "./EveryType.data.tsx"
import { everyTypeAround, everyTypeTable } from "./EveryType.data.tsx"
import { alignsRight } from "./primitives/CellFormat.rules.ts"
import { queryWords } from "./primitives/QueryWords.data.ts"
import { itemsNoun } from "./primitives/QueryWords.rules.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"

const itemsRefused = Atom.make((get) => A.appendAll(get(tableQueryRefused), get(tableViewRefused)))

/**
 * The items table: today's Items columns, kept in the address as today's Items page keeps them.
 *
 * @category bindings
 */
export const itemsBinding = Result.map(
  itemsTable,
  (table): TableBinding<ItemRow> => ({
    id: "items",
    label: "Items",
    metadata: table.metadata,
    columns: table.columns,
    query: tableQuery,
    view: tableView,
    opened: tableOpened,
    refused: itemsRefused,
    shown: shownRows,
    all: itemRows,
    summary: tableSummary,
    facets: facetsShown,
    quickFacets: itemsQuickFacets,
    headings: itemsHeadings,
    alwaysShown: itemsAlwaysShown,
    filterKinds: itemsFilterKinds,
    rangeFilters: itemsRangeFilters,
    defaultOrder: itemsDefaultOrder,
    around: itemsAround,
    rowKey: (row) => row.id,
    titleOf: (row) => row.name,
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
  everyTypeTable,
  (table): TableBinding<EveryTypeRow> => ({
    id: "every-type",
    label: "Every type",
    metadata: table.metadata,
    columns: table.columns,
    query: everyTypeQuery,
    view: everyTypeView,
    opened: everyTypeOpenedView,
    refused: everyTypeRefused,
    shown: everyTypeShown,
    all: everyTypeAll,
    summary: everyTypeSummary,
    facets: everyTypeFacets,
    quickFacets: everyTypeQuickFacets,
    headings: R.fromEntries(
      A.map(table.columns, (column): readonly [string, HeadingMode] => [
        column.property.name,
        alignsRight(column.property.definition.dataType) ? "MenuEnd" : "Menu"
      ])
    ),
    alwaysShown: ["name"],
    filterKinds: {},
    rangeFilters: everyTypeRangeFilters,
    defaultOrder: [],
    around: everyTypeAround,
    rowKey: everyTypeKey,
    titleOf: (row) => row.name,
    display: [blanksColumn],
    words: {
      noun: { one: "row", many: "rows" },
      search: "Search every type",
      noneMatch: "No rows match these filters.",
      none: "No rows yet."
    }
  })
)
