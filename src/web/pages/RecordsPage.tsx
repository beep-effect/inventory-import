import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createColumnHelper, type ReactTable } from "@tanstack/react-table"
import { ArrowDownUp, ListFilter } from "lucide-react"
import { type ComponentType, lazy, Suspense, useEffect, useMemo, useState } from "react"
import { Code } from "@/components/app/Code"
import { PageHeader } from "@/components/app/PageHeader"
import { NotSet } from "@/components/app/NotSet"
import { TableSkeleton } from "@/components/app/Skeletons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table/data-table"
import { DataTableCards } from "@/components/ui/data-table/data-table-cards"
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header"
import { createDataTableConfig } from "@/components/ui/data-table/data-table-config"
import type { DataTableFeatures } from "@/components/ui/data-table/data-table-features"
import { DataTablePagination } from "@/components/ui/data-table/data-table-pagination"
import { DataTableToolbar } from "@/components/ui/data-table/data-table-toolbar"
import { useDataTable } from "@/hooks/use-data-table"
import { useActor } from "@/lib/actor"
import { call } from "@/lib/api"
import { contentWidth, useIsNarrow } from "@/lib/content-width"
import { navigate, useLocation } from "@/lib/route"
import { hasRole } from "../../domain/Identity.ts"
import type { StoredRecord } from "../../domain/Record.ts"
import { dollars } from "../../domain/RecordImport.ts"
import { recordPageSizes } from "../../domain/RecordQuery.ts"
import { day, when } from "./import/format.tsx"
import { RecordEditor } from "./RecordEditor.tsx"
import { sayError } from "@/lib/errors"
import { keptVisibility, TableAssistant } from "@/components/app/TableAssistant"
import { TableSearch } from "@/components/app/TableSearch"
import { queryKeys } from "@/lib/queries"
import { maxSearch, maxSearchWords, wordsLeftOut } from "../../domain/RecordSearch.ts"
import { type CatalogColumn, type ColumnCatalog, operatorsFor } from "../../domain/TableView.ts"

// The sort and filter menus carry a calendar, a date library and drag-and-drop for reordering: more code than the
// rest of the page. They are fetched after the table is drawn; until then each is its own button, the same size and
// words, switched off, so nothing moves when it arrives.
type MenuProps = { readonly table: ReactTable<DataTableFeatures, StoredRecord, unknown>; readonly align: "end" }
const DataTableSortMenu = lazy(() =>
  import("@/components/ui/data-table/data-table-sort-menu").then((module) => ({
    default: module.DataTableSortMenu as ComponentType<MenuProps>
  }))
)
const DataTableFilterMenu = lazy(() =>
  import("@/components/ui/data-table/data-table-filter-menu").then((module) => ({
    default: module.DataTableFilterMenu as ComponentType<MenuProps>
  }))
)

/** The menus of the toolbar, with a stand-in for each while its code arrives. */
function TableMenus(props: { readonly table: ReactTable<DataTableFeatures, StoredRecord, unknown> }) {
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
const money = (cents: number | null) => (cents === null ? <NotSet /> : dollars({ cents }))
const whole = new Intl.NumberFormat()
const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 })

/**
 * What the Records table can be sorted and filtered by, and how its state reads in the address
 * (`?page=2&sort=...&unit=...`). The ids are the server's (`src/domain/RecordQuery.ts`): a column listed here with a
 * `variant` can be filtered, and one with `enableSorting: false` gets no sort menu.
 */
// Pixels. With these and the widths below, every column but the note and who added the record fits beside the open
// sidebar at 1440 (1,184 px of room), the pencil of an editor's column included.
const noteWidth = 280
const addedWidth = 180
const editWidth = 48
/** The page's room in which every column fits: the columns (1,318) and the page's two gutters and frame. */
const wholeTable = 1392

const tableOptions = {
  columns: {
    name: { variant: "text" },
    code: { variant: "text" },
    quantity: { variant: "number" },
    unit: { variant: "select" },
    price: { variant: "number" },
    date: {},
    note: { variant: "text", enableSorting: false },
    createdAt: {},
    edit: { enableSorting: false }
  },
  defaultPageSize: 20,
  pageSizeOptions: recordPageSizes,
  // The one search box: its words are in the address as `search`, like the filters.
  enableGlobalFilter: true
} as const
// The order the server gives when it is asked for none, said out loud so the Code heading shows it.
const recordsTable = createDataTableConfig({ ...tableOptions, defaultSorting: [{ id: "code", desc: false }] })
// While searching, no order chosen means best matches first: no heading claims an order the rows do not have.
const searchedTable = createDataTableConfig({ ...tableOptions, defaultSorting: [] })

