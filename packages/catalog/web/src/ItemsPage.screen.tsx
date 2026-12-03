/**
 * This page shows the catalog and its search, filters and sorting. Keep the table and server query in step
 * with the address so opening a saved link asks for the same view.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { Column, ReactTable } from "@tanstack/react-table"
import { createColumnHelper } from "@tanstack/react-table"
import { ArrowDownUp, ListFilter } from "lucide-react"
import * as React from "react"

import { perKey } from "@beep/browser/PerKey.runtime"

import { operatorsFor } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { maxSearch, maxSearchWords } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Category, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { wordsLeftOut } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import { answerOf, registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { member } from "@inventory/client/Member.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { hasRole } from "@inventory/kernel/Role"
import { Code } from "@inventory/ui/Code.component"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { day, when } from "@inventory/ui/Dates.rules"
import { NotSet } from "@inventory/ui/NotSet.component"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { navigate } from "@inventory/ui/Route.browser"
import { TableSearch } from "@inventory/ui/TableSearch.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import { DataTableCards } from "@inventory/ui/components/data-table/data-table-cards"
import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import { DataTableFacetedFilter } from "@inventory/ui/components/data-table/data-table-faceted-filter"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"
import { DataTableToolbar } from "@inventory/ui/components/data-table/data-table-toolbar"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { keptVisibility } from "./Assistant/Conversation.browser.ts"
import { TableAssistant } from "./Assistant/TableAssistant.component.tsx"
import { ViewState } from "./Assistant/values/ViewState.value.ts"
import { catalogKeys } from "./Catalog.data.ts"
import { catalogApi } from "./Catalog.runtime.ts"
import { resultOf } from "./Catalog/Drawn.rules.ts"
import { LazyScreen } from "./Catalog/LazyScreen.component.tsx"
import { ItemEditor } from "./ItemEditor.screen.tsx"
import { itemsPage, itemsQuestion, itemsTable } from "./Items.atoms.ts"
import { filterTooLongSentence, searchTooLongSentence } from "./Items/ItemsAsked.rules.ts"
import { VendoredTable } from "./internal/dataTable.adapter.ts"
import { costOf, dimensionsText, vendorsText } from "./internal/itemText.ts"
// The sort and filter menus carry a calendar, a date library and drag-and-drop for reordering: more code than the
// rest of the page. They are fetched after the table is drawn; until then each is its own button, the same size and
// words, switched off, so nothing moves when it arrives.
const sortMenu = loadChunk(() => import("@inventory/ui/components/data-table/data-table-sort-menu")).pipe(
  Effect.map((module) => module.DataTableSortMenu<StoredItem>)
)
const filterMenu = loadChunk(() => import("@inventory/ui/components/data-table/data-table-filter-menu")).pipe(
  Effect.map((module) => module.DataTableFilterMenu<StoredItem>)
)

/** The menus of the toolbar, with a stand-in for each while its code arrives. */
function TableMenus(props: { readonly table: ReactTable<DataTableFeatures, StoredItem, unknown> }) {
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
const whole = new Intl.NumberFormat()

// Pixels, in the order the columns stand. The last number is the column's place in the queue to step aside when the
// page is short of room (lowest first); a column without one always shows.
const widths = {
  name: [200, O.none()],
  sku: [104, O.none()],
  category: [136, O.none()],
  uom: [84, O.none()],
  unitCost: [104, O.none()],
  quantityOnHand: [136, O.none()],
  reorderPoint: [116, O.some(7)],
  isActive: [76, O.some(8)],
  lotTracked: [100, O.some(5)],
  tags: [150, O.some(3)],
  firstReceivedOn: [124, O.some(6)],
  discontinuedOn: [124, O.some(4)],
  dimensions: [176, O.some(2)],
  vendors: [232, O.some(9)],
  createdAt: [180, O.some(1)]
} as const satisfies Record<string, readonly [number, O.Option<number>]>
type ColumnId = keyof typeof widths
const columnIds = R.keys(widths)
const editWidth = 48
/** The page's two gutters and the table's frame, beside the columns. */
const aroundTable = 74

/**
 * Which columns show when the table opens in `room` pixels: all of them when they fit, else the queue steps aside
 * one by one until the rest do, so the table opens without a sideways scroll. "View" brings any of them back.
 */
const fitting = (room: number): Partial<Record<ColumnId, boolean>> => {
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

// The list filters used all day sit in the toolbar, after the search box (`QuickFilters`). Every column that can be
// filtered, with every comparison and "all of" or "any of", is in the Filter menu beside it: a search in one column
// (only the name, only the SKU) is a text filter there.
const quickFilters = ["category", "uom"] as const

const col = createColumnHelper<DataTableFeatures, StoredItem>()

// Built unchecked, as the plain objects these were before their schemas became Opaque classes: a value past a bound
// is not thrown here, and reaches the checks it reached before.
const unchecked = { disableChecks: true } as const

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
    CatalogColumn.make(
      {
        id,
        label,
        type,
        sortable: options.sortable,
        hideable: options.hideable,
        operators: options.filterable ? operatorsFor[type] : [],
        values: options.values
      },
      unchecked
    )
)
/** One facet's entries, as the facets read decodes them. */
type Counted = O.Option<ItemFacets["category"]>
const valuesOf = (listed: Counted) =>
  A.take(
    A.map(O.match(listed, { onNone: A.empty, onSome: (entries) => entries }), (entry) => entry.value),
    100
  )
const itemsCatalog = (facets: Found): ColumnCatalog => [
  catalogColumn("name", "Name", "Text", { sortable: true, hideable: false, filterable: true, values: [] }),
  catalogColumn("sku", "SKU", "Text", { sortable: true, hideable: true, filterable: true, values: [] }),
  catalogColumn("category", "Category", "Select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: A.map(valuesOf(O.map(facets, (found) => found.category)), categoryLabel)
  }),
  catalogColumn("uom", "UoM", "Select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: valuesOf(O.map(facets, (found) => found.uom))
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

const labels: Record<ColumnId, string> = {
  name: "Name",
  sku: "SKU",
  category: "Category",
  uom: "UoM",
  unitCost: "Unit cost",
  quantityOnHand: "Qty on hand",
  reorderPoint: "Reorder point",
  isActive: "Active",
  lotTracked: "Lot tracked",
  tags: "Tags",
  firstReceivedOn: "First received",
  discontinuedOn: "Discontinued",
  dimensions: "Dimensions",
  vendors: "Vendors",
  createdAt: "Added"
}

const skeletonColumns = A.map(
  A.filter(
    columnIds,
    (id) => O.isNone(widths[id][1]) || id === "reorderPoint" || id === "isActive" || id === "vendors"
  ),
  (id) => ({ id, label: O.some(labels[id]), width: widths[id][0] })
)

const yesNo = (value: boolean) => (value ? "Yes" : "No")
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

// Every cell and heading of the table is a component made once, here: the table hands each the row or the column it
// draws, so an answer that changes what the filters offer gives React the very same components, and it keeps what they
// drew (an open row editor stays open when a save changes a category, a unit or a count).
type CellProps = { readonly row: { readonly original: StoredItem } }

/** A heading that sorts, and hides its column from the View menu. */
function SortHeader<TValue>(props: { readonly column: Column<DataTableFeatures, StoredItem, TValue> }) {
  return <DataTableColumnHeader column={props.column} />
}
/** The same, at the end of a column of numbers, so the label lines up with its values. */
function SortHeaderEnd<TValue>(props: { readonly column: Column<DataTableFeatures, StoredItem, TValue> }) {
  return <DataTableColumnHeader column={props.column} className="justify-end" />
}
const EditHeader = () => <span className="sr-only">Edit</span>

/** The pencil at the end of an item's row. */
const EditCell = (props: CellProps) => <ItemEditor item={props.row.original} trigger="icon" />
// A long name ends in an ellipsis, with the whole name on hover, instead of being cut by the next column.
const NameCell = ({ row }: CellProps) => (
  <span className="block truncate font-semibold" title={row.original.name}>
    {row.original.name}
  </span>
)
const categoryLabel = (value: string): string => (S.is(Category)(value) ? categoryWords[value] : value)
const CategoryCell = ({ row }: CellProps) => categoryWords[row.original.category]
const SkuCell = ({ row }: CellProps) => <Code>{row.original.sku}</Code>
const UnitCostCell = ({ row }: CellProps) => (
  <div className="text-right tabular-nums">{costOf(row.original.unitCost)}</div>
)
// The quantity carries its unit of measure: "3,911 BX".
const QuantityCell = ({ row }: CellProps) => (
  <div className="text-right tabular-nums">
    {whole.format(row.original.quantityOnHand)} {row.original.uom}
  </div>
)
const ReorderPointCell = ({ row }: CellProps) => (
  <div className="text-right tabular-nums">
    {O.match(row.original.reorderPoint, {
      onNone: () => <NotSet />,
      onSome: (point) => <>{`${whole.format(point)} ${row.original.uom}`}</>
    })}
  </div>
)
const ActiveCell = ({ row }: CellProps) => yesNo(isActive(row.original.stocking))
const LotTrackedCell = ({ row }: CellProps) => yesNo(row.original.lotTracked)
const TagsCell = ({ row }: CellProps) =>
  A.isReadonlyArrayEmpty(row.original.tags) ? (
    <NotSet />
  ) : (
    <span className="block truncate" title={A.join(row.original.tags, ", ")}>
      {A.join(row.original.tags, ", ")}
    </span>
  )
const FirstReceivedCell = ({ row }: CellProps) =>
  O.match(row.original.firstReceivedOn, {
    onNone: () => <NotSet />,
    onSome: (day) => <span className="tabular-nums">{day}</span>
  })
const DiscontinuedCell = ({ row }: CellProps) =>
  O.match(discontinuedOn(row.original.stocking), {
    onNone: () => <NotSet />,
    onSome: (day) => <span className="tabular-nums">{day}</span>
  })
const DimensionsCell = ({ row }: CellProps) =>
  O.match(row.original.dimensions, {
    onNone: () => <NotSet />,
    onSome: (size) => <span className="tabular-nums">{dimensionsText(size)}</span>
  })
// How many, and the preferred one by name; every vendor with its cost and lead time is in the editor.
const VendorsCell = ({ row }: CellProps) => {
  const vendors = A.map(row.original.vendors, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred }))
  if (A.isReadonlyArrayEmpty(vendors)) return <NotSet />
  return (
    <span
      className="block truncate"
      title={A.join(
        A.map(vendors, (vendor) => vendor.name),
        ", "
      )}
    >
      {vendorsText(vendors)}
    </span>
  )
}
const AddedCell = ({ row }: CellProps) => {
  const registry = useAtomValue(registryOf)
  return (
    <span title={`${when(row.original.createdAt)} · ${row.original.createdBy}`}>
      {day(row.original.createdAt, apiNow(registry))} · {row.original.createdBy}
    </span>
  )
}

