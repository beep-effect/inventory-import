/**
 * Today's data table frame (`data-table.tsx`), carried over the table's own query and view: the toolbar above, a
 * bordered region that scrolls inside the page with its heading row held at the top, fixed column widths, and one row
 * that says why there are none, and the columns held at the start or the end as it scrolls sideways (sticky over the
 * background, the row's hover colour mixed in, no edge shadow). The classes are today's; the paging and the selection
 * are not here (the page footer is the one removal, and no list today selects rows). Added: a second heading row held
 * with the headings (the coverage line), the totals row held at the foot of the region over a hairline, and a group's
 * row: its button under the title column, indented a step a level, its subtotals under the other columns; a handle on a
 * heading's trailing edge that sizes its column, drawn only while hovered, focused or dragged; and the table is one tab
 * stop that the arrow keys move through, cell by cell, over the headings, the groups, the rows and the totals
 * (`GridMove.rules.ts`), each row and cell marked with its line and column for it. A table whose definition marks a
 * column to edit is an ARIA grid (`role="grid"`); one whose columns all read keeps its table semantics. A body of more than 500 lines draws only the lines near the view and the line the grid's
 * focus is on, spacers holding the room of the rest (`RowWindow.rules.ts`), with the row count and each drawn row's
 * place said to a screen reader; a body of 500 or fewer is drawn whole, as before.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import type * as React from "react"

import { ColumnPin } from "@beep/table-schema/TableView"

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

import { resizeKey } from "./ColumnResize.rules.ts"
import { resizeSentence, widthSentence } from "./ColumnWords.rules.ts"
import { scrollPadding } from "./DataTable.rules.ts"
import { GridScope } from "./GridFocus.atoms.ts"
import { headingLine, totalsLine } from "./GridMove.data.ts"
import { gridMarks } from "./GridRegion.data.ts"
import type { BodyLines, GridEdit } from "./GridRegion.runtime.ts"
import { RowWindowScope } from "./RowWindow.atoms.ts"
import { overscanLines } from "./RowWindow.data.ts"
import { heightOf, isWindowed, lineTops, rowWindow } from "./RowWindow.rules.ts"
import { isTitleColumn } from "./TitleColumn.rules.ts"
import { WindowInput } from "./values/RowWindow.value.ts"
import type { TitlePlace } from "./values/TitlePlace.value.ts"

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
 * The body's lines, drawn or not: each one's kind, line key and, for a group's row, whether it is open, and how the
 * screen draws the line at `index` (a {@link DataTableRow} or a {@link DataTableGroupRow}), given its place among the
 * table's rows when the body draws only a window of them (`rowIndex`, for a screen reader), else none.
 *
 * @category models
 */
export interface DataTableLines extends BodyLines {
  /** Draws one line of the table's body at `index`, with its `rowIndex` for a screen reader when windowed. */
  readonly draw: {
    /**
     * Data-last: the screen-reader `rowIndex` first, for a pipe from the line index.
     *
     * **Example** (Draw a line data-last)
     *
     * ```ts
     * import { dual, pipe } from "effect/Function"
     * import type { DataTableLines } from "@inventory/data-table/DataTable.component"
     *
     * const lines: DataTableLines = {
     *   count: 1,
     *   kindOf: () => "Item",
     *   keyOf: () => "a",
     *   openOf: () => false,
     *   draw: dual(2, (index: number, _rowIndex: number | undefined) => String(index))
     * }
     * pipe(0, lines.draw(1)) // => "0"
     * ```
     */
    (rowIndex: number | undefined): (index: number) => React.ReactNode
    /**
     * Data-first: the line `index` and its screen-reader `rowIndex`.
     *
     * **Example** (Draw a line data-first)
     *
     * ```ts
     * import { dual } from "effect/Function"
     * import type { DataTableLines } from "@inventory/data-table/DataTable.component"
     *
     * const lines: DataTableLines = {
     *   count: 1,
     *   kindOf: () => "Item",
     *   keyOf: () => "a",
     *   openOf: () => false,
     *   draw: dual(2, (index: number, _rowIndex: number | undefined) => String(index))
     * }
     * lines.draw(0, 1) // => "0"
     * ```
     */
    (index: number, rowIndex: number | undefined): React.ReactNode
  }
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
  /** The body's lines; a long body draws a window of them. */
  readonly lines?: DataTableLines
  /** What the body holds when it holds no lines: {@link DataTableEmpty}. */
  readonly children?: React.ReactNode
  /** The totals row's cells, held at the foot of the scrolling region ({@link DataTableFootCell}). */
  readonly foot?: React.ReactNode
  /** What a table that edits does with Enter, F2, a double-click and Ctrl+Z; none for a table that reads. */
  readonly edit?: GridEdit
  /**
   * Whether the table's definition marks a column to edit (`marksAnEdit`): the table is then an ARIA grid, so a screen
   * reader takes focus mode in it; else it stays a plain table, with its table commands and browse mode. The arrow keys
   * move through it either way.
   */
  readonly grid?: boolean
  readonly className?: string
}

