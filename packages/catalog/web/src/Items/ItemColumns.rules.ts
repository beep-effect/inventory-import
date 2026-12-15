/**
 * The column definitions, filter choices and width calculation of the Items table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, identity } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import { createColumnHelper } from "@tanstack/react-table"

import { operatorsFor } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Category, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import {
  ItemCellActive,
  ItemCellAdded,
  ItemCellAisleLabel,
  ItemCellCategory,
  ItemCellDimensions,
  ItemCellDiscontinued,
  ItemCellEdit,
  ItemCellEditHeader,
  ItemCellFirstReceived,
  ItemCellHeader,
  ItemCellHeaderEnd,
  ItemCellLotTracked,
  ItemCellName,
  ItemCellQuantity,
  ItemCellReorderPoint,
  ItemCellShelfCode,
  ItemCellSku,
  ItemCellTags,
  ItemCellUnitCost,
  ItemCellVendors
} from "./ItemCell.component.tsx"
import type { ColumnId } from "./ItemColumnLayout.data.ts"
import { aroundTable, columnIds, editWidth, labels, widths } from "./ItemColumnLayout.data.ts"
import { dimensionsText } from "./ItemText.rules.ts"

/**
 * Which columns show when the table opens in `room` pixels: all of them when they fit, else the queue steps aside
 * one by one until the rest do, so the table opens without a sideways scroll. "View" brings any of them back.
 *
 * @category constructors
 */
export const fitting = (room: number): Partial<Record<ColumnId, boolean>> => {
  const all = aroundTable + editWidth + A.reduce(columnIds, 0, (sum, id) => sum + widths[id][0])
  const queue = A.sort(
    A.filter(columnIds, (id) => O.isSome(widths[id][1])),
    Order.mapInput(O.makeOrder(Num.Order), (id: ColumnId) => widths[id][1])
  )
  // Each column in the queue shows while what is still needed fits; one that does not steps aside and frees its width.
  const [, shown] = A.mapAccum(
    queue,
    all,
    (needed, id) => [needed > room ? needed - widths[id][0] : needed, [id, needed <= room] as const] as const
  )
  return R.fromEntries(shown)
}
const calendarDayOrder = O.makeOrder(DateTime.Order)

const col = createColumnHelper<DataTableFeatures, StoredItem>()
// What the table assistant may use of this table: each column's heading, what it holds, and, for a list column, the
// values the organization has. The comparisons are the ones the server answers for that kind of column.
const catalogColumn: {
  (
    label: string,
    type: CatalogColumn["type"],
    options: {
      readonly sortable: boolean
      readonly hideable: boolean
      readonly filterable: boolean
      readonly values: ReadonlyArray<string>
    }
  ): (id: string) => CatalogColumn
  (
    id: string,
    label: string,
    type: CatalogColumn["type"],
    options: {
      readonly sortable: boolean
      readonly hideable: boolean
      readonly filterable: boolean
      readonly values: ReadonlyArray<string>
    }
  ): CatalogColumn
} = dual(
  4,
  (
    id: string,
    label: string,
    type: CatalogColumn["type"],
    options: {
      readonly sortable: boolean
      readonly hideable: boolean
      readonly filterable: boolean
      readonly values: ReadonlyArray<string>
    }
  ): CatalogColumn =>
    CatalogColumn.make({
      id,
      label,
      type,
      sortable: options.sortable,
      hideable: options.hideable,
      operators: options.filterable ? operatorsFor[type] : [],
      values: options.values
    })
)
/** One facet's entries, as the facets read decodes them. */
type Counted = O.Option<ItemFacets["category"]>
const valuesOf = (listed: Counted) =>
  listed.pipe(
    O.match({ onNone: A.empty, onSome: (entries) => entries }),
    A.map((entry) => entry.value),
    A.take(100)
  )

/**
 * Display the catalog label for a known category, or the original text for an older value.
 *
 * @category formatting
 */
export const categoryLabel = (value: string): string => (Category.is(value) ? categoryWords[value] : value)

/**
 * Build the item column catalog using the filter values available for the current results.
 *
 * @category constructors
 */