/**
 * The columns of the Items table for an editor or a viewer, made once when the page's code loads. What the Filter
 * menu offers is not in them (`withFilterValues`); the two toolbar filters read theirs from an atom (`QuickFilters`).
 */
const buildColumns = (canImport: boolean) => {
  // An editor can change an item, from the pencil at the end of its row. A changed item stays if the import
  // that created it is taken back.
  const edit = canImport
    ? [
        col.display({
          id: "edit",
          header: EditHeader,
          cell: EditCell,
          meta: { label: "Edit" },
          enableHiding: false,
          size: editWidth
        })
      ]
    : []
  return col.columns([
    col.accessor("name", {
      id: "name",
      header: SortHeader,
      cell: NameCell,
      meta: { label: labels.name },
      enableHiding: false,
      size: widths.name[0]
    }),
    col.accessor("sku", {
      id: "sku",
      header: SortHeader,
      cell: SkuCell,
      meta: { label: labels.sku },
      size: widths.sku[0]
    }),
    col.accessor("category", {
      id: "category",
      header: SortHeader,
      cell: CategoryCell,
      meta: { label: labels.category },
      size: widths.category[0]
    }),
    col.accessor("uom", { id: "uom", header: SortHeader, meta: { label: labels.uom }, size: widths.uom[0] }),
    col.accessor("unitCost", {
      id: "unitCost",
      header: SortHeaderEnd,
      cell: UnitCostCell,
      meta: { label: labels.unitCost },
      size: widths.unitCost[0]
    }),
    col.accessor("quantityOnHand", {
      id: "quantityOnHand",
      header: SortHeaderEnd,
      cell: QuantityCell,
      meta: { label: labels.quantityOnHand },
      size: widths.quantityOnHand[0]
    }),
    col.accessor("reorderPoint", {
      id: "reorderPoint",
      header: SortHeaderEnd,
      cell: ReorderPointCell,
      meta: { label: labels.reorderPoint },
      size: widths.reorderPoint[0]
    }),
    col.accessor((item) => isActive(item.stocking), {
      id: "isActive",
      header: labels.isActive,
      cell: ActiveCell,
      meta: { label: labels.isActive },
      size: widths.isActive[0]
    }),
    col.accessor("lotTracked", {
      id: "lotTracked",
      header: labels.lotTracked,
      cell: LotTrackedCell,
      meta: { label: labels.lotTracked },
      size: widths.lotTracked[0]
    }),
    col.accessor((item) => A.join(item.tags, ", "), {
      id: "tags",
      header: labels.tags,
      cell: TagsCell,
      meta: { label: labels.tags },
      size: widths.tags[0]
    }),
    col.accessor("firstReceivedOn", {
      id: "firstReceivedOn",
      header: SortHeader,
      cell: FirstReceivedCell,
      meta: { label: labels.firstReceivedOn },
      size: widths.firstReceivedOn[0]
    }),
    col.accessor((item) => discontinuedOn(item.stocking), {
      id: "discontinuedOn",
      header: labels.discontinuedOn,
      sortFn: (a, b, id) => O.makeOrder(Str.Order)(a.getValue<O.Option<string>>(id), b.getValue<O.Option<string>>(id)),
      cell: DiscontinuedCell,
      meta: { label: labels.discontinuedOn },
      size: widths.discontinuedOn[0]
    }),
    col.accessor((item) => O.match(item.dimensions, { onNone: () => "", onSome: dimensionsText }), {
      id: "dimensions",
      header: labels.dimensions,
      cell: DimensionsCell,
      meta: { label: labels.dimensions },
      size: widths.dimensions[0]
    }),
    col.accessor((item) => item.vendors.length, {
      id: "vendors",
      header: labels.vendors,
      cell: VendorsCell,
      meta: { label: labels.vendors },
      size: widths.vendors[0]
    }),
    col.accessor("createdAt", {
      id: "createdAt",
      header: SortHeader,
      cell: AddedCell,
      meta: { label: labels.createdAt },
      size: widths.createdAt[0]
    }),
    ...edit
  ])
}