// The custom properties a style sets, the one way a value worked out on screen reaches a class.
type StyleVariables = { readonly [variable: `--${string}`]: string }

// A cell's place, as today's `getColumnPinningStyle` sets it: its width the column's, and a held cell sticky at its
// offset from its edge with z-index 20, else relative. Each cell sets its column's width and offset as `--column-width`
// and `--column-offset`; a held cell is marked with its edge (`pinMark`).
const placeClass =
  "relative w-(--column-width) overflow-hidden data-pin:sticky data-pin:z-20 data-[pin=end]:end-(--column-offset) data-[pin=start]:start-(--column-offset)"

// A held cell says at which edge it is held: the place classes read it, and the region draws the held columns'
// trailing edge (`held-edge`, `held-seam` in the theme) at the start.
const pinMark = (column: FrameColumn): { readonly "data-pin"?: "start" | "end" } =>
  ColumnPin.match(column.pin, {
    Start: () => ({ "data-pin": "start" as const }),
    End: () => ({ "data-pin": "end" as const }),
    None: () => ({})
  })

// Today's `getCellClassName`: a held cell keeps the row's background under it, the hover colour mixed in.
const placeOf = (column: FrameColumn): "default" | "held" => (ColumnPin.is.None(column.pin) ? "default" : "held")

// The scrolling region: the held heading row and totals kept clear as it scrolls (`scroll-pt-*`, `scroll-pb-*`), the
// held columns too (`scrollPadding`, read as `--held-start` and `--held-end`), and the held columns' edges drawn while
// it is scrolled sideways (`held-edge`, `held-seam`).
const regionClass =
  "isolate held-edge held-seam min-h-0 scroll-pt-10 scroll-ps-(--held-start) scroll-pe-(--held-end) overflow-auto rounded-md border [&:has(tfoot)]:scroll-pb-10 [&:has(tfoot_[data-lines=two])]:scroll-pb-14 [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&>[data-slot=table-container]]:overflow-visible"

// Marks the region while it is scrolled sideways (either way, for a right-to-left table), for the theme's `held-edge`.
const markScrolled = (event: React.UIEvent<HTMLDivElement>): void => {
  event.currentTarget.toggleAttribute("data-scrolled", event.currentTarget.scrollLeft !== 0)
}

// The scrolling region: the grid's keys and focus are followed here, and each draw settles the tab stop. While a long
// body draws a window, the keys read its every line, and the browser does not move the scroll to keep a row in place
// as the spacers change.
const GridRegion = (props: {
  readonly columns: ReadonlyArray<FrameColumn>
  readonly body: O.Option<BodyLines>
  readonly edit: O.Option<GridEdit>
  readonly children: React.ReactNode
}) => {
  const grid = useAtomValue(GridScope.use())
  const padding = scrollPadding(props.columns)
  const held: StyleVariables = {
    "--held-start": String(padding.scrollPaddingInlineStart),
    "--held-end": String(padding.scrollPaddingInlineEnd)
  }
  return (
    <div
      ref={grid.ref}
      onKeyDownCapture={(event) => grid.onKeyDownCapture(event, props.body, props.edit)}
      {...(O.isSome(props.edit)
        ? {
            onDoubleClick: (event: React.MouseEvent<HTMLDivElement>) =>
              grid.onDoubleClick(event, props.body, props.edit)
          }
        : {})}
      onFocus={(event) => grid.onFocus(event, props.edit)}
      onBlur={(event) => grid.onBlur(event, props.edit)}
      onScroll={markScrolled}
      className={cn(regionClass, O.isSome(props.body) && "overflow-anchor-none")}
      style={held}
    >
      {props.children}
    </div>
  )
}

