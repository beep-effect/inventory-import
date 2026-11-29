/**
 * This page shows the catalog and its search, filters and sorting. Keep the table and server query in step
 * with the address so opening a saved link asks for the same view.
 *
 * @packageDocumentation
 */
import { VendoredTable } from "./internal/dataTable.adapter.ts"
import { parameter } from "./internal/browser.ts"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as R from "effect/Record"
import * as Num from "effect/Number"
import * as Order from "effect/Order"
import { createColumnHelper } from "@tanstack/react-table"
import type { Column, ReactTable } from "@tanstack/react-table"
import { ArrowDownUp, ListFilter } from "lucide-react"
import { lazy, Suspense } from "react"
import { Code } from "@inventory/ui/Code"
import { PageHeader } from "@inventory/ui/PageHeader"
import { NotSet } from "@inventory/ui/NotSet"
import { TableSkeleton } from "@inventory/ui/Skeletons"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import { DataTableCards } from "@inventory/ui/components/data-table/data-table-cards"
import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import { DataTableFacetedFilter } from "@inventory/ui/components/data-table/data-table-faceted-filter"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"
import { DataTableToolbar } from "@inventory/ui/components/data-table/data-table-toolbar"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"
import { member } from "@inventory/client/MemberAtoms"
import { shown } from "@inventory/client/OptimisticAtoms"
import { catalogApi } from "./Catalog.runtime.ts"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth"
import { location, navigate } from "@inventory/ui/Route"
import { resultOf } from "./internal/result.ts"
import { hasRole } from "@inventory/kernel/Role"
import { answerOf, perKey } from "@inventory/client/Api"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { itemPageSizes } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { day, when } from "./internal/format.tsx"
import { ItemEditor } from "./ItemEditor.screen.tsx"
import { costOf, dimensionsText, vendorsText } from "./internal/itemText.ts"
import { sayError } from "@inventory/client/SayError"
import { keptVisibility, TableAssistant } from "./TableAssistant.screen.tsx"
import { TableSearch } from "@inventory/ui/TableSearch"
import { catalogKeys } from "./Catalog.data.ts"
import { maxSearch, maxSearchWords } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { operatorsFor } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { wordsLeftOut } from "@inventory/catalog-domain/Item/ItemSearch.rules"
// The sort and filter menus carry a calendar, a date library and drag-and-drop for reordering: more code than the
// rest of the page. They are fetched after the table is drawn; until then each is its own button, the same size and
// words, switched off, so nothing moves when it arrives.
const DataTableSortMenu = lazy(() =>
  import("@inventory/ui/components/data-table/data-table-sort-menu").then((module) => ({
    default: module.DataTableSortMenu<StoredItem>
  }))
)
const DataTableFilterMenu = lazy(() =>
  import("@inventory/ui/components/data-table/data-table-filter-menu").then((module) => ({
    default: module.DataTableFilterMenu<StoredItem>
  }))
)