// The list filter used all day sits in the toolbar, after the search box. Every column that can be filtered, with
// every comparison and "all of" or "any of", is in the Filter menu beside it: a search in one column (only the name,
// only the code) is a text filter there.
const quickFilters = ["unit"] as const

const col = createColumnHelper<DataTableFeatures, StoredRecord>()

// What the table assistant may use of this table: each column's heading, what it holds, and, for the list column,
// the values the organization has. The comparisons are the ones the server answers for that kind of column.
const catalogColumn = (
  id: string,
  label: string,
  type: CatalogColumn["type"] | null,
  options: { readonly sortable?: boolean; readonly hideable?: boolean; readonly values?: ReadonlyArray<string> } = {}
): CatalogColumn => ({
  id,
  label,
  type: type ?? "text",
  sortable: options.sortable ?? true,
  hideable: options.hideable ?? true,
  operators: type === null ? [] : operatorsFor[type],
  values: options.values ?? []
})
const recordsCatalog = (
  facets: { readonly unit: ReadonlyArray<{ readonly value: string }> } | undefined
): ColumnCatalog => [
  catalogColumn("name", "Name", "text", { hideable: false }),
  catalogColumn("code", "Code", "text"),
  catalogColumn("quantity", "Quantity", "number"),
  catalogColumn("unit", "Unit", "select", { values: (facets?.unit ?? []).map((entry) => entry.value).slice(0, 100) }),
  catalogColumn("price", "Price", "number"),
  catalogColumn("date", "Date", null),
  catalogColumn("note", "Note", "text", { sortable: false }),
  catalogColumn("createdAt", "Added", null)
]

const skeletonColumns = [
  { id: "name", label: "Name", width: 240 },
  { id: "code", label: "Code", width: 150 },
  { id: "quantity", label: "Quantity", width: 110 },
  { id: "unit", label: "Unit", width: 100 },
  { id: "price", label: "Price", width: 112 },
  { id: "date", label: "Date", width: 116 },
  { id: "note", label: "Note" },
  { id: "added", label: "Added", width: 180 }
]

const none: ReadonlyArray<StoredRecord> = []

/**
 * The records the organization has now, a page at a time. The server sorts and filters them (one question in the
 * address, one answer with a page of rows and the page count), so a long list is never sent whole to be sorted
 * here. Records are created by confirming an import.
 */