export const itemsCatalog = (facets: O.Option<ItemFacets>): ColumnCatalog => [
  catalogColumn("name", "Name", "Text", { sortable: true, hideable: false, filterable: true, values: [] }),
  catalogColumn("sku", "SKU", "Text", { sortable: true, hideable: true, filterable: true, values: [] }),
  catalogColumn("category", "Category", "Select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: facets.pipe(
      O.map((found) => found.category),
      valuesOf,
      A.map(categoryLabel)
    )
  }),
  catalogColumn("uom", "UoM", "Select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: facets.pipe(
      O.map((found) => found.uom),
      valuesOf
    )
  }),
  catalogColumn("unitCost", "Unit cost", "Number", { sortable: true, hideable: true, filterable: true, values: [] }),
  catalogColumn("quantityOnHand", "Qty on hand", "Number", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: []
  }),
  catalogColumn("reorderPoint", "Reorder point", "Text", {
    sortable: true,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("aisleLabel", "Aisle label", "Text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("shelfCode", "Shelf code", "Text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("isActive", "Active", "Text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("lotTracked", "Lot tracked", "Text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("tags", "Tags", "Text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("firstReceivedOn", "First received", "Text", {
    sortable: true,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("discontinuedOn", "Discontinued", "Text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("dimensions", "Dimensions", "Text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("vendors", "Vendors", "Text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("createdAt", "Added", "Text", { sortable: true, hideable: true, filterable: false, values: [] })
]
/** A number of a range filter's ends, from the lowest and highest value there is. */
const range = (
  found: O.Option<{ readonly min: O.Option<number>; readonly max: O.Option<number> }>
): { readonly min?: number; readonly max?: number } => {
  const bounds = O.flatMap(found, (range) =>
    O.map(range.min, (min) => ({
      min: Math.floor(min),
      max: Math.ceil(O.match(range.max, { onNone: () => min, onSome: (max) => max }))
    }))
  )
  return R.getSomes({ min: O.map(bounds, (bounds) => bounds.min), max: O.map(bounds, (bounds) => bounds.max) })
}
/**
 * The columns of the Items table for an editor or a viewer, made once when the page's code loads. What the Filter
 * menu offers is not in them (`withFilterValues`); the two toolbar filters read theirs from an atom (`ItemsTableQuickFilters`).
 *
 * @category constructors
 */
export const buildColumns = (canImport: boolean) => {
  // An editor can change an item, from the pencil at the end of its row. A changed item stays if the import
  // that created it is taken back.
  const edit = canImport
    ? [
        col.display({
          id: "edit",
          header: ItemCellEditHeader,
          cell: ItemCellEdit,
          meta: { label: "Edit" },
          enableHiding: false,
          size: editWidth
        })
      ]
    : []
  return col.columns([
    col.accessor("name", {
      id: "name",
      header: ItemCellHeader,
      cell: ItemCellName,
      meta: { label: labels.name },
      enableHiding: false,
      size: widths.name[0]
    }),
    col.accessor("sku", {
      id: "sku",
      header: ItemCellHeader,
      cell: ItemCellSku,
      meta: { label: labels.sku },
      size: widths.sku[0]
    }),
    col.accessor("category", {
      id: "category",
      header: ItemCellHeader,
      cell: ItemCellCategory,
      meta: { label: labels.category },
      size: widths.category[0]
    }),
    col.accessor("uom", { id: "uom", header: ItemCellHeader, meta: { label: labels.uom }, size: widths.uom[0] }),
    col.accessor("unitCost", {
      id: "unitCost",
      header: ItemCellHeaderEnd,
      cell: ItemCellUnitCost,
      meta: { label: labels.unitCost },
      size: widths.unitCost[0]
    }),
    col.accessor("quantityOnHand", {
      id: "quantityOnHand",
      header: ItemCellHeaderEnd,
      cell: ItemCellQuantity,
      meta: { label: labels.quantityOnHand },
      size: widths.quantityOnHand[0]
    }),
    col.accessor("reorderPoint", {
      id: "reorderPoint",
      header: ItemCellHeaderEnd,
      cell: ItemCellReorderPoint,
      meta: { label: labels.reorderPoint },
      size: widths.reorderPoint[0]
    }),
    col.accessor("aisleLabel", {
      id: "aisleLabel",
      header: labels.aisleLabel,
      cell: ItemCellAisleLabel,
      meta: { label: labels.aisleLabel },
      size: widths.aisleLabel[0]
    }),
    col.accessor("shelfCode", {
      id: "shelfCode",
      header: labels.shelfCode,
      cell: ItemCellShelfCode,
      meta: { label: labels.shelfCode },
      size: widths.shelfCode[0]
    }),
    col.accessor((item) => isActive(item.stocking), {
      id: "isActive",
      header: labels.isActive,
      cell: ItemCellActive,
      meta: { label: labels.isActive },
      size: widths.isActive[0]
    }),
    col.accessor("lotTracked", {
      id: "lotTracked",
      header: labels.lotTracked,
      cell: ItemCellLotTracked,
      meta: { label: labels.lotTracked },
      size: widths.lotTracked[0]
    }),
    col.accessor((item) => A.join(item.tags, ", "), {
      id: "tags",
      header: labels.tags,
      cell: ItemCellTags,
      meta: { label: labels.tags },
      size: widths.tags[0]
    }),
    col.accessor("firstReceivedOn", {
      id: "firstReceivedOn",
      header: ItemCellHeader,
      sortFn: (a, b) => calendarDayOrder(a.original.firstReceivedOn, b.original.firstReceivedOn),
      cell: ItemCellFirstReceived,
      meta: { label: labels.firstReceivedOn },
      size: widths.firstReceivedOn[0]
    }),
    col.accessor((item) => discontinuedOn(item.stocking), {
      id: "discontinuedOn",
      header: labels.discontinuedOn,
      sortFn: (a, b) => calendarDayOrder(discontinuedOn(a.original.stocking), discontinuedOn(b.original.stocking)),
      cell: ItemCellDiscontinued,
      meta: { label: labels.discontinuedOn },
      size: widths.discontinuedOn[0]
    }),
    col.accessor((item) => O.match(item.dimensions, { onNone: () => "", onSome: dimensionsText }), {
      id: "dimensions",
      header: labels.dimensions,
      cell: ItemCellDimensions,
      meta: { label: labels.dimensions },
      size: widths.dimensions[0]
    }),
    col.accessor((item) => item.vendors.length, {
      id: "vendors",
      header: labels.vendors,
      cell: ItemCellVendors,
      meta: { label: labels.vendors },
      size: widths.vendors[0]
    }),
    col.accessor("createdAt", {
      id: "createdAt",
      header: ItemCellHeader,
      cell: ItemCellAdded,
      meta: { label: labels.createdAt },
      size: widths.createdAt[0]
    }),
    ...edit
  ])
}
/**
 * Turn counted facet values into labeled filter options, returning no options until counts arrive.
 *
 * @category converting
 */
export const options = (text: (value: string) => string) => (listed: Counted) =>
  listed.pipe(
    O.match({ onNone: A.empty, onSome: (entries) => entries }),
    A.map((entry) => ({
      label: text(entry.value),
      value: text(entry.value),
      count: entry.count
    }))
  )
// A flag is stored as "true" or "false" and read as Yes or No, as its cells say.
const flagOptions = (listed: Counted) =>
  listed.pipe(
    O.match({ onNone: A.empty, onSome: (entries) => entries }),
    A.map((entry) => ({
      label: entry.value === "true" ? "Yes" : "No",
      value: entry.value,
      count: entry.count
    }))
  )

/**
 * The columns with what the Filter menu offers now: the values a list filter lists and the ends of a range. The data
 * table copies a column's meta when it takes the columns (`applyColumnConfig`), so the Filter menu can read them only
 * from the column it is given; the two toolbar filters read theirs from `quickFilterOptions` instead. Each column here
 * is the column made once with another meta: its cell, its heading and its pencil are the same components.
 *
 * @category combinators
 */
export const withFilterValues: {
  /**
   * Data-last. Preserving the SKU column when applying filter choices.
   *
   * **Example** (Preserving the SKU column when applying filter choices)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { withFilterValues, buildColumns } from "@inventory/catalog-web/Items/ItemColumns.rules"
   * import * as O from "effect/Option"
   *
   * const columns = buildColumns(false)
   *
   * const enriched = withFilterValues(O.none())(columns)
   * const original = O.getOrThrow(A.findFirst(columns, (column) => column.id === "sku"))
   * O.getOrThrow(A.findFirst(enriched, (column) => column.id === "sku")) === original // => true
   * ```
   */
  (
    found: O.Option<ItemFacets>
  ): (
    columns: ReadonlyArray<ReturnType<typeof buildColumns>[number]>
  ) => ReadonlyArray<ReturnType<typeof buildColumns>[number]>
  /**
   * Data-first. Showing an empty category menu before facets arrive.
   *
   * **Example** (Showing an empty category menu before facets arrive)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { withFilterValues, buildColumns } from "@inventory/catalog-web/Items/ItemColumns.rules"
   * import * as O from "effect/Option"
   *
   * const columns = buildColumns(false)
   *
   * const enriched = withFilterValues(columns, O.none())
   * O.getOrThrow(A.findFirst(enriched, (column) => column.id === "category")).meta?.options // => []
   * ```
   */
  (
    columns: ReadonlyArray<ReturnType<typeof buildColumns>[number]>,
    found: O.Option<ItemFacets>
  ): ReadonlyArray<ReturnType<typeof buildColumns>[number]>
} = dual(
  2,
  (
    columns: ReadonlyArray<ReturnType<typeof buildColumns>[number]>,
    found: O.Option<ItemFacets>
  ): ReadonlyArray<ReturnType<typeof buildColumns>[number]> => {
    const values: Readonly<Record<string, object>> = {
      category: {
        options: found.pipe(
          O.map((facets) => facets.category),
          options(categoryLabel)
        )
      },
      uom: {
        options: found.pipe(
          O.map((facets) => facets.uom),
          options(identity)
        )
      },
      isActive: {
        options: found.pipe(
          O.map((facets) => facets.isActive),
          flagOptions
        )
      },
      lotTracked: {
        options: found.pipe(
          O.map((facets) => facets.lotTracked),
          flagOptions
        )
      },
      // A range in whole numbers, wide enough to hold the lowest and the highest value there is.
      unitCost: found.pipe(
        O.map((facets) => facets.unitCost),
        range
      ),
      quantityOnHand: found.pipe(
        O.map((facets) => facets.quantityOnHand),
        range
      )
    }
    const withValues = <C extends ReturnType<typeof buildColumns>[number]>(column: C): C => {
      const extra = O.flatMap(O.fromUndefinedOr(column.id), (id) => R.get<string, object>(values, id))
      return O.match(extra, {
        onNone: () => column,
        onSome: (extra) => ({ ...column, meta: { ...column.meta, ...extra } })
      })
    }
    return A.map(columns, withValues)
  }
)