/** The menus of the toolbar, with a stand-in for each while its code arrives. */
function TableMenus(props: { readonly table: ReactTable<DataTableFeatures, StoredItem, unknown> }) {
  return (
    <>
      <Suspense
        fallback={
          <Button variant="outline" disabled>
            <ArrowDownUp className="text-muted-foreground" />
            Sort
          </Button>
        }
      >
        <DataTableSortMenu table={props.table} align="end" />
      </Suspense>
      <Suspense
        fallback={
          <Button variant="outline" disabled>
            <ListFilter className="text-muted-foreground" />
            Filter
          </Button>
        }
      >
        <DataTableFilterMenu table={props.table} align="end" />
      </Suspense>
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
  let needed = aroundTable + editWidth + A.reduce(columnIds, 0, (sum, id) => sum + widths[id][0])
  const shown: Partial<Record<ColumnId, boolean>> = {}
  const queue = A.sort(
    A.filter(columnIds, (id) => O.isSome(widths[id][1])),
    Order.mapInput(O.makeOrder(Num.Order), (id: ColumnId) => widths[id][1])
  )
  for (const id of queue) {
    shown[id] = needed <= room
    if (needed > room) needed -= widths[id][0]
  }
  return shown
}

/**
 * What the Items table can be sorted and filtered by, and how its state reads in the address
 * (`?page=2&sort=...&category=...`). The ids are the server's (`packages/catalog/contract/src/Item/ItemQuery.payload.ts`): a column listed here with a
 * `variant` can be filtered, and one with `enableSorting: false` gets no sort menu.
 */
const tableOptions = {
  columns: {
    name: { variant: "text" },
    sku: { variant: "text" },
    category: { variant: "select" },
    uom: { variant: "select" },
    unitCost: { variant: "number" },
    quantityOnHand: { variant: "number" },
    reorderPoint: {},
    isActive: { variant: "select", enableSorting: false },
    lotTracked: { variant: "select", enableSorting: false },
    tags: { enableSorting: false },
    firstReceivedOn: {},
    discontinuedOn: { enableSorting: false },
    dimensions: { enableSorting: false },
    vendors: { enableSorting: false },
    createdAt: {},
    edit: { enableSorting: false }
  },
  defaultPageSize: 20,
  pageSizeOptions: itemPageSizes,
  // The one search box: its words are in the address as `search`, like the filters.
  enableGlobalFilter: true
} as const
// The order the server gives when it is asked for none, said out loud so the SKU heading shows it.
const itemsTable = createDataTableConfig({ ...tableOptions, defaultSorting: [{ id: "sku", desc: false }] })
// While searching, no order chosen means best matches first: no heading claims an order the rows do not have.
const searchedTable = createDataTableConfig({ ...tableOptions, defaultSorting: [] })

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
const catalogColumn = (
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
type Listed = O.Option<ReadonlyArray<{ readonly value: string }>>
const valuesOf = (listed: Listed) =>
  A.take(
    A.map(O.match(listed, { onNone: A.empty, onSome: (entries) => entries }), (entry) => entry.value),
    100
  )
const itemsCatalog = (facets: Found): ColumnCatalog => [
  catalogColumn("name", "Name", "text", { sortable: true, hideable: false, filterable: true, values: [] }),
  catalogColumn("sku", "SKU", "text", { sortable: true, hideable: true, filterable: true, values: [] }),
  catalogColumn("category", "Category", "select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: valuesOf(O.map(facets, (found) => found.category))
  }),
  catalogColumn("uom", "UoM", "select", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: valuesOf(O.map(facets, (found) => found.uom))
  }),
  catalogColumn("unitCost", "Unit cost", "number", { sortable: true, hideable: true, filterable: true, values: [] }),
  catalogColumn("quantityOnHand", "Qty on hand", "number", {
    sortable: true,
    hideable: true,
    filterable: true,
    values: []
  }),
  catalogColumn("reorderPoint", "Reorder point", "text", {
    sortable: true,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("isActive", "Active", "text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("lotTracked", "Lot tracked", "text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("tags", "Tags", "text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("firstReceivedOn", "First received", "text", {
    sortable: true,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("discontinuedOn", "Discontinued", "text", {
    sortable: false,
    hideable: true,
    filterable: false,
    values: []
  }),
  catalogColumn("dimensions", "Dimensions", "text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("vendors", "Vendors", "text", { sortable: false, hideable: true, filterable: false, values: [] }),
  catalogColumn("createdAt", "Added", "text", { sortable: true, hideable: true, filterable: false, values: [] })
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

const skeletonColumns = columnIds
  .filter((id) => O.isNone(widths[id][1]) || id === "reorderPoint" || id === "isActive" || id === "vendors")
  .map((id) => ({ id, label: O.some(labels[id]), width: widths[id][0] }))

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
    <span className="block truncate" title={row.original.tags.join(", ")}>
      {row.original.tags.join(", ")}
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
  const vendors = row.original.vendors.map((vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred }))
  if (A.isReadonlyArrayEmpty(vendors)) return <NotSet />
  return (
    <span className="block truncate" title={vendors.map((vendor) => vendor.name).join(", ")}>
      {vendorsText(vendors)}
    </span>
  )
}
const AddedCell = ({ row }: CellProps) => (
  <span title={`${when(row.original.createdAt)} · ${row.original.createdBy}`}>
    {day(row.original.createdAt)} · {row.original.createdBy}
  </span>
)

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
    col.accessor((item) => item.tags.join(", "), {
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

/**
 * The question the address asks the server: the page, its size, the order, the filters and the search, read the way
 * the table writes them. Away from the Items page it keeps the last one, so a read kept while the person is elsewhere
 * is not asked again at every step of another page.
 */
const itemsQuestion = Atom.readable((get) => {
  const { path, params } = get(location)
  const held = get.self<ItemsQuestion>()
  if (path !== "/items" && O.isSome(held)) return held.value
  const searching = O.exists(parameter(itemsTable.urlKeys.search)(params), (search) => /\S/.test(search))
  const config = searching ? searchedTable : itemsTable
  return { searching, config, query: config.parse(params.toString()) }
})
type ItemsQuestion = {
  readonly searching: boolean
  readonly config: typeof itemsTable
  readonly query: ReturnType<typeof itemsTable.parse>
}

/**
 * An address somebody typed or kept from before: a page size that is not offered goes back to the usual one, and a
 * page past the last goes to the last, instead of "Page 999 of 8" over an empty table. Said in the address, so the
 * table and the question agree; done where the answer is read, never after a render.
 */
const correctAddress = (asked: ItemsQuestion["query"], pageCount: O.Option<number>) => {
  if (window.location.pathname !== "/items") return
  const next = new URLSearchParams(window.location.search)
  const before = next.toString()
  if (!itemPageSizes.some((size) => size === asked.perPage)) next.delete("perPage")
  O.map(
    O.filter(pageCount, (pageCount) => asked.page > Math.max(1, pageCount)),
    (pageCount) => {
      if (pageCount <= 1) next.delete("page")
      else next.set("page", `${pageCount}`)
    }
  )
  const after = next.toString()
  if (after !== before)
    navigate(`${window.location.pathname}${Str.isEmpty(after) ? "" : `?${after}`}`, { replace: true })
}

/**
 * The page of items the address asks for. One read whose question comes from the address: when the question changes
 * the rows on screen stay, marked waiting, while the next page or the next filter is fetched, so nothing blinks or
 * jumps. Shown through an item's edit (`ItemEditor`).
 */
export const itemsPage = shown(
  catalogApi.query(
    (api, get) => {
      const asked = get(itemsQuestion).query
      return Effect.sync(() => correctAddress(asked, O.none())).pipe(
        Effect.andThen(
          api.items.page({
            // The address as the person left it: its bounds are checked as the request is encoded, as before.
            query: ItemQueryParams.make(
              {
                page: asked.page,
                perPage: asked.perPage,
                sort: A.map(asked.sorting, (sort) => ItemSort.make(sort, unchecked)),
                filters: A.map(asked.filters, (filter) => ItemFilter.make(filter, { disableChecks: true })),
                joinOperator: asked.joinOperator,
                search: asked.globalFilter
              },
              { disableChecks: true }
            )
          })
        ),
        Effect.tap((answer) => Effect.sync(() => correctAddress(asked, O.some(answer.pageCount))))
      )
    },
    { keep: "unwatched", reactivityKeys: O.some(catalogKeys.items) }
  )
)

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

type Counted = O.Option<ReadonlyArray<{ readonly value: string; readonly count: number }>>
const options = (listed: Counted) =>
  A.map(O.match(listed, { onNone: A.empty, onSome: (entries) => entries }), (entry) => ({
    label: entry.value,
    value: entry.value,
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
const withFilterValues = (
  columns: ReadonlyArray<(typeof editorColumns)[number]>,
  found: Found
): ReadonlyArray<(typeof editorColumns)[number]> => {
  const values: Readonly<Record<string, object>> = {
    category: { options: options(O.map(found, (facets) => facets.category)) },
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
    category: options(O.map(found, (facets) => facets.category)),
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
  // While searching with no order chosen, the line says how the rows are ordered: no heading shows it.
  const order = searching && A.isReadonlyArrayEmpty(query.sorting) ? ", best matches first" : ""
  const line = O.match(total, {
    onNone: () => O.match(page.error, { onNone: () => O.some<"loading">("loading"), onSome: () => O.none() }),
    onSome: (total) => {
      const counted = O.match(all, {
        onNone: () => `${whole.format(total)} ${total === 1 ? "item" : "items"}`,
        onSome: (all) =>
          total !== all
            ? `${whole.format(total)} of ${whole.format(all)} items`
            : `${whole.format(total)} ${total === 1 ? "item" : "items"}`
      })
      return O.some(
        `${counted}${total > 0 ? order : ""}${leftOut > 0 ? `; searched by the first ${maxSearchWords} words` : ""}`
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
        opened={{ sorting: [], filters: [], visibility: fits, search: "" }}
      />
    </DataTableToolbar>
  )
  // A card has no empty lines: a value the item does not have is left off it.
  const blank = (columnId: string, item: StoredItem) =>
    (columnId === "reorderPoint" && O.isNone(item.reorderPoint)) ||
    (columnId === "tags" && A.isReadonlyArrayEmpty(item.tags)) ||
    (columnId === "firstReceivedOn" && O.isNone(item.firstReceivedOn)) ||
    (columnId === "discontinuedOn" && O.isNone(discontinuedOn(item.stocking))) ||
    (columnId === "dimensions" && O.isNone(item.dimensions)) ||
    (columnId === "vendors" && A.isReadonlyArrayEmpty(item.vendors))

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Items"
        {...O.match(line, { onNone: () => ({}), onSome: (line) => ({ line }) })}
        // A viewer cannot import: the button would lead to a screen that says so.
        {...(canImport
          ? { actions: <Button onClick={() => navigate("/", { replace: false })}>Import a file</Button> }
          : {})}
      />
      {O.isSome(page.error) ? (
        <div className="px-4 sm:px-9">
          <Alert variant="destructive">
            <AlertTitle>The items could not be loaded</AlertTitle>
            <AlertDescription>
              {sayError(page.error.value, { fields: {} }).sentence}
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
