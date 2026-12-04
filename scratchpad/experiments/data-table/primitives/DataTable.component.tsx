/**
 * Today's data table frame (`data-table.tsx`), carried over the table's own query and view: the toolbar above, a
 * bordered region that scrolls inside the page with its heading row held at the top, fixed column widths, and one row
 * that says why there are none, and the columns held at the start or the end as it scrolls sideways (sticky over the
 * background, the row's hover colour mixed in, no edge shadow). The classes are today's; the paging and the selection
 * are not here (the page footer is the one removal, and no list today selects rows). Added: a second heading row held
 * with the headings (the coverage line), the totals row held at the foot of the region over a hairline, and a group's
 * row: its button in the first column, indented a step a level, its subtotals under the other columns; and a handle on
 * a heading's trailing edge that sizes its column, drawn only while hovered, focused or dragged.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from "@inventory/ui/components/table"

import { ColumnPin } from "../table/TableView.ts"
import { resizeSentence, widthSentence } from "./ColumnWords.rules.ts"
import { resizeKey } from "./ColumnResize.rules.ts"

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
  /** A second heading row's cells, held under the headings with them: the coverage line ({@link DataTableSubhead}). */
  readonly subhead?: React.ReactNode
  /** The rows, or {@link DataTableEmpty}. */
  readonly children: React.ReactNode
  /** The totals row's cells, held at the foot of the scrolling region ({@link DataTableFootCell}). */
  readonly foot?: React.ReactNode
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
    <div className="isolate rounded-md border min-h-0 scroll-pt-10 overflow-auto [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&:has(tfoot)]:scroll-pb-10 [&:has(tfoot_[data-lines=two])]:scroll-pb-14 [&>[data-slot=table-container]]:overflow-visible"
      style={scrollPadding(props.columns)}
    >
      <Table
        className="table-fixed"
        aria-label={props.label}
        style={{ minWidth: `${A.reduce(props.columns, 0, (sum, column) => Num.sum(sum, column.width))}px` }}
      >
        <TableHeader className="sticky top-0 z-30 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
          <TableRow className="group/row">{props.head}</TableRow>
          {props.subhead === undefined ? null : <TableRow className="hover:bg-transparent">{props.subhead}</TableRow>}
        </TableHeader>
        <TableBody>{props.children}</TableBody>
        {props.foot === undefined ? null : (
          // Held at the foot as the headings are at the top: a hairline above it, no colour of its own.
          <TableFooter className="sticky bottom-0 z-30 border-t-0 bg-background font-normal [&_td]:shadow-[inset_0_1px_0_var(--border)] [&>tr]:border-b-0">
            <TableRow className="hover:bg-transparent">{props.foot}</TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  </div>
)

/**
 * What a heading's resize handle does: the column's label and width now, the least and most it may take, and what a
 * drag, an arrow key, the end of either and a reset do. The handle measures the frame; the screen works out widths.
 *
 * @category models
 */
export interface ColumnResize {
  readonly label: string
  readonly width: number
  readonly range: readonly [number, number]
  /** A drag begins at the pointer's `x`, in a frame `frame` pixels wide inside. */
  readonly onStart: (x: number, frame: number) => void
  readonly onMove: (x: number) => void
  /** An arrow key: a step narrower (-1) or wider (1). */
  readonly onStep: (steps: -1 | 1) => void
  /** The drag or the key ended: the width is written. */
  readonly onEnd: () => void
  readonly onReset: () => void
}

const handleSlot = "column-resize-handle"
const triggerSelector = "[data-slot=dropdown-menu-trigger]"

// The frame's inner width: the table's container, as wide as the scrolling region inside its border.
const frameWidth = (from: Element): number =>
  O.getOrElse(
    O.map(O.fromNullishOr(from.closest("[data-slot=table-container]")), (container) => container.clientWidth),
    () => 0
  )

const focusIn = (cell: Element | null, selector: string): void =>
  O.match(O.fromNullishOr(cell?.querySelector<HTMLElement>(selector)), { onNone: () => undefined, onSome: (found) => found.focus() })

/**
 * A heading's resize handle: a strip on its trailing edge that is not drawn at rest, shown while hovered, focused or
 * dragged in the theme's ring colour. It is a separator named for its column ("Resize Unit cost") whose value is the
 * width ("104 pixels"); Left and Right size it a step, Enter or a double click return it to its defined width, F2 or
 * Escape go back to the heading. It is not a Tab stop: F2 on the heading's menu reaches it.
 *
 * @category components
 */
export const DataTableResizeHandle = (props: { readonly resize: ColumnResize }) => {
  const resize = props.resize
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={resizeSentence(resize.label)}
      aria-valuenow={resize.width}
      aria-valuemin={resize.range[0]}
      aria-valuemax={resize.range[1]}
      aria-valuetext={widthSentence(resize.width)}
      tabIndex={-1}
      data-slot={handleSlot}
      className="absolute inset-y-0 end-0 z-10 flex w-1.5 cursor-col-resize touch-none justify-center opacity-0 select-none after:w-0.5 after:bg-ring hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none active:opacity-100"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        resize.onStart(event.clientX, frameWidth(event.currentTarget))
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) resize.onMove(event.clientX)
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        resize.onEnd()
      }}
      onPointerCancel={resize.onEnd}
      onDoubleClick={resize.onReset}
      onKeyDown={(event) =>
        O.map(resizeKey(event.key, "Handle"), (key) => {
          event.preventDefault()
          event.stopPropagation()
          if (key === "Narrow" || key === "Widen") resize.onStep(key === "Narrow" ? -1 : 1)
          if (key === "Reset") resize.onReset()
          if (key === "Leave") focusIn(event.currentTarget.parentElement, triggerSelector)
        })
      }
      onKeyUp={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") resize.onEnd()
      }}
      onBlur={resize.onEnd}
    />
  )
}

