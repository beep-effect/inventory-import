/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 1), and its native Map to Effect's
 * collections (collections:check, 2026-11-29); no longer as its registry has it.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import type { ColumnDef, RowData } from "@tanstack/react-table"
import { createColumnHelper } from "@tanstack/react-table"
import type * as React from "react"

// Local change: the kit's content width is an atoms file and is read by its kind (goals/ui-grammar, step 8).
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import { DataTableCards } from "@inventory/ui/components/data-table/data-table-cards"
import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"
import type { DataTableColumnConfig } from "@inventory/ui/components/data-table/data-table-types"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

/*
 * Local addition: a list of records the page already holds, as tablecn's data table. Every column can be sorted
 * from its heading when it gives a `sort` value, the rows come a page at a time, the first column stays in view when
 * the table scrolls sideways, and on a page as narrow as a phone the same table is a list of cards with the same
 * paging. For a list the server pages, sorts and filters (the Items page), build the table with `useDataTable` in
 * server mode instead; its cards are `DataTableCards`.
 */

/**
 * One column of a record table. The first column is the record's name: the card's heading on a phone.
 *
 * @category models
 */
export type RecordColumn<Row> = {
  id: string
  label: string
  /** Pixels. Leave it out on one column to give it the space that is left. */
  width?: number
  align?: "right"
  cell: (row: Row) => React.ReactNode
  /** Shown on hover. Left out, a cell that is plain text shows its own text: the column may be too narrow for it. */
  title?: (row: Row) => string
  /** True when this row has nothing in this column: a phone card then leaves the line out. */
  blank?: (row: Row) => boolean
  /** What the column sorts by. Left out, the heading is a plain label. */
  sort?: (row: Row) => string | number
}

const pageSizes = [25, 50, 100, 200] as const

// The page's gutters on a desk (sm:px-9) and the frame's border: what the table's columns cannot use of the page.
const chrome = 36 * 2 + 2
// The least a column without a width gets when the others take the room: a sentence still shows a few words.
const leastFlexible = 160

// One config per shape of the columns (their ids, and which of them sort): the same shape gives the same config.
const configs = MutableHashMap.empty<string, ReturnType<typeof configOf>>()

function configOf(shape: string) {
  return createDataTableConfig({
    columns: R.fromEntries(
      A.map(Str.split(shape, "|"), (entry): [string, DataTableColumnConfig] => {
        const [id = "", sorts] = Str.split(entry, ":")
        return [id, sorts === undefined ? { enableSorting: false } : {}]
      })
    ),
    defaultPageSize: pageSizes[1],
    pageSizeOptions: pageSizes,
    enableGlobalFilter: false
  })
}

function configFor(shape: string) {
  const kept = O.getOrUndefined(MutableHashMap.get(configs, shape))
  if (kept !== undefined) return kept
  const made = configOf(shape)
  MutableHashMap.set(configs, shape, made)
  return made
}

// The table's columns for one array of record columns, kept while the room for the flexible column is the same.
const made = new WeakMap<object, { readonly flexible: number; readonly columns: unknown }>()

const tableColumnsOf: {
  (
    flexible: number
  ): <Row extends RowData>(
    columns: ReadonlyArray<RecordColumn<Row>>
  ) => Array<ColumnDef<DataTableFeatures, Row, unknown>>
  <Row extends RowData>(
    columns: ReadonlyArray<RecordColumn<Row>>,
    flexible: number
  ): Array<ColumnDef<DataTableFeatures, Row, unknown>>
} = dual(
  2,
  <Row extends RowData>(
    columns: ReadonlyArray<RecordColumn<Row>>,
    flexible: number
  ): Array<ColumnDef<DataTableFeatures, Row, unknown>> => {
    const kept = made.get(columns)
    if (kept !== undefined && kept.flexible === flexible) {
      return kept.columns as Array<ColumnDef<DataTableFeatures, Row, unknown>>
    }
    const col = createColumnHelper<DataTableFeatures, Row>()
    const next = col.columns(
      A.map(columns, (column) =>
        col.accessor(
          (row) => {
            // The column's own sort-key reader, read by name: `column.sort(…)` reads as a list's sort to ID-3.
            const sortKeyOf = column.sort
            return sortKeyOf?.(row) ?? ""
          },
          {
            id: column.id,
            header: ({ column: header }) => (
              <DataTableColumnHeader column={header} className={column.align === "right" ? "justify-end" : undefined} />
            ),
            cell: ({ row }) => {
              const content = column.cell(row.original)
              const hover = column.title?.(row.original) ?? (typeof content === "string" ? content : undefined)
              // The record's name, first, in semibold; numbers at the right in tabular figures.
              const face =
                column.align === "right"
                  ? "block truncate text-right tabular-nums"
                  : column.id === columns[0]?.id
                    ? "block truncate font-semibold"
                    : "block truncate"
              return (
                <span className={face} title={hover}>
                  {content}
                </span>
              )
            },
            meta: { label: column.label },
            enableHiding: false,
            size: column.width ?? flexible
          }
        )
      )
    )
    made.set(columns, { flexible, columns: next })
    return next
  }
)

/**
 * Read records using the supplied columns and row presentation.
 *
 * @category constructors
 */
export function RecordsTable<Row extends RowData>(props: {
  /** What the table holds, for the scroll region and the screen reader ("Items in the system"). */
  caption: string
  columns: ReadonlyArray<RecordColumn<Row>>
  rows: ReadonlyArray<Row>
  rowKey: (row: Row) => string
  /** Shown in place of rows when there are none. */
  empty: React.ReactNode
}) {
  const narrow = useAtomValue(isNarrow)
  const room = useAtomValue(contentWidth)
  const { columns } = props
  // The column without a width takes the room the others leave, as a table's free column does, never less than
  // `leastFlexible`: only then does the table scroll sideways inside its frame.
  const fixed = A.reduce(columns, 0, (total, column) => total + (column.width ?? 0))
  const flexible = Math.max(leastFlexible, room - chrome - fixed)
  // The table's config follows the columns' ids and which of them sort, not the array itself: a page that builds its
  // columns on every render (their cells close over its state) keeps its sorting and its page.
  const shape = A.join(
    A.map(columns, (column) => `${column.id}${column.sort === undefined ? "" : ":sort"}`),
    "|"
  )
  const config = configFor(shape)
  const tableColumns = tableColumnsOf(columns, flexible)
  const first = columns[0]?.id
  const { table } = useDataTable({
    mode: "client",
    data: props.rows as Array<Row>,
    columns: tableColumns,
    config,
    getRowId: props.rowKey,
    enableRowSelection: false,
    initialState: { columnPinning: { start: first === undefined ? [] : [first], end: [] } }
  })

  if (narrow) {
    const blanks = MutableHashMap.fromIterable(A.map(columns, (column) => Tuple.make(column.id, column.blank)))
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DataTableCards
          table={table}
          label={props.caption}
          empty={props.empty}
          blank={dual(2, (columnId: string, row: Row): boolean =>
            O.exists(MutableHashMap.get(blanks, columnId), (blank) => blank?.(row) === true)
          )}
        />
        {props.rows.length > pageSizes[0] ? (
          <div className="px-4 py-2">
            <DataTablePagination table={table} />
          </div>
        ) : null}
      </div>
    )
  }
  // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
      <DataTable
        table={table}
        stickyHeader
        aria-label={props.caption}
        className="min-h-0 flex-1"
        empty={props.empty}
        withPagination={props.rows.length > pageSizes[0]}
      />
    </div>
  )
}