/** The columns for an editor and for a viewer, made once: nothing in them comes from an answer. */
const editorColumns = buildColumns(true)
const viewerColumns = buildColumns(false)

/** What the filters offer (each column's values, the range of numbers) and how many items there are in all. */
export const itemFacets = catalogApi.query((api) => api.items.facets(), {
  keep: "unwatched",
  reactivityKeys: O.some(catalogKeys.itemFacets)
})

type Found = O.Option<Atom.Success<typeof itemFacets>>

/**
 * The filters' values alone: the same object while the server answers the same, however often it is asked. The
 * columns are built from this and not from the read, which changes twice every time it is asked again.
 */
const itemFacetValues = answerOf(itemFacets)

const options = (listed: Counted, text: (value: string) => string = identity) =>
  A.map(O.match(listed, { onNone: A.empty, onSome: (entries) => entries }), (entry) => ({
    label: text(entry.value),
    value: text(entry.value),
    count: entry.count
  }))
// A flag is stored as "true" or "false" and read as Yes or No, as its cells say.
const flagOptions = (listed: Counted) =>
  A.map(O.match(listed, { onNone: A.empty, onSome: (entries) => entries }), (entry) => ({
    label: entry.value === "true" ? "Yes" : "No",
    value: entry.value,
    count: entry.count
  }))