/**
 * What {@link DataTableHead} takes.
 *
 * @category models
 */
export interface DataTableHeadProps {
  readonly column: FrameColumn
  /** How the rows are sorted by this column, when it is the sort's first key (today's `getAriaSort`). */
  readonly sort: "ascending" | "descending" | undefined
  /** The handle on its trailing edge that sizes the column; none for a column the view does not size. */
  readonly resize?: ColumnResize
  readonly children: React.ReactNode
}

/**
 * One heading cell; a heading that is a sort menu fills it, as today's does. A column that may be sized has its handle
 * on the trailing edge, and F2 on the heading's menu reaches it.
 *
 * @category components
 */
export const DataTableHead = (props: DataTableHeadProps) => (
  <TableHead
    aria-sort={props.sort}
    className={cn(placeClass(props.column), "has-[>[data-slot=dropdown-menu-trigger]]:p-0")}
    style={placeStyle(props.column)}
    {...(props.resize === undefined
      ? {}
      : {
          onKeyDown: (event: React.KeyboardEvent<HTMLTableCellElement>) => {
            if (event.target instanceof Element && event.target.matches(triggerSelector))
              O.map(resizeKey(event.key, "Heading"), () => {
                event.preventDefault()
                focusIn(event.currentTarget, `[data-slot=${handleSlot}]`)
              })
          }
        })}
  >
    {props.children}
    {props.resize === undefined ? null : <DataTableResizeHandle resize={props.resize} />}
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

/**
 * What {@link DataTableSubhead} takes.
 *
 * @category models
 */
export interface DataTableSubheadProps {
  readonly column: FrameColumn
  /** Lined up at the end, as the column's numbers are. */
  readonly end: boolean
  readonly children: React.ReactNode
}

/**
 * One cell of the second heading row: a small line in muted figures under the column's heading.
 *
 * @category components
 */
export const DataTableSubhead = (props: DataTableSubheadProps) => (
  <TableHead
    className={cn(placeClass(props.column), "h-6 py-0 text-xs tabular-nums", props.end && "text-end")}
    style={placeStyle(props.column)}
  >
    {props.children}
  </TableHead>
)

/**
 * What {@link DataTableFootCell} takes.
 *
 * @category models
 */
export interface DataTableFootCellProps {
  readonly column: FrameColumn
  readonly children: React.ReactNode
}

/**
 * One cell of the totals row; a calculation's menu fills it, as a heading's menu fills its heading.
 *
 * @category components
 */
export const DataTableFootCell = (props: DataTableFootCellProps) => (
  <TableCell
    // Words in a cell that holds no menu sit on the lower line, as a calculation's result does when the row is two high.
    className={cn(placeClass(props.column), "align-bottom has-[>[data-slot=dropdown-menu-trigger]]:p-0")}
    style={placeStyle(props.column)}
  >
    {props.children}
  </TableCell>
)

/**
 * What {@link DataTableGroupToggle} takes.
 *
 * @category models
 */
export interface DataTableGroupToggleProps {
  /** The group's column, for a screen reader ("Category"). */
  readonly label: string
  /** The value its rows hold, drawn as its cell would, or "Not set". */
  readonly value: React.ReactNode
  /** How many rows it holds, in the table's noun ("29 items"). */
  readonly count: string
  readonly open: boolean
  readonly onToggle: () => void
}

/**
 * A group's button: a chevron that turns as it opens, the value its rows hold and their count, with `aria-expanded`.
 *
 * @category components
 */
export const DataTableGroupToggle = (props: DataTableGroupToggleProps) => (
  <Button
    variant="ghost"
    size="sm"
    aria-expanded={props.open}
    onClick={props.onToggle}
    // It may shrink, its value truncating, so the first column's subtotal beside it is never cut.
    className="h-7 max-w-full min-w-0 shrink justify-start gap-1.5 px-1 font-medium"
  >
    <ChevronRight className={cn("transition-transform rtl:-scale-x-100", props.open && "rotate-90 rtl:scale-x-100")} />
    <span className="sr-only">{props.label}: </span>
    <span className="min-w-0 truncate">{props.value}</span>
    <span className="shrink-0 font-normal text-muted-foreground tabular-nums">· {props.count}</span>
  </Button>
)

/**
 * What {@link DataTableGroupRow} takes.
 *
 * @category models
 */
export interface DataTableGroupRowProps {
  readonly columns: ReadonlyArray<FrameColumn>
  /** How deep the group is: 0 outermost. */
  readonly depth: number
  /** The group's button ({@link DataTableGroupToggle}). */
  readonly toggle: React.ReactNode
  /** Under each column, the totals row's calculation over the group's rows, or nothing. */
  readonly cells: ReadonlyArray<React.ReactNode>
  /** Lined up at the end, as each column's numbers are. */
  readonly end: ReadonlyArray<boolean>
}

/**
 * A group's row: its button in the first column, a step in a level, the first column's subtotal after it; under each
 * other column its subtotal. The row is tinted as a heading, whether it is open or closed.
 *
 * @category components
 */
export const DataTableGroupRow = (props: DataTableGroupRowProps) => (
  // Tinted open or closed alike (the row's own tint marks only an open one, as it marks an open menu), held cells too.
  <TableRow className="group/row">
    {A.map(props.columns, (column, index) => (
      <TableCell
        key={column.id}
        className={cn(
          placeClass(column),
          "bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] py-1 tabular-nums",
          props.end[index] === true && "text-end"
        )}
        style={placeStyle(column)}
      >
        {index === 0 ? (
          <div className="flex min-w-0 items-center justify-between gap-2" style={{ paddingInlineStart: `${props.depth}rem` }}>
            {props.toggle}
            {props.cells[0] === null || props.cells[0] === undefined ? null : (
              <span className="shrink-0 tabular-nums">{props.cells[0]}</span>
            )}
          </div>
        ) : (
          (props.cells[index] ?? null)
        )}
      </TableCell>
    ))}
  </TableRow>
)
