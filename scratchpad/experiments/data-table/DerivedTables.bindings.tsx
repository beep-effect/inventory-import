/**
 * The two derived tables the screen draws, as bindings: the items table, kept in the address, and the "Every type"
 * table, kept in its own atoms. Browser only: the views open at the page's width.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { BoxAddons } from "@inventory/data-table/CellEdit.atoms"
import { cellEditKit } from "@inventory/data-table/CellEdit.atoms"
import type { DisplayColumn, HeldTableBinding } from "@inventory/data-table/HeldTable.rules"
import { openingOf } from "@inventory/data-table/HeldTable.rules"
import { queryWords } from "@inventory/data-table/QueryWords.data"
import { itemsNoun } from "@inventory/data-table/QueryWords.rules"

import { facetsShown, itemRows, itemsWrite, shownRows, tableQuery, tableQueryRefused } from "./DataTable.atoms.ts"
import { itemsAround } from "./DataTable.data.tsx"
import { everyTypeViewBinding, itemsViewBinding, notWorking } from "./DataTableView.atoms.ts"
import { bindingRefused, everyTypeHold, itemsHold } from "./DerivedTables.atoms.ts"
import { everyTypeAll, everyTypeFacets, everyTypeQuery, everyTypeRefused, everyTypeShown } from "./EveryType.atoms.ts"
import type { EveryTypeRow } from "./EveryType.data.tsx"
import { everyTypeAround } from "./EveryType.data.tsx"
import { readerLocale } from "./primitives/ReaderLocale.atoms.ts"
import { itemNoticeOf } from "./source/ItemNotices.rules.ts"
import { itemReadingOf } from "./source/ItemReadings.data.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"

// What a box shows beside what is typed in the Items table: the currency before a cost, the row's unit after a
// quantity.
const itemAddons: {
  (row: ItemRow): (property: string) => BoxAddons
  (property: string, row: ItemRow): BoxAddons
} = dual(2, (property: string, row: ItemRow): BoxAddons => ({
  start: property === "unitCost" ? O.some("$") : O.none(),
  end: property === "quantityOnHand" || property === "reorderPoint" ? O.some(row.uom) : O.none()
}))

/**
 * The items table: today's Items columns, kept in the address as today's Items page keeps them.
 *
 * @category bindings
 */
export const itemsBinding = Result.map(
  itemsViewBinding,
  ({ table, view, opened, refused, summary }): HeldTableBinding<ItemRow> => {
    const opening = openingOf(table)
    return {
      id: "items",
      label: "Items",
      metadata: table.metadata,
      columns: table.columns,
      query: tableQuery,
      view,
      opened,
      refused: bindingRefused({ query: tableQueryRefused, view: refused }),
      shown: shownRows,
      all: itemRows,
      summary,
      facets: facetsShown,
      ...opening,
      locale: readerLocale,
      around: itemsAround,
      display: [],
      hold: itemsHold,
      edit: O.some(
        cellEditKit({
          table: "items",
          metadata: table.metadata,
          kit: table.kit,
          columns: table.columns,
          own: itemReadingOf,
          notice: itemNoticeOf,
          rows: itemRows,
          write: itemsWrite,
          rowKey: opening.rowKey,
          titleOf: opening.titleOf,
          locale: readerLocale,
          addons: itemAddons
        })
      ),
      working: notWorking,
      words: {
        noun: itemsNoun,
        search: queryWords.searchItems,
        noneMatch: queryWords.noItemsMatch,
        noneMatchSearch: queryWords.noItemsMatchSearch,
        clearSearch: queryWords.clearTheSearch,
        showAll: queryWords.showAll,
        none: "No items yet."
      }
    }
  }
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
  ({ table, view, opened, refused, summary }): HeldTableBinding<EveryTypeRow> => ({
    id: "every-type",
    label: "Every type",
    metadata: table.metadata,
    columns: table.columns,
    query: everyTypeQuery,
    view,
    opened,
    refused: bindingRefused({ query: everyTypeRefused, view: refused }),
    shown: everyTypeShown,
    all: everyTypeAll,
    summary,
    facets: everyTypeFacets,
    ...openingOf(table),
    locale: readerLocale,
    around: everyTypeAround,
    display: [blanksColumn],
    edit: O.none(),
    hold: everyTypeHold,
    working: notWorking,
    words: {
      noun: { one: "row", many: "rows" },
      search: "Search every type",
      noneMatch: "No rows match these filters.",
      // What it said before it had words of its own for a search: the items table's.
      noneMatchSearch: queryWords.noItemsMatchSearch,
      clearSearch: queryWords.clearTheSearch,
      showAll: queryWords.showAll,
      none: "No rows yet."
    }
  })
)
