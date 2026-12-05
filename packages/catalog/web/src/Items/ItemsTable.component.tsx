/**
 * The Items toolbar draws its quick filters and loads both menus on demand.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ReactTable } from "@tanstack/react-table"
import { ArrowDownUp, ListFilter } from "lucide-react"
import * as React from "react"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { Button } from "@inventory/ui/components/button"
import { DataTableFacetedFilter } from "@inventory/ui/components/data-table/data-table-faceted-filter"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { LazyScreen } from "../Catalog/LazyScreen.component.tsx"
import { labels, quickFilters } from "./ItemColumnLayout.data.ts"
import { quickFilterOptions } from "./ItemColumns.atoms.ts"

// The sort and filter menus carry a calendar, a date library and drag-and-drop for reordering: more code than the
// rest of the page. They are fetched after the table is drawn; until then each is its own button, the same size and
// words, switched off, so nothing moves when it arrives.
const sortMenu = loadChunk(() => import("@inventory/ui/components/data-table/data-table-sort-menu")).pipe(
  Effect.map((module) => module.DataTableSortMenu<StoredItem>)
)
const filterMenu = loadChunk(() => import("@inventory/ui/components/data-table/data-table-filter-menu")).pipe(
  Effect.map((module) => module.DataTableFilterMenu<StoredItem>)
)

/**
 * The menus of the toolbar, with a stand-in for each while its code arrives.
 *
 * @category models
 */
export type ItemsTableMenusProps = { readonly table: ReactTable<DataTableFeatures, StoredItem, unknown> }
/**
 * Render the table menus for the current inventory view.
 *
 * @category constructors
 */
export function ItemsTableMenus(props: ItemsTableMenusProps) {
  return (
    <>
      <React.Suspense
        fallback={
          <Button variant="outline" disabled>
            <ArrowDownUp className="text-muted-foreground" />
            Sort
          </Button>
        }
      >
        <LazyScreen screen={sortMenu} props={{ table: props.table, align: "end" }} />
      </React.Suspense>
      <React.Suspense
        fallback={
          <Button variant="outline" disabled>
            <ListFilter className="text-muted-foreground" />
            Filter
          </Button>
        }
      >
        <LazyScreen screen={filterMenu} props={{ table: props.table, align: "end" }} />
      </React.Suspense>
    </>
  )
}
/**
 * The list filters used all day, in the toolbar beside the menus: Category and UoM, each offering what
 * `quickFilterOptions` holds, so a new answer reaches them without a new column.
 *
 * @category models
 */
export type ItemsTableQuickFiltersProps = { readonly table: ReactTable<DataTableFeatures, StoredItem, unknown> }
/**
 * Render the category and unit filters for the inventory table.
 *
 * @category constructors
 */
export function ItemsTableQuickFilters(props: ItemsTableQuickFiltersProps) {
  const offered = useAtomValue(quickFilterOptions)
  return (
    <>
      {A.map(quickFilters, (id) =>
        O.match(O.fromUndefinedOr(props.table.getColumn(id)), {
          onNone: () => null,
          onSome: (column) => (
            <DataTableFacetedFilter key={id} column={column} title={labels[id]} options={offered[id]} multiple />
          )
        })
      )}
    </>
  )
}
