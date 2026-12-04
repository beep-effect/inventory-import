/**
 * Today's data table frame (`data-table.tsx`), carried over the table's own query and view: the toolbar above, a
 * bordered region that scrolls inside the page with its heading row held at the top, fixed column widths, and one row
 * that says why there are none, and the columns held at the start or the end as it scrolls sideways (sticky over the
 * background, the row's hover colour mixed in, no edge shadow). The classes are today's; the paging and the selection
 * are not here (the page footer is the one removal, and no list today selects rows).
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Num from "effect/Number"

import { cn } from "cn"
import type * as React from "react"

import { useDirection } from "@inventory/ui/components/direction"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

import { ColumnPin } from "../table/TableView.ts"

/**
 * A shown column's place in the frame: its id, its width in pixels, where it is held and how far from that edge it
 * sticks (`shownLayout`).
 *
 * @category models
 */
export interface FrameColumn {
  readonly id: string
  readonly width: number
  readonly pin: ColumnPin
  readonly offset: number
}

/**
 * What {@link DataTable} takes.
 *
 * @category models
 */
export interface DataTableProps {
  /** What the table holds, for the screen reader ("Items"). */
  readonly label: string
  readonly toolbar: React.ReactNode
  readonly columns: ReadonlyArray<FrameColumn>
  /** One {@link DataTableHead} for each column, in order. */
  readonly head: React.ReactNode
  /** The rows, or {@link DataTableEmpty}. */
  readonly children: React.ReactNode
  readonly className?: string
}

// A cell's place, as today's `getColumnPinningStyle` sets it: sticky at its offset with z-index 20 when held, else
// relative; its width the column's.
const placeStyle = (column: FrameColumn): React.CSSProperties =>
  ColumnPin.match(column.pin, {
    Start: (): React.CSSProperties => ({
      insetInlineStart: `${column.offset}px`,
      position: "sticky",
      width: `${column.width}px`,
      zIndex: 20
    }),
    End: (): React.CSSProperties => ({
      insetInlineEnd: `${column.offset}px`,
      position: "sticky",
      width: `${column.width}px`,
      zIndex: 20
    }),
    None: (): React.CSSProperties => ({ position: "relative", width: `${column.width}px` })
  })

const heldClass =
  "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-data-[state=selected]/row:bg-muted"

// Today's `getCellClassName`: a held cell keeps the row's background under it, the hover colour mixed in.
const placeClass = (column: FrameColumn): string =>
  ColumnPin.match(column.pin, { Start: () => heldClass, End: () => heldClass, None: () => "overflow-hidden" })

// How wide the held columns are at each edge.
const heldWidth = (columns: ReadonlyArray<FrameColumn>, pin: ColumnPin): number =>
  A.reduce(
    A.filter(columns, (column) => column.pin === pin),
    0,
    (sum, column) => Num.sum(sum, column.width)
  )

/**
 * The scrolling region's inline padding: the held columns' widths at each edge, as today's `scroll-pt-10` keeps the
 * held heading row clear. A cell the browser scrolls into view (a heading's menu reached with Tab, a focused cell) is
 * brought to the held columns' inner edge, never left under them.
 *
 * @category rules
 */
export const scrollPadding = (columns: ReadonlyArray<FrameColumn>): React.CSSProperties => ({
  scrollPaddingInlineStart: `${heldWidth(columns, "Start")}px`,
  scrollPaddingInlineEnd: `${heldWidth(columns, "End")}px`
})

/**
 * The frame: the toolbar, then the table in its bordered, scrolling region, its heading row held at the top.
 *
 * @category components
 */
export const DataTable = (props: DataTableProps) => (
  <div data-slot="data-table" dir={useDirection()} className={cn("flex w-full flex-col gap-2.5 overflow-auto", props.className)}>
    {props.toolbar}
    <div className="isolate rounded-md border min-h-0 scroll-pt-10 overflow-auto [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&>[data-slot=table-container]]:overflow-visible"
      style={scrollPadding(props.columns)}
    >
      <Table
        className="table-fixed"
        aria-label={props.label}
        style={{ minWidth: `${A.reduce(props.columns, 0, (sum, column) => Num.sum(sum, column.width))}px` }}
      >
        <TableHeader className="sticky top-0 z-30 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
          <TableRow className="group/row">{props.head}</TableRow>
        </TableHeader>
        <TableBody>{props.children}</TableBody>
      </Table>
    </div>
  </div>
)

/**
 * What {@link DataTableHead} takes.
 *
 * @category models
 */
export interface DataTableHeadProps {
  readonly column: FrameColumn
  /** How the rows are sorted by this column, when it is the sort's first key (today's `getAriaSort`). */
  readonly sort: "ascending" | "descending" | undefined
  readonly children: React.ReactNode
}

/**
 * One heading cell; a heading that is a sort menu fills it, as today's does.
 *
 * @category components
 */
export const DataTableHead = (props: DataTableHeadProps) => (
  <TableHead
    aria-sort={props.sort}
    className={cn(placeClass(props.column), "has-[>[data-slot=dropdown-menu-trigger]]:p-0")}
    style={placeStyle(props.column)}
  >
    {props.children}
  </TableHead>
)

/**
 * What {@link DataTableRow} takes.
 *
 * @category models
 */
export interface DataTableRowProps {
  readonly children: React.ReactNode
}

/**
 * One row of cells.
 *
 * @category components
 */
export const DataTableRow = (props: DataTableRowProps) => <TableRow className="group/row">{props.children}</TableRow>

/**
 * What {@link DataTableCell} takes.
 *
 * @category models
 */
export interface DataTableCellProps {
  readonly column: FrameColumn
  /** A refused or a missing required value: the cell is tinted red (the experiment's own; today's has none). */
  readonly refused: boolean
  readonly children: React.ReactNode
}

/**
 * One body cell.
 *
 * @category components
 */
export const DataTableCell = (props: DataTableCellProps) => (
  <TableCell
    className={cn(placeClass(props.column), props.refused && "bg-danger text-danger-foreground")}
    style={placeStyle(props.column)}
  >
    {props.children}
  </TableCell>
)

/**
 * What {@link DataTableEmpty} takes.
 *
 * @category models
 */
export interface DataTableEmptyProps {
  readonly columns: number
  readonly children: React.ReactNode
}

/**
 * The one row that says why there are no rows, across every column.
 *
 * @category components
 */
export const DataTableEmpty = (props: DataTableEmptyProps) => (
  <TableRow>
    <TableCell colSpan={Num.max(props.columns, 1)} className="h-24 text-center whitespace-normal">
      {props.children}
    </TableCell>
  </TableRow>
)