/**
 * The columns with what the Filter menu offers now: the values a list filter lists and the ends of a range. The data
 * table copies a column's meta when it takes the columns (`applyColumnConfig`), so the Filter menu can read them only
 * from the column it is given; the two toolbar filters read theirs from `quickFilterOptions` instead. Each column here
 * is the column made once with another meta: its cell, its heading and its pencil are the same components.
 */
const withFilterValues: {
  (
    found: Found
  ): (columns: ReadonlyArray<(typeof editorColumns)[number]>) => ReadonlyArray<(typeof editorColumns)[number]>
  (columns: ReadonlyArray<(typeof editorColumns)[number]>, found: Found): ReadonlyArray<(typeof editorColumns)[number]>
} = dual(
  2,
  (
    columns: ReadonlyArray<(typeof editorColumns)[number]>,
    found: Found
  ): ReadonlyArray<(typeof editorColumns)[number]> => {
    const values: Readonly<Record<string, object>> = {
      category: {
        options: options(
          O.map(found, (facets) => facets.category),
          categoryLabel
        )
      },
      uom: { options: options(O.map(found, (facets) => facets.uom)) },
      isActive: { options: flagOptions(O.map(found, (facets) => facets.isActive)) },
      lotTracked: { options: flagOptions(O.map(found, (facets) => facets.lotTracked)) },
      // A range in whole numbers, wide enough to hold the lowest and the highest value there is.
      unitCost: range(O.map(found, (facets) => facets.unitCost)),
      quantityOnHand: range(O.map(found, (facets) => facets.quantityOnHand))
    }
    const withValues = <C extends (typeof editorColumns)[number]>(column: C): C => {
      const extra = O.flatMap(O.fromUndefinedOr(column.id), (id) => R.get<string, object>(values, id))
      return O.match(extra, {
        onNone: () => column,
        onSome: (extra) => ({ ...column, meta: { ...column.meta, ...extra } })
      })
    }
    return A.map(columns, withValues)
  }
)

