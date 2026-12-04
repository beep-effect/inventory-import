/**
 * Today's data table frame (`data-table.tsx`), carried over the table's own query and view: the toolbar above, a
 * bordered region that scrolls inside the page with its heading row held at the top, fixed column widths, and one row
 * that says why there are none. The classes are today's; the rows, the pins, the paging and the selection are not
 * here (step C adds the pins and the phone's cards; the page footer is the one removal).
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Num from "effect/Number"

import { cn } from "cn"
import type * as React from "react"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

/**
 * A shown column's place in the frame: its id and its width in pixels.
 *
 * @category models
 */
export type FrameColumn = readonly [id: string, width: number]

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

// A cell's width, as today's frame sets it through the column's size.
const widthStyle = (width: number): React.CSSProperties => ({ position: "relative", width: `${width}px` })

/**
 * The frame: the toolbar, then the table in its bordered, scrolling region, its heading row held at the top.
 *
 * @category components
 */
export const DataTable = (props: DataTableProps) => (
  <div data-slot="data-table" className={cn("flex w-full flex-col gap-2.5 overflow-auto", props.className)}>
    {props.toolbar}
    <div className="isolate rounded-md border min-h-0 scroll-pt-10 overflow-auto [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&>[data-slot=table-container]]:overflow-visible">
      <Table
        className="table-fixed"
        aria-label={props.label}
        style={{ minWidth: `${A.reduce(props.columns, 0, (sum, [, width]) => Num.sum(sum, width))}px` }}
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
  readonly width: number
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
    className="overflow-hidden has-[>[data-slot=dropdown-menu-trigger]]:p-0"
    style={widthStyle(props.width)}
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
  readonly width: number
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
    className={cn("overflow-hidden", props.refused && "bg-danger text-danger-foreground")}
    style={widthStyle(props.width)}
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
