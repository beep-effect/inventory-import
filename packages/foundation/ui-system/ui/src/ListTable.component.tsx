/**
 * A list the page already holds whole (the activity, the people), on the same data table as the Items page: sortable
 * headings, the column toggle, the one search box and the quick filters. The Items page asks the server for each
 * page; these lists are small, so the table sorts, filters, searches and pages them here, with its own row models.
 * A list that is the page keeps its search, order, filters and page in the address (`urlState`), as Items does, so a
 * refresh shows the same rows; on a phone its cards are ordered from the Sort menu, having no headings to sort by.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import type * as Atom from "effect/reactivity/Atom"

import type { ColumnDef, RowData } from "@tanstack/react-table"
import type * as React from "react"

import { unsafeAssert } from "@beep/unsafe-assert"

import { isNarrow } from "./ContentWidth.atoms.ts"
import { everyWord } from "./ListSearch.rules.ts"
import { ListScope } from "./ListTable.atoms.ts"
import { maxSearch, pageSizes } from "./ListTable.data.ts"
import type { ListColumn, ListDrawing, ListInput } from "./ListTable.runtime.ts"
import { ListTableCell, ListTableCellHeader } from "./ListTableCell.component.tsx"
import { screenParts } from "./ScreenParts.data.ts"
import { TableSearch } from "./TableSearch.component.tsx"
import { Button } from "./components/button.tsx"
import { DataTableCards } from "./components/data-table/data-table-cards.tsx"
import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"
import { DataTablePagination } from "./components/data-table/data-table-pagination.tsx"
import { DataTableSortMenu } from "./components/data-table/data-table-sort-menu.tsx"
import { DataTableToolbar } from "./components/data-table/data-table-toolbar.tsx"
import { DataTable } from "./components/data-table/data-table.tsx"
import { useDataTable } from "./hooks/use-data-table.ts"

export type {
  /**
   * The column definition shared by the records list and its table runtime.
   *
   * @category models
   */
  ListColumn
} from "./ListTable.runtime.ts"

type ListTableProps<Row extends RowData> = {
  /** What the table holds, for the scroll region and the screen reader ("People in the organization"). */
  readonly caption: string
  /**
   * The columns and the rows, as atoms: the table's own columns and its quick filters follow them, and a page whose
   * rows change hands over no new props.
   */
  readonly columns: Atom.Atom<ReadonlyArray<ListColumn<Row>>>
  readonly rows: Atom.Atom<ReadonlyArray<Row>>
  readonly rowKey: (row: Row) => string
  /** Shown in place of rows when the list has none at all. */
  readonly empty: React.ReactNode
  /** The search box's label and placeholder ("Search people"). */
  readonly searchLabel: string
  /** The widest the table's column of the page can be, in pixels, when it sits in a narrow column of its own. */
  readonly maxWidth?: number
  /** The rows shown are being asked for again (a return to the page, a change being saved): the search box says so. */
  readonly updating?: boolean
  /**
   * Keep search, order, filters and page in the address so a refresh or copied link shows the same rows.
   * Pass a list name when several lists share one route, so their query parameters stay independent.
   */
  readonly urlState?: boolean | string
}

/** How the list's runtime draws a column's heading and its cells: the held list's own cell components. */
const drawing: ListDrawing = {
  header: (props) => <ListTableCellHeader {...props} />,
  cell: (props) => <ListTableCell {...props} />
}

/**
 * A list the page already holds, as a data table the person sorts from its headings, searches, filters by the
 * values a column has, and narrows to the columns they want; on a page as narrow as a phone, the same rows as cards.
 *
 * @category constructors
 */
export function ListTable<Row extends RowData>({ maxWidth = Number.POSITIVE_INFINITY, ...props }: ListTableProps<Row>) {
  return (
    // One scope serves every kind of row: inside it a row is whatever the columns read.
    <ListScope.Provider
      value={unsafeAssert<ListInput<RowData>>(
        {
          columns: props.columns,
          rows: props.rows,
          maxWidth,
          draw: drawing,
          ...(P.isString(props.urlState) ? { addressId: props.urlState } : {})
        },
        "This scope is paired with ListBody<Row>; ScopedAtom cannot preserve a component generic across its context."
      )}
    >
      <ListBody {...props} />
    </ListScope.Provider>
  )
}