/**
 * The table's columns for an editor or a viewer, with the Filter menu's values of the answer held: the same array
 * while the answer is, and the same cells whatever it says.
 */
export const itemColumns = perKey((canImport: boolean) =>
  Atom.readable((get) => withFilterValues(canImport ? editorColumns : viewerColumns, get(itemFacetValues)))
)

/** What the two toolbar filters offer, Category and UoM: the organization's values with how many items have each. */
export const quickFilterOptions = Atom.readable((get) => {
  const found = get(itemFacetValues)
  return {
    category: options(
      O.map(found, (facets) => facets.category),
      categoryLabel
    ),
    uom: options(O.map(found, (facets) => facets.uom))
  }
})

/** The page's sorting and filtering as the table reads it, for a test to put the columns through as the table does. */
export const itemsTableConfig = itemsTable

/**
 * The list filters used all day, in the toolbar beside the menus: Category and UoM, each offering what
 * `quickFilterOptions` holds, so a new answer reaches them without a new column.
 */
function QuickFilters(props: { readonly table: ReactTable<DataTableFeatures, StoredItem, unknown> }) {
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

/** What the assistant knows of the columns, built from the filters' values. */
const itemsCatalogAtom = Atom.readable((get) => itemsCatalog(get(itemFacetValues)))

/** The columns shown when the page opens: the ones it has room for; on a phone, all of them (cards). Once per visit. */
const firstFits = Atom.readable((get) => (get.once(isNarrow) ? {} : fitting(get.once(contentWidth))))

/** Columns the assistant hid or showed, kept for the person in this organization: read once per visit. */
export const keptColumns = Atom.readable((get) =>
  keptVisibility(
    "Items",
    O.map(get(member), (who) => ({ organizationId: who.organizationId, memberId: who.id }))
  )
)

/**
 * The items the organization has now, a page at a time. The server sorts and filters them (one question in the
 * address, one answer with a page of rows and the page count), so a long list is never sent whole to be sorted
 * here. Items are created by confirming an import.
 */
export function ItemsPage() {
  const narrow = useAtomValue(isNarrow)
  const signedIn = useAtomValue(member)
  const canImport = O.exists(signedIn, (actor) => hasRole(actor.role, "editor"))
  // The table writes its state into the address and the question for the server is read from the same address,
  // so the two cannot disagree.
  const { searching, config, query } = useAtomValue(itemsQuestion)
  const pageRead = useAtomValue(itemsPage)
  const page = resultOf(pageRead)
  const askPageAgain = useAtomRefresh(itemsPage)
  const facetsRead = useAtomValue(itemFacets)
  const facets = resultOf(facetsRead)

  const found = facets.data
  const columns = useAtomValue(itemColumns(canImport))

  const rows = O.match(
    O.map(page.data, (data) => data.data),
    { onNone: A.empty, onSome: (rows) => rows }
  )
  // The columns shown at first are the ones the page has room for (`fitting`). On a phone the rows are cards, one
  // line a value: there is room for all of them.
  const fits = useAtomValue(firstFits)
  // Columns the assistant hid or showed come back after a refresh; the address keeps the sort and the filters.
  const kept = useAtomValue(keptColumns)
  const catalog = useAtomValue(itemsCatalogAtom)
  const { table } = useDataTable({
    data: A.fromIterable(rows),
    columns,
    config,
    pageCount: VendoredTable.pageCount(O.map(page.data, (data) => data.pageCount)),
    urlState: true,
    initialState: {
      columnVisibility: O.match(kept, { onNone: () => ({ ...fits }), onSome: (kept) => ({ ...fits, ...kept }) })
    },
    // Items are read here, never acted on in bulk: no row can be selected.
    enableRowSelection: false,
    getRowId: (item) => item.id
  })

  const total = O.map(page.data, (data) => data.total)
  const all = O.map(found, (data) => data.total)
  const searched = query.globalFilter
  const leftOut = wordsLeftOut(searched)
  // A question the server would refuse is not asked: the page names the limit and the way back.
  const tooLong = O.orElse(
    O.map(searchTooLongSentence(searched), (sentence) => ({ sentence, clear: "search" as const })),
    () => O.map(filterTooLongSentence(query.filters), (sentence) => ({ sentence, clear: "filters" as const }))
  )
  // While searching with no order chosen, the line says how the rows are ordered: no heading shows it.
  const order = searching && A.isReadonlyArrayEmpty(query.sorting) ? ", best matches first" : ""
  // The header's line: a bar of its own height while the count is on its way, nothing once the page failed.
  const line = O.match(total, {
    onNone: () => (O.isNone(page.error) && O.isNone(tooLong) ? <PageHeaderLine loading /> : null),
    onSome: (total) => {
      const counted = O.match(all, {
        onNone: () => `${whole.format(total)} ${total === 1 ? "item" : "items"}`,
        onSome: (all) =>
          total !== all
            ? `${whole.format(total)} of ${whole.format(all)} items`
            : `${whole.format(total)} ${total === 1 ? "item" : "items"}`
      })
      return (
        <PageHeaderLine>
          {`${counted}${total > 0 ? order : ""}${leftOut > 0 ? `; searched by the first ${maxSearchWords} words` : ""}`}
        </PageHeaderLine>
      )
    }
  })

  const clearSearch = () => table.setGlobalFilter("")
  const filtered = A.isReadonlyArrayNonEmpty(query.filters)
  // The table stays with its header; one row says what found nothing and offers the way back.
  const empty = searching ? (
    <span>
      No items match “{searched}”{filtered ? " with these filters" : ""}.{" "}
      <Button variant="link" size="sm" onClick={clearSearch}>
        Clear the search
      </Button>
    </span>
  ) : (
    "No items match these filters."
  )
  const toolbar = (
    <DataTableToolbar
      table={table}
      quick={[]}
      search={
        <TableSearch
          table={table}
          placeholder="Search items"
          working={page.updating}
          maxLength={maxSearch}
          shortcutHint={!narrow}
          className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
        />
      }
    >
      <QuickFilters table={table} />
      <TableMenus table={table} />
      <TableAssistant
        table={{
          atoms: table.atoms,
          setSorting: (next) => table.setSorting([...next]),
          setColumnFilters: (next) => table.setColumnFilters([...next]),
          setColumnVisibility: (next) => table.setColumnVisibility(next),
          setGlobalFilter: (next) => table.setGlobalFilter(next)
        }}
        name="Items"
        columns={catalog}
        searchable
        opened={ViewState.make({ sorting: [], filters: [], visibility: fits, search: "" })}
      />
    </DataTableToolbar>
  )
  // A card has no empty lines: a value the item does not have is left off it.
  // The cards' `blank` sets the order: the column first, then the row.
  const blank: {
    (item: StoredItem): (columnId: string) => boolean
    (columnId: string, item: StoredItem): boolean
  } = dual(2, (columnId: string, item: StoredItem): boolean =>
    O.exists(S.decodeUnknownOption(Field)(columnId), (field) =>
      Field.matchOrElse(
        field,
        {
          reorderPoint: () => O.isNone(item.reorderPoint),
          tags: () => A.isReadonlyArrayEmpty(item.tags),
          firstReceivedOn: () => O.isNone(item.firstReceivedOn),
          discontinuedOn: () => O.isNone(discontinuedOn(item.stocking)),
          dimensions: () => O.isNone(item.dimensions),
          vendors: () => A.isReadonlyArrayEmpty(item.vendors)
        },
        () => false
      )
    )
  )

  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Items</PageHeaderTitle>
          {line}
        </PageHeaderContent>
        {/* A viewer cannot import: the button would lead to a screen that says so. */}
        {canImport ? (
          <PageHeaderActions>
            <Button onClick={() => navigate("/", { replace: false })}>Import a file</Button>
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      {O.isSome(tooLong) ? (
        <div className="px-4 sm:px-9">
          <Alert>
            <AlertTitle>The items were not read</AlertTitle>
            <AlertDescription>
              {tooLong.value.sentence}
              {tooLong.value.clear === "search" ? (
                <Button variant="outline" size="sm" onClick={clearSearch}>
                  Clear the search
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => table.resetColumnFilters()}>
                  Clear the filters
                </Button>
              )}
            </AlertDescription>
          </Alert>
        </div>
      ) : O.isSome(page.error) ? (
        <div className="px-4 sm:px-9">
          <Alert variant="destructive">
            <AlertTitle>The items could not be loaded</AlertTitle>
            <AlertDescription>
              {sayError(page.error.value, { fields: {} }).sentence}
              <ReferenceLine reference={sayError(page.error.value, { fields: {} }).reference} />
              <Button variant="outline" size="sm" onClick={askPageAgain}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : O.isNone(page.data) ? (
        <TableSkeleton caption="Items" columns={skeletonColumns} />
      ) : O.contains(all, 0) ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-9">
          {canImport ? "No items yet. Import a file to create them." : "No items yet. An editor imports them."}
        </p>
      ) : narrow ? (
        // As narrow as a phone: the same page of rows as cards, with the table's own search and filters above and
        // its paging under them, so nothing is wider than the screen. Cards have no headings to sort by, so on a
        // phone the Sort menu is the way to order them.
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="px-3 pb-2">{toolbar}</div>
          <DataTableCards
            table={table}
            label="Items"
            empty={empty}
            blank={blank}
            hide={["edit"]}
            {...(canImport ? { actions: (item: StoredItem) => <ItemEditor item={item} trigger="button" /> } : {})}
          />
          <div className="px-4 py-2">
            <DataTablePagination table={table} />
          </div>
        </div>
      ) : (
        // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
          <DataTable table={table} stickyHeader aria-label="Items" className="min-h-0 flex-1" empty={empty}>
            {toolbar}
          </DataTable>
        </div>
      )}
    </div>
  )
}
