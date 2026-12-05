/**
 * The "Today's" tab's strip of menus: today's own Sort and Filter menus, sliders and calendar, over a client table of
 * the same rows with today's Items config (its variants and which columns sort), so each can be opened beside the
 * derived table's. Today's held list shows no menu on a wide screen, and today's Items page shows no slider or
 * calendar; the strip only draws them. It filters nothing the table below shows.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { ColumnDef } from "@tanstack/react-table"
import { createColumnHelper } from "@tanstack/react-table"

import type { StoredItem as ItemRow } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"
import { DataTableDateFilter } from "@inventory/ui/components/data-table/data-table-date-filter"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTableFilterMenu } from "@inventory/ui/components/data-table/data-table-filter-menu"
import { DataTableSliderFilter } from "@inventory/ui/components/data-table/data-table-slider-filter"
import { DataTableSortMenu } from "@inventory/ui/components/data-table/data-table-sort-menu"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { todaysRows } from "./TodaysTable.atoms.ts"

// Today's Items config (`ItemsTable.data.ts`), its sort left empty as the experiment's query starts.
const config = createDataTableConfig({
  columns: {
    name: { variant: "text" },
    sku: { variant: "text" },
    category: { variant: "select" },
    uom: { variant: "select" },
    unitCost: { variant: "number" },
    quantityOnHand: { variant: "number" },
    reorderPoint: {},
    lotTracked: { variant: "select", enableSorting: false },
    tags: { enableSorting: false },
    firstReceivedOn: {},
    dimensions: { enableSorting: false },
    vendors: { enableSorting: false },
    createdAt: {}
  },
  defaultSorting: []
})

const col = createColumnHelper<DataTableFeatures, ItemRow>()

// The values a list offers, as today's held list makes them: each value once, its own words.
const optionsOf = <Value extends string>({
  rows,
  value,
  words
}: {
  readonly rows: ReadonlyArray<ItemRow>
  readonly value: (row: ItemRow) => Value
  readonly words: (value: NoInfer<Value>) => string
}) => A.map(A.dedupe(A.map(rows, value)), (found) => ({ value: found, label: words(found) }))

const columnsOf = (rows: ReadonlyArray<ItemRow>): Array<ColumnDef<DataTableFeatures, ItemRow, unknown>> => [
  col.accessor((row): unknown => row.name, { id: "name", meta: { label: labels.name } }),
  col.accessor((row): unknown => row.sku, { id: "sku", meta: { label: labels.sku } }),
  col.accessor((row): unknown => row.category, {
    id: "category",
    meta: {
      label: labels.category,
      options: optionsOf({ rows, value: (row) => row.category, words: (value) => categoryWords[value] })
    }
  }),
  col.accessor((row): unknown => row.uom, {
    id: "uom",
    meta: {
      label: labels.uom,
      options: optionsOf({ rows, value: (row) => row.uom, words: (value) => value })
    }
  }),
  col.accessor((row): unknown => BigDecimal.toNumberUnsafe(row.unitCost), {
    id: "unitCost",
    meta: { label: labels.unitCost }
  }),
  col.accessor((row): unknown => row.quantityOnHand, { id: "quantityOnHand", meta: { label: labels.quantityOnHand } }),
  // No menu here reads the reorder point: the column holds it as stored.
  col.accessor((row): unknown => row.reorderPoint, {
    id: "reorderPoint",
    meta: { label: labels.reorderPoint }
  }),
  col.accessor((row): unknown => String(row.lotTracked), {
    id: "lotTracked",
    meta: {
      label: labels.lotTracked,
      options: [
        { value: "true", label: "Yes" },
        { value: "false", label: "No" }
      ]
    }
  }),
  col.accessor((row): unknown => A.join(row.tags, ", "), { id: "tags", meta: { label: labels.tags } }),
  col.accessor(
    (row): unknown => O.match(row.firstReceivedOn, { onNone: () => undefined, onSome: DateTime.toEpochMillis }),
    {
      id: "firstReceivedOn",
      meta: { label: labels.firstReceivedOn }
    }
  ),
  col.accessor((row): unknown => O.isSome(row.dimensions), { id: "dimensions", meta: { label: labels.dimensions } }),
  col.accessor((row): unknown => row.vendors.length, { id: "vendors", meta: { label: labels.vendors } }),
  col.accessor((row): unknown => row.createdAt, { id: "createdAt", meta: { label: labels.createdAt } })
]

/**
 * Today's menus, sliders and calendar over the same rows, for comparison.
 *
 * @category components
 */
export const TodaysMenus = () => {
  const rows = useAtomValue(todaysRows)
  const { table } = useDataTable({
    mode: "client",
    data: A.fromIterable(rows),
    columns: columnsOf(rows),
    config,
    getRowId: (row) => row.id
  })
  const quantity = O.fromUndefinedOr(table.getColumn("quantityOnHand"))
  const cost = O.fromUndefinedOr(table.getColumn("unitCost"))
  const received = O.fromUndefinedOr(table.getColumn("firstReceivedOn"))
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 sm:px-9" role="group" aria-label="Today's menus">
      {O.isSome(quantity) && <DataTableSliderFilter column={quantity.value} title={labels.quantityOnHand} />}
      {O.isSome(cost) && <DataTableSliderFilter column={cost.value} title={labels.unitCost} />}
      {O.isSome(received) && <DataTableDateFilter column={received.value} title={labels.firstReceivedOn} multiple />}
      <DataTableSortMenu table={table} align="end" />
      <DataTableFilterMenu table={table} align="end" />
    </div>
  )
}