/** The list's table built from its scope: the page's width, the columns, the rows and the data table over them. */
function useListTable<Row extends RowData>(props: ListTableProps<Row>) {
  const narrow = useAtomValue(isNarrow)
  const list = useAtomValue(ListScope.use())
  const columns = useAtomValue(props.columns)
  const rows = useAtomValue(props.rows)
  const config = useAtomValue(list.config)
  const tableColumns = unsafeAssert<Array<ColumnDef<DataTableFeatures, Row, unknown>>>(
    useAtomValue(list.tableColumns),
    "ListScope was created from this ListTable<Row> columns; React context erases the shared row generic."
  )
  const pinnedStart = A.map(A.take(columns, 1), (column) => column.id)
  const ends = A.map(
    A.filter(columns, (column) => column.end === true),
    (column) => column.id
  )
  const { table } = useDataTable({
    mode: "client",
    data: A.fromIterable(rows),
    columns: tableColumns,
    config,
    getRowId: props.rowKey,
    globalFilterFn: everyWord<Row>,
    enableRowSelection: false,
    urlState: props.urlState === true || P.isString(props.urlState),
    initialState: { columnPinning: { start: pinnedStart, end: ends } }
  })
  return { narrow, columns, rows, table }
}

function ListBody<Row extends RowData>(props: ListTableProps<Row>) {
  const { narrow, columns, rows, table } = useListTable(props)
  const hasRows = !A.isReadonlyArrayEmpty(rows)
  // A list with rows that a search or a filter emptied keeps its table; one row says so and offers the way back.
  const empty = hasRows ? <NothingMatches table={table} /> : props.empty
  const paged = rows.length > pageSizes[0]
  const toolbar = hasRows ? (
    <ListToolbar
      table={table}
      columns={columns}
      narrow={narrow}
      searchLabel={props.searchLabel}
      updating={props.updating === true}
    />
  ) : null

  if (narrow) {
    return (
      <ListCards
        table={table}
        columns={columns}
        caption={props.caption}
        empty={empty}
        paged={paged}
        hasRows={hasRows}
        toolbar={toolbar}
      />
    )
  }
  // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
  return (
    <div className={screenParts.ListBody.className}>
      <DataTable
        table={table}
        stickyHeader
        aria-label={props.caption}
        className="min-h-0 flex-1"
        empty={empty}
        withPagination={paged}
      >
        {toolbar}
      </DataTable>
    </div>
  )
}

/** The list's table, as the body's parts receive it. */
type ListTableOf<Row extends RowData> = ReturnType<typeof useDataTable<Row>>["table"]

/** The one row of a list whose rows a search or a filter emptied: what matched nothing, and Show all. */
function NothingMatches<Row extends RowData>(props: { readonly table: ListTableOf<Row> }) {
  const { table } = props
  const searched = P.isString(table.state.globalFilter) ? table.state.globalFilter : ""
  const showAll = () => {
    table.resetColumnFilters(true)
    table.resetGlobalFilter(true)
  }
  return (
    <span>
      Nothing matches {Str.isEmpty(searched) ? "these filters" : `“${searched}”`}.{" "}
      <Button variant="link" size="sm" onClick={showAll}>
        Show all
      </Button>
    </span>
  )
}

/** The toolbar over a list with rows: its quick filters, the search box and, on a phone, the Sort menu. */
function ListToolbar<Row extends RowData>(props: {
  readonly table: ListTableOf<Row>
  readonly columns: ReadonlyArray<ListColumn<Row>>
  readonly narrow: boolean
  readonly searchLabel: string
  readonly updating: boolean
}) {
  const { table, narrow } = props
  return (
    <DataTableToolbar
      table={table}
      quick={A.map(
        A.filter(props.columns, (column) => column.facet === true),
        (column) => column.id
      )}
      search={
        <TableSearch
          table={table}
          placeholder={props.searchLabel}
          working={props.updating}
          maxLength={maxSearch}
          shortcutHint={!narrow}
          className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
        />
      }
    >
      {/* Cards have no headings to sort by: on a phone the Sort menu orders them, as on Items. */}
      {narrow ? <DataTableSortMenu table={table} align="end" /> : null}
    </DataTableToolbar>
  )
}

/** The list on a phone: the toolbar over the rows as cards, and the pages under them when there is more than one. */
function ListCards<Row extends RowData>(props: {
  readonly table: ListTableOf<Row>
  readonly columns: ReadonlyArray<ListColumn<Row>>
  readonly caption: string
  readonly empty: React.ReactNode
  readonly paged: boolean
  readonly hasRows: boolean
  readonly toolbar: React.ReactNode
}) {
  const { table } = props
  const blanks = R.fromEntries(A.map(props.columns, (column) => [column.id, column.blank]))
  return (
    <div className={screenParts.ListCards.className}>
      {props.hasRows ? <div className="px-3 pb-2">{props.toolbar}</div> : null}
      <DataTableCards
        table={table}
        label={props.caption}
        empty={props.empty}
        blank={dual(2, (columnId: string, row: Row): boolean =>
          O.exists(
            R.get(blanks, columnId),
            (blank) => P.isNotNullish(blank) && Reflect.apply(blank, blanks, [row]) === true
          )
        )}
      />
      {props.paged ? (
        <div className="px-4 py-2">
          <DataTablePagination table={table} />
        </div>
      ) : null}
    </div>
  )
}