export function RecordsPage() {
  const narrow = useIsNarrow()
  const { actor } = useActor()
  const canImport = actor !== undefined && hasRole(actor.role, "editor")
  const { params } = useLocation()
  // The table writes its state into the address and the question for the server is read from the same address,
  // so the two cannot disagree.
  const address = params.toString()
  const searching = (params.get(recordsTable.urlKeys.search) ?? "").trim() !== ""
  const config = searching ? searchedTable : recordsTable
  const query = useMemo(() => config.parse(address), [config, address])
  const page = useQuery({
    queryKey: queryKeys.recordsPage({ ...query, search: query.globalFilter }),
    queryFn: () =>
      call((api) =>
        api.records.page({
          query: {
            page: query.page,
            perPage: query.perPage,
            sort: query.sorting,
            filters: query.filters,
            joinOperator: query.joinOperator,
            search: query.globalFilter
          }
        })
      ),
    // The rows on screen stay while the next page or the next filter is fetched: nothing blinks or jumps.
    placeholderData: keepPreviousData
  })
  const facets = useQuery({ queryKey: queryKeys.recordFacets, queryFn: () => call((api) => api.records.facets()) })

  // An address somebody typed or kept from before: a page size that is not offered goes back to the usual one,
  // and a page past the last goes to the last, instead of "Page 999 of 8" over an empty table.
  const pageCount = page.isPlaceholderData ? undefined : page.data?.pageCount
  useEffect(() => {
    const next = new URLSearchParams(window.location.search)
    const before = next.toString()
    if (!recordPageSizes.some((size) => size === query.perPage)) next.delete("perPage")
    if (pageCount !== undefined && query.page > Math.max(1, pageCount)) {
      if (pageCount <= 1) next.delete("page")
      else next.set("page", `${pageCount}`)
    }
    const after = next.toString()
    if (after !== before) navigate(`${window.location.pathname}${after === "" ? "" : `?${after}`}`, { replace: true })
  }, [query.perPage, query.page, pageCount])

  const found = facets.data
  const columns = useMemo(() => {
    // An editor can change a record, from the pencil at the end of its row. A changed record stays if the import
    // that created it is taken back.
    const edit = canImport
      ? [
          col.display({
            id: "edit",
            header: () => <span className="sr-only">Edit</span>,
            cell: ({ row }) => <RecordEditor record={row.original} trigger="icon" />,
            meta: { label: "Edit" },
            enableHiding: false,
            size: editWidth
          })
        ]
      : []
    const dollarsOf = (cents: number | null | undefined, round: (value: number) => number) =>
      cents === null || cents === undefined ? undefined : round(cents / 100)
    return col.columns([
      col.accessor("name", {
        id: "name",
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        // A long name ends in an ellipsis, with the whole name on hover, instead of being cut by the next column.
        cell: ({ row }) => (
          <span className="block truncate font-semibold" title={row.original.name}>
            {row.original.name}
          </span>
        ),
        meta: { label: "Name" },
        enableHiding: false,
        size: 240
      }),
      col.accessor("code", {
        id: "code",
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <Code>{row.original.code}</Code>,
        meta: { label: "Code" },
        size: 150
      }),
      col.accessor("quantity", {
        id: "quantity",
        header: ({ column }) => <DataTableColumnHeader column={column} className="justify-end" />,
        cell: ({ row }) => <div className="text-right tabular-nums">{amount.format(row.original.quantity)}</div>,
        meta: {
          label: "Quantity",
          ...(found?.quantity.min === null || found?.quantity.min === undefined
            ? {}
            : { min: Math.floor(found.quantity.min), max: Math.ceil(found.quantity.max ?? found.quantity.min) })
        },
        size: 110
      }),
      col.accessor("unit", {
        id: "unit",
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        meta: {
          label: "Unit",
          options: (found?.unit ?? []).map((entry) => ({ label: entry.value, value: entry.value, count: entry.count }))
        },
        size: 100
      }),
      col.accessor((record) => record.priceCents, {
        id: "price",
        header: ({ column }) => <DataTableColumnHeader column={column} className="justify-end" />,
        cell: ({ row }) => <div className="text-right tabular-nums">{money(row.original.priceCents)}</div>,
        // A range in whole dollars, wide enough to hold the lowest and the highest price there is.
        meta: {
          label: "Price",
          ...(found?.price.min === null || found?.price.min === undefined
            ? {}
            : {
                min: dollarsOf(found.price.min, Math.floor) ?? 0,
                max: dollarsOf(found.price.max, Math.ceil) ?? 0
              })
        },
        size: 112
      }),
      col.accessor("date", {
        id: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => <span className="tabular-nums">{row.original.date}</span>,
        meta: { label: "Date" },
        size: 116
      }),
      col.accessor("note", {
        id: "note",
        header: "Note",
        cell: ({ row }) => (
          <span className="block max-w-80 truncate" title={row.original.note ?? undefined}>
            {row.original.note ?? <NotSet />}
          </span>
        ),
        meta: { label: "Note" },
        size: noteWidth
      }),
      col.accessor("createdAt", {
        id: "createdAt",
        header: ({ column }) => <DataTableColumnHeader column={column} />,
        cell: ({ row }) => (
          <span title={`${when(row.original.createdAt)} · ${row.original.createdBy}`}>
            {day(row.original.createdAt)} · {row.original.createdBy}
          </span>
        ),
        meta: { label: "Added" },
        size: addedWidth
      }),
      ...edit
    ])
  }, [found, canImport])

  const rows = page.data?.data ?? none
  // The columns shown at first are the ones the page has room for, so the table opens without a sideways scroll:
  // the long note steps aside first, then who added the record and when. "View" brings either back.
  // On a phone the rows are cards, one line a value: there is room for all of them.
  const [fits] = useState(() => {
    const room = contentWidth()
    return narrow
      ? { note: true, createdAt: true }
      : { note: room >= wholeTable, createdAt: room >= wholeTable - noteWidth }
  })
  // Columns the assistant hid or showed come back after a refresh; the address keeps the sort and the filters.
  const [kept] = useState(() => keptVisibility("Records", actor?.organizationId, actor?.id))
  const catalog = useMemo(() => recordsCatalog(found), [found])
  const { table } = useDataTable({
    data: rows as Array<StoredRecord>,
    columns,
    config,
    pageCount: page.data?.pageCount ?? 0,
    urlState: true,
    initialState: { columnVisibility: { ...fits, ...kept } },
    // Records are read here, never acted on in bulk: no row can be selected.
    enableRowSelection: false,
    getRowId: (record) => record.id
  })

  const total = page.data?.total
  const all = found?.total
  const searched = query.globalFilter
  const leftOut = wordsLeftOut(searched)
  // While searching with no order chosen, the line says how the rows are ordered: no heading shows it.
  const order = searching && query.sorting.length === 0 ? ", best matches first" : ""
  const counted =
    all !== undefined && total !== undefined && total !== all
      ? `${whole.format(total)} of ${whole.format(all)} records`
      : `${whole.format(total ?? 0)} ${total === 1 ? "record" : "records"}`
  const line =
    total === undefined
      ? page.error === null
        ? ("loading" as const)
        : undefined
      : `${counted}${total > 0 ? order : ""}${leftOut > 0 ? `; searched by the first ${maxSearchWords} words` : ""}`

  const clearSearch = () => table.setGlobalFilter("")
  const filtered = query.filters.length > 0
  // The table stays with its header; one row says what found nothing and offers the way back.
  const empty = searching ? (
    <span>
      No records match “{searched}”{filtered ? " with these filters" : ""}.{" "}
      <Button variant="link" size="sm" onClick={clearSearch}>
        Clear the search
      </Button>
    </span>
  ) : (
    "No records match these filters."
  )
  const toolbar = (
    <DataTableToolbar
      table={table}
      quick={quickFilters}
      search={
        <TableSearch
          value={searched}
          onSearch={(text) => table.setGlobalFilter(text)}
          placeholder="Search records"
          working={page.isFetching && page.isPlaceholderData}
          maxLength={maxSearch}
          shortcutHint={!narrow}
          className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
        />
      }
    >
      <TableMenus table={table} />
      <TableAssistant
        table={table}
        name="Records"
        columns={catalog}
        searchable
        opened={{ sorting: [], filters: [], visibility: fits, search: "" }}
      />
    </DataTableToolbar>
  )

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Records"
        line={line}
        // A viewer cannot import: the button would lead to a screen that says so.
        {...(canImport ? { actions: <Button onClick={() => navigate("/")}>Import a file</Button> } : {})}
      />
      {page.error !== null ? (
        <div className="px-4 sm:px-9">
          <Alert variant="destructive">
            <AlertTitle>The records could not be loaded</AlertTitle>
            <AlertDescription>
              {sayError(page.error).sentence}
              <Button variant="outline" size="sm" onClick={() => void page.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : page.data === undefined ? (
        <TableSkeleton caption="Records" columns={skeletonColumns} />
      ) : all === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-9">
          {canImport ? "No records yet. Import a file to create them." : "No records yet. An editor imports them."}
        </p>
      ) : narrow ? (
        // As narrow as a phone: the same page of rows as cards, with the table's own search and filters above and
        // its paging under them, so nothing is wider than the screen. Cards have no headings to sort by, so on a
        // phone the Sort menu is the way to order them.
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="px-3 pb-2">{toolbar}</div>
          <DataTableCards
            table={table}
            label="Records"
            empty={empty}
            blank={(columnId, record) => columnId === "note" && record.note === null}
            hide={["edit"]}
            {...(canImport
              ? { actions: (record: StoredRecord) => <RecordEditor record={record} trigger="button" /> }
              : {})}
          />
          <div className="px-4 py-2">
            <DataTablePagination table={table} />
          </div>
        </div>
      ) : (
        // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
          <DataTable table={table} stickyHeader aria-label="Records" className="min-h-0 flex-1" empty={empty}>
            {toolbar}
          </DataTable>
        </div>
      )}
    </div>
  )
}