/**
 * The frame: the toolbar, then the table in its bordered, scrolling region, its heading row held at the top.
 *
 * @category constructors
 */
export const DataTable = (props: DataTableProps) => {
  const lines = O.fromNullishOr(props.lines)
  const windowed = O.filter(lines, (all) => isWindowed(all.count))
  // While windowed, each row says its place among them all: the heading row first, the coverage line, the body, the
  // totals.
  const headRows = props.subhead === undefined ? 1 : 2
  const rowIndex = (index: number): number | undefined => (O.isSome(windowed) ? index : undefined)
  const width: StyleVariables = {
    "--table-width": `${A.reduce(props.columns, 0, (sum, column) => Num.sum(sum, column.width))}px`
  }
  return (
    <div
      data-slot="data-table"
      dir={useDirection()}
      className={cn("flex w-full flex-col gap-2.5 overflow-auto", props.className)}
    >
      {props.toolbar}
      <GridScope.Provider>
        <GridRegion columns={props.columns} body={windowed} edit={O.fromNullishOr(props.edit)}>
          {/* Decided (the table is an ARIA grid only where a column edits): a table that reads keeps its table
          semantics, its screen reader's table commands and browse mode, with the arrow keys added on top as one tab
          stop; a table whose definition marks a column to edit is a grid, so typing into a cell meets no single-letter
          shortcut of the reader. */}
          <Table
            className="min-w-(--table-width) table-fixed"
            {...(props.grid === true ? { role: "grid" } : {})}
            aria-label={props.label}
            aria-rowcount={O.match(windowed, {
              onNone: () => undefined,
              onSome: (all) => headRows + all.count + (props.foot === undefined ? 0 : 1)
            })}
            style={width}
          >
            <TableHeader variant="held" className="sticky top-0 z-30">
              <TableRow
                className="group/row"
                aria-rowindex={rowIndex(1)}
                {...{ [gridMarks.line]: headingLine, [gridMarks.kind]: "Heading" }}
              >
                {props.head}
              </TableRow>
              {props.subhead === undefined ? null : (
                <TableRow variant="still" aria-rowindex={rowIndex(2)}>
                  {props.subhead}
                </TableRow>
              )}
            </TableHeader>
            {O.match(lines, {
              onNone: () => <TableBody>{props.children}</TableBody>,
              onSome: (all) =>
                O.isSome(windowed) ? (
                  <RowWindowScope.Provider>
                    <WindowedBody lines={all} columns={props.columns.length} before={headRows} />
                  </RowWindowScope.Provider>
                ) : (
                  <TableBody>
                    {all.count > 0 ? A.map(A.range(0, all.count - 1), (index) => all.draw(index, undefined)) : null}
                  </TableBody>
                )
            })}
            {props.foot === undefined ? null : (
              // Held at the foot as the headings are at the top: a hairline above it, no colour of its own.
              <TableFooter variant="held" className="sticky bottom-0 z-30">
                <TableRow
                  variant="still"
                  aria-rowindex={O.match(windowed, {
                    onNone: () => undefined,
                    onSome: (all) => headRows + all.count + 1
                  })}
                  {...{ [gridMarks.line]: totalsLine, [gridMarks.kind]: "Totals" }}
                >
                  {props.foot}
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </GridRegion>
      </GridScope.Provider>
    </div>
  )
}

type DataTableSpacerProps = { readonly columns: number; readonly height: number }

/**
 * The room of lines a long body does not draw: one row across every column, hidden from a screen reader, as tall as
 * the lines it stands for.
 *
 * @category constructors
 */
export const DataTableSpacer = (props: DataTableSpacerProps) => {
  const room: StyleVariables = { "--spacer-height": `${props.height}px` }
  return (
    <TableRow aria-hidden variant="spacer">
      <TableCell colSpan={Num.max(props.columns, 1)} size="spacer" className="h-(--spacer-height)" style={room} />
    </TableRow>
  )
}

// A long body: the lines near the view and the line holding the grid's tab stop, each run of them after a spacer as
// tall as the lines it leaves out, and one after the last. It alone reads the view and the stop, so a scroll or a key
// draws it again, never the heading, the toolbar or the totals. The spacers keep their keys (above, between, below)
// and the rows theirs, so a row that stays drawn is never moved and keeps its focus.
const WindowedBody = (props: { readonly lines: DataTableLines; readonly columns: number; readonly before: number }) => {
  const kit = useAtomValue(RowWindowScope.use())
  const band = useAtomValue(kit.band)
  const pitch = useAtomValue(kit.pitch)
  const stopLine = useAtomValue(useAtomValue(GridScope.use()).stopLine)
  const lines = props.lines
  const all = A.range(0, lines.count - 1)
  const tops = lineTops(A.map(all, (index) => heightOf(pitch, lines.kindOf(index))))
  const keep = O.flatMap(stopLine, (key) => A.findFirstIndex(all, (index) => lines.keyOf(index) === key))
  const window = rowWindow(
    tops,
    WindowInput.make({ offset: band.offset, viewport: band.viewport, overscan: overscanLines, keep })
  )
  // One flat list of keyed rows: a row that stays drawn keeps its element whichever run it falls in.
  const drawn = A.flatMap(window.segments, (segment, at) => [
    ...(segment.spacer > 0
      ? [
          <DataTableSpacer
            key={at === 0 ? "spacer:above" : "spacer:between"}
            columns={props.columns}
            height={segment.spacer}
          />
        ]
      : []),
    ...A.map(A.range(segment.first, segment.last), (index) => lines.draw(index, props.before + index + 1))
  ])
  return (
    <TableBody ref={kit.ref}>
      {drawn}
      {window.tail > 0 ? <DataTableSpacer key="spacer:below" columns={props.columns} height={window.tail} /> : null}
    </TableBody>
  )
}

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
  readonly onStart: {
    /**
     * Data-last: the frame's inner width first, for a pipe from the pointer's `x`.
     *
     * **Example** (Start a resize drag data-last)
     *
     * ```ts
     * import { dual, pipe } from "effect/Function"
     * import type { ColumnResize } from "@inventory/data-table/DataTable.component"
     *
     * const resize: ColumnResize = {
     *   label: "Name",
     *   width: 120,
     *   range: [80, 320],
     *   onStart: dual(2, (_x: number, _frame: number) => {}),
     *   onMove: () => {},
     *   onStep: () => {},
     *   onEnd: () => {},
     *   onReset: () => {}
     * }
     * pipe(40, resize.onStart(800))
     * ```
     */
    (frame: number): (x: number) => void
    /**
     * Data-first: the pointer's `x` and the frame's inner width.
     *
     * **Example** (Start a resize drag data-first)
     *
     * ```ts
     * import { dual } from "effect/Function"
     * import type { ColumnResize } from "@inventory/data-table/DataTable.component"
     *
     * const resize: ColumnResize = {
     *   label: "Name",
     *   width: 120,
     *   range: [80, 320],
     *   onStart: dual(2, (_x: number, _frame: number) => {}),
     *   onMove: () => {},
     *   onStep: () => {},
     *   onEnd: () => {},
     *   onReset: () => {}
     * }
     * resize.onStart(40, 800)
     * ```
     */
    (x: number, frame: number): void
  }
  readonly onMove: (x: number) => void
  /** An arrow key: a step narrower (-1) or wider (1). */
  readonly onStep: (steps: -1 | 1) => void
  /** The drag or the key ended: the width is written. */
  readonly onEnd: () => void
  readonly onReset: () => void
}

const handleSlot = "column-resize-handle"
const targetSelector = `[${gridMarks.target}]`

// The frame's inner width: the table's container, as wide as the scrolling region inside its border.
const frameWidth = (from: Element): number =>
  O.match(O.fromNullOr(from.closest("[data-slot=table-container]")), {
    onNone: () => 0,
    onSome: (container) => container.clientWidth
  })

// Focuses what the selector finds in a cell, else the cell itself (a heading with no menu).
const focusIn: {
  (selector: string): (cell: Element | null) => void
  (cell: Element | null, selector: string): void
} = dual(2, (cell: Element | null, selector: string): void =>
  O.fromNullOr(cell).pipe(
    O.flatMap((drawn) =>
      O.orElse(O.fromNullOr(drawn.querySelector<HTMLElement>(selector)), () =>
        drawn instanceof HTMLElement ? O.some(drawn) : O.none()
      )
    ),
    O.match({ onNone: () => undefined, onSome: (found) => found.focus() })
  )
)

type DataTableResizeHandleProps = { readonly resize: ColumnResize }

/**
 * A heading's resize handle: a strip on its trailing edge that is not drawn at rest, shown while hovered, focused or
 * dragged in the theme's ring colour. It is a separator named for its column ("Resize Unit cost") whose value is the
 * width ("104 pixels"); Left and Right size it a step, Enter or a double click return it to its defined width, F2 or
 * Escape go back to the heading. It is not a Tab stop: F2 on the heading reaches it. These keys are the handle's own:
 * the grid's rule passes them here and keeps every other key it reads from moving off the handle.
 *
 * @category constructors
 */
export const DataTableResizeHandle = (props: DataTableResizeHandleProps) => {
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
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId)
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
          if (key === "Leave") focusIn(event.currentTarget.parentElement, targetSelector)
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
 * One heading cell; a heading that is a sort menu fills it, as today's does, and takes the keys' focus for it. A
 * column that may be sized has its handle on the trailing edge, and F2 on the heading reaches it.
 *
 * @category constructors
 */
export const DataTableHead = (props: DataTableHeadProps) => {
  const place: StyleVariables = {
    "--column-width": `${props.column.width}px`,
    "--column-offset": `${props.column.offset}px`
  }
  return (
    <TableHead
      aria-sort={props.sort}
      place={placeOf(props.column)}
      focus="grid"
      size="menu"
      className={placeClass}
      style={place}
      {...pinMark(props.column)}
      tabIndex={-1}
      {...R.singleton(gridMarks.column, props.column.id)}
      {...(props.resize === undefined
        ? {}
        : {
            onKeyDown: (event: React.KeyboardEvent<HTMLTableCellElement>) => {
              if (
                event.target === event.currentTarget ||
                (event.target instanceof Element && event.target.matches(targetSelector))
              )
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
}

/**
 * What {@link DataTableRow} takes.
 *
 * @category models
 */
export interface DataTableRowProps {
  /** The row's line key (`itemLine`), which the keys move by. */
  readonly line: string
  /** Its place among the table's rows, said while a long body draws only some of them. */
  readonly rowIndex?: number | undefined
  readonly children: React.ReactNode
}

/**
 * One row of cells.
 *
 * @category constructors
 */
export const DataTableRow = (props: DataTableRowProps) => (
  <TableRow
    className="group/row"
    aria-rowindex={props.rowIndex}
    {...{ [gridMarks.line]: props.line, [gridMarks.kind]: "Item" }}
  >
    {props.children}
  </TableRow>
)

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
 * @category constructors
 */
export const DataTableCell = (props: DataTableCellProps) => {
  const place: StyleVariables = {
    "--column-width": `${props.column.width}px`,
    "--column-offset": `${props.column.offset}px`
  }
  return (
    <TableCell
      place={placeOf(props.column)}
      focus="grid"
      tone={props.refused ? "refused" : "default"}
      className={placeClass}
      style={place}
      {...pinMark(props.column)}
      tabIndex={-1}
      {...R.singleton(gridMarks.column, props.column.id)}
    >
      {props.children}
    </TableCell>
  )
}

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
 * @category constructors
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
 * @category constructors
 */
export const DataTableSubhead = (props: DataTableSubheadProps) => {
  const place: StyleVariables = {
    "--column-width": `${props.column.width}px`,
    "--column-offset": `${props.column.offset}px`
  }
  return (
    <TableHead
      place={placeOf(props.column)}
      size="sub"
      className={cn(placeClass, props.end && "text-end")}
      style={place}
      {...pinMark(props.column)}
    >
      {props.children}
    </TableHead>
  )
}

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
 * @category constructors
 */
export const DataTableFootCell = (props: DataTableFootCellProps) => {
  const place: StyleVariables = {
    "--column-width": `${props.column.width}px`,
    "--column-offset": `${props.column.offset}px`
  }
  return (
    <TableCell
      place={placeOf(props.column)}
      focus="grid"
      size="menu"
      // Words in a cell that holds no menu sit on the lower line, as a calculation's result does when the row is two high.
      className={cn(placeClass, "align-bottom")}
      style={place}
      {...pinMark(props.column)}
      tabIndex={-1}
      {...R.singleton(gridMarks.column, props.column.id)}
    >
      {props.children}
    </TableCell>
  )
}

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
  /** Whether Tab reaches the button directly (cards layout) instead of grid focus management. */
  readonly tabbable?: boolean
}

/**
 * A group's button: a chevron that turns as it opens, the value its rows hold and their count, with `aria-expanded`.
 *
 * @category constructors
 */
export const DataTableGroupToggle = (props: DataTableGroupToggleProps) => (
  <Button
    variant="ghost"
    size="row"
    {...(props.tabbable === true ? {} : { tabIndex: -1, [gridMarks.target]: "" })}
    aria-expanded={props.open}
    onClick={props.onToggle}
    // It may shrink, its value truncating, so the title column's subtotal beside it is never cut.
    className="max-w-full min-w-0 shrink justify-start"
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
  /** The group's line key (`groupLine`), which the keys move by. */
  readonly line: string
  /** Whether the group is open: Left closes it and Right opens it. */
  readonly open: boolean
  /** Its place among the table's rows, said while a long body draws only some of them. */
  readonly rowIndex?: number | undefined
  readonly columns: ReadonlyArray<FrameColumn>
  /** How deep the group is: 0 outermost. */
  readonly depth: number
  /** The place of the title column among `columns`, where the button is drawn (`titleAt`). */
  readonly titleAt: TitlePlace
  /** The group's button ({@link DataTableGroupToggle}). */
  readonly toggle: React.ReactNode
  /** Under each column, the totals row's calculation over the group's rows, or nothing. */
  readonly cells: ReadonlyArray<React.ReactNode>
  /** Lined up at the end, as each column's numbers are. */
  readonly end: ReadonlyArray<boolean>
}

/**
 * A group's row: its button under the title column wherever it is drawn, a step in a level, that column's subtotal
 * after it; under each other column, before it or after it, its subtotal. The row is tinted as a heading, whether it is open or closed.
 *
 * @category constructors
 */
export const DataTableGroupRow = (props: DataTableGroupRowProps) => (
  // Tinted open or closed alike (the row's own tint marks only an open one, as it marks an open menu), held cells too.
  <TableRow
    className="group/row"
    aria-rowindex={props.rowIndex}
    {...{ [gridMarks.line]: props.line, [gridMarks.kind]: "Group", [gridMarks.open]: String(props.open) }}
  >
    {A.map(props.columns, (column, index) => {
      const place: StyleVariables = { "--column-width": `${column.width}px`, "--column-offset": `${column.offset}px` }
      const indent: StyleVariables = { "--group-indent": `${props.depth}rem` }
      return (
        <TableCell
          key={column.id}
          tabIndex={-1}
          {...R.singleton(gridMarks.column, column.id)}
          place={placeOf(column)}
          focus="grid"
          tone="group"
          size="group"
          className={cn(placeClass, props.end[index] === true && "text-end")}
          style={place}
          {...pinMark(column)}
        >
          {isTitleColumn(props.titleAt, index) ? (
            <div className="flex min-w-0 items-center justify-between gap-2 ps-(--group-indent)" style={indent}>
              {props.toggle}
              {O.match(O.fromNullishOr(props.cells[index]), {
                onNone: () => null,
                onSome: (shown) => <span className="shrink-0 tabular-nums">{shown}</span>
              })}
            </div>
          ) : (
            O.match(O.fromNullishOr(props.cells[index]), { onNone: () => null, onSome: (shown) => <>{shown}</> })
          )}
        </TableCell>
      )
    })}
  </TableRow>
)
