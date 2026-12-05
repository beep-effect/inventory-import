/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * Whether a cell is drawn as a preview while the grid scrolls is worked out by the cell's own atom (upstream kept it in
 * state set during the draw); a written cell writes its value through a ref callback that subscribes to the table's
 * cell and lets go when the node goes (upstream's layout effect), an atom's value for the cell on screen and what it
 * writes (`writtenRefs`); a custom cell is drawn again on each update of its
 * cell by an atom that subscribes (upstream's reducer and effect). The `memo` compare functions are upstream's.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { Cell, RowData } from "@tanstack/react-table"
import { flexRender } from "@tanstack/react-table"
import * as React from "react"

import { DataGridCell } from "@inventory/ui/components/data-grid/data-grid-cell"
import { DataGridCellPreview } from "@inventory/ui/components/data-grid/data-grid-cell-preview"
import {
  BooleanCell,
  DateCell,
  FileCell,
  LongTextCell,
  MultiSelectCell,
  NumberCell,
  SelectCell,
  ShortTextCell,
  UrlCell
} from "@inventory/ui/components/data-grid/data-grid-cell-variants"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import { drawnRefs, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import type { DataGridCellProps } from "@inventory/ui/components/data-grid/data-grid-types"
import {
  ColumnVariants,
  getHasCustomCell,
  getHasCustomDisplay
} from "@inventory/ui/components/data-grid/data-grid-utils"

interface DataGridDataCellProps<TData extends RowData> extends DataGridCellProps<TData> {
  isScrolling: boolean
}

/** What one cell on screen keeps between draws: whether it is a preview and the row it was last drawn for. */
interface CellKept {
  readonly isPreview: {
    (isScrolling: boolean): (rowId: string) => boolean
    (rowId: string, isScrolling: boolean): boolean
  }
}

/** A cell's `CellKept`, made for each instance (its `useId`) and let go when the cell leaves the screen. */
const cellKept = Atom.family((_instance: string) =>
  Atom.readable((): CellKept => {
    let previewing = false
    let drawnFor: string | undefined
    return {
      // Upstream's state, step for step: a preview from the first draw while scrolling; a preview again when the cell
      // is drawn for another row while scrolling, kept until scrolling ends whatever row it is drawn for next; a full
      // cell once scrolling ends. Each step leaves the state where the same draw finds it, so a draw React repeats
      // gives the same answer.
      isPreview: dual(2, (rowId: string, isScrolling: boolean): boolean => {
        if (drawnFor === undefined) {
          drawnFor = rowId
          previewing = isScrolling
        }
        if (rowId !== drawnFor) {
          drawnFor = rowId
          if (isScrolling && !previewing) previewing = true
        }
        if (previewing && !isScrolling) previewing = false
        return previewing
      })
    }
  }).pipe(Atom.setIdleTTL(0))
)

/** A written cell's ref callbacks, one for each cell on screen, its table, row and column, and what writes it. */
const writtenRefs = drawnRefs<HTMLDivElement>(0)

/**
 * Read the cell or edit it using the control selected by the column.
 *
 * @category constructors
 */
export const DataGridDataCell = React.memo(DataGridDataCellImpl, (prev, next) => {
  // Only the end of a scroll matters, when previews switch to full cells.
  if (prev.isScrolling && !next.isScrolling) return false
  if (prev.columnIndex !== next.columnIndex) return false
  if (prev.isFocused !== next.isFocused) return false
  if (prev.isEditing !== next.isEditing) return false
  if (prev.isSelected !== next.isSelected) return false
  if (prev.isSearchMatch !== next.isSearchMatch) return false
  if (prev.isActiveSearchMatch !== next.isActiveSearchMatch) return false
  if (prev.presence?.color !== next.presence?.color) return false
  if (prev.presence?.name !== next.presence?.name) return false
  if (prev.readOnly !== next.readOnly) return false
  if (prev.rowHeight !== next.rowHeight) return false
  if (prev.width !== next.width) return false
  if (prev.pinned !== next.pinned) return false
  if (prev.pinnedOffset !== next.pinnedOffset) return false
  if (prev.grow !== next.grow) return false
  if (prev.showStartBorder !== next.showStartBorder) return false
  if (prev.showEndBorder !== next.showEndBorder) return false
  if (prev.cell.row.id !== next.cell.row.id) return false
  if (prev.cell.column.id !== next.cell.column.id) return false
  if (prev.cell.column.columnDef.cell !== next.cell.column.columnDef.cell) {
    return false
  }
  if (prev.cell.column.columnDef.meta !== next.cell.column.columnDef.meta) {
    return false
  }
  // Written cells take their values straight from `updateCells`.
  if (next.cell.column.columnDef.meta?.writeCell !== undefined) return true
  if (getHasCustomCell(next.cell.column) || getHasCustomDisplay(next.cell.column)) {
    return prev.cell.row.original === next.cell.row.original
  }
  return prev.cell.getValue() === next.cell.getValue()
}) as typeof DataGridDataCellImpl

function DataGridDataCellImpl<TData extends RowData>({ isScrolling, ...props }: DataGridDataCellProps<TData>) {
  const { cell } = props
  const writeCell = cell.column.columnDef.meta?.writeCell
  const hasCustomCell = getHasCustomCell(cell.column)
  const hasCustomDisplay = getHasCustomDisplay(cell.column)

  const rowId = cell.row.id
  const isPreview = useAtomValue(cellKept(React.useId())).isPreview(rowId, isScrolling)

  if (writeCell !== undefined) {
    return <DataGridWrittenCell key={rowId} {...props} writeCell={writeCell} />
  }

  if (isPreview && !props.isFocused && !props.isEditing && !hasCustomCell && !hasCustomDisplay) {
    return (
      <DataGridCellPreview
        cell={cell}
        columnIndex={props.columnIndex}
        width={props.width}
        rowHeight={props.rowHeight}
        isSelected={props.isSelected}
        isSearchMatch={props.isSearchMatch}
        isActiveSearchMatch={props.isActiveSearchMatch}
        readOnly={props.readOnly}
        pinned={props.pinned}
        pinnedOffset={props.pinnedOffset}
        grow={props.grow}
        showStartBorder={props.showStartBorder}
        showEndBorder={props.showEndBorder}
      />
    )
  }

  if (hasCustomCell || (hasCustomDisplay && !props.isEditing)) {
    return (
      <DataGridCell key={rowId} {...props}>
        <DataGridCustomCellContent cell={cell} />
      </DataGridCell>
    )
  }

  const variant = cell.column.columnDef.meta?.variant ?? "text"

  type CellComponent = React.ComponentType<DataGridCellProps<TData>>

  const Comp = ColumnVariants.match(variant, {
    text: (): CellComponent => ShortTextCell,
    "long-text": (): CellComponent => LongTextCell,
    number: (): CellComponent => NumberCell,
    url: (): CellComponent => UrlCell,
    boolean: (): CellComponent => BooleanCell,
    select: (): CellComponent => SelectCell,
    "multi-select": (): CellComponent => MultiSelectCell,
    date: (): CellComponent => DateCell,
    file: (): CellComponent => FileCell
  })

  return <Comp key={rowId} {...props} />
}

interface DataGridWrittenCellProps<TData extends RowData> extends DataGridCellProps<TData> {
  writeCell: {
    (value: unknown): (element: HTMLElement) => void
    (element: HTMLElement, value: unknown): void
  }
}

function DataGridWrittenCell<TData extends RowData>({ writeCell, ...props }: DataGridWrittenCellProps<TData>) {
  const { table } = props.cell
  const rowId = props.cell.row.id
  const columnId = props.cell.column.id
  // The node is written when it comes and on each update of its cell, until it goes: upstream's layout effect on the
  // same four.
  const ref = useAtomValue(writtenRefs(refKey([React.useId(), table, rowId, columnId, writeCell])))
  ref.draw((element) => {
    if (element === null) return
    const write = () => {
      const row = table.getRowModel().rowsById[rowId]
      writeCell(element, row?.getValue(columnId))
    }
    write()
    return table.subscribeCell(rowId, columnId, write)
  })

  return <DataGridCell {...props} ref={ref.ref} />
}

interface DataGridCustomCellContentProps<TData extends RowData> {
  cell: Cell<DataGridFeatures, TData>
}

const DataGridCustomCellContent = React.memo(DataGridCustomCellContentImpl) as typeof DataGridCustomCellContentImpl

function DataGridCustomCellContentImpl<TData extends RowData>({
  cell: cellProp
}: DataGridCustomCellContentProps<TData>) {
  "use no memo"
  const cell = useUpdatedCell(cellProp)

  return flexRender(cell.column.columnDef.cell, cell.getContext())
}

// A cell's row and column as one key that reads back to exactly the two ids, whatever they hold: the row id's length
// comes first, so a separator inside an id cannot move the split (`getCellKey` joins them with a separator).
const cellPairKey: {
  (columnId: string): (rowId: string) => string
  (rowId: string, columnId: string): string
} = dual(2, (rowId: string, columnId: string): string => `${rowId.length}:${rowId}${columnId}`)

function cellPairOf(key: string) {
  const colon = O.getOrElse(Str.indexOf(":")(key), () => -1)
  const rowEnd = colon + 1 + Number(Str.slice(0, colon)(key))
  return { rowId: Str.slice(colon + 1, rowEnd)(key), columnId: Str.slice(rowEnd)(key) }
}

// How many times each cell of a table on screen was updated, as an atom that subscribes to the table's cell while
// something reads it and lets go with its finalizer: one family per table, keyed by the cell's row and column.
const cellUpdates = new WeakMap<object, (pairKey: string) => Atom.Atom<number>>()

const cellUpdatesOf: {
  (
    rowId: string,
    columnId: string
  ): <TData extends RowData>(table: Cell<DataGridFeatures, TData>["table"]) => Atom.Atom<number>
  <TData extends RowData>(
    table: Cell<DataGridFeatures, TData>["table"],
    rowId: string,
    columnId: string
  ): Atom.Atom<number>
} = dual(
  3,
  <TData extends RowData>(
    table: Cell<DataGridFeatures, TData>["table"],
    rowId: string,
    columnId: string
  ): Atom.Atom<number> => {
    let family = cellUpdates.get(table)
    if (family === undefined) {
      family = Atom.family((pairKey: string) => {
        const position = cellPairOf(pairKey)
        return Atom.readable((get) => {
          let count = 0
          get.addFinalizer(table.subscribeCell(position.rowId, position.columnId, () => get.setSelf(++count)))
          return count
        })
      })
      cellUpdates.set(table, family)
    }
    return family(cellPairKey(rowId, columnId))
  }
)

// Live updates patch rows in place, so the `cell` prop never changes; this
// re-renders on each update and skips the compiler, which would cache on it.
function useUpdatedCell<TData extends RowData>(cell: Cell<DataGridFeatures, TData>) {
  "use no memo"
  const { table } = cell
  const rowId = cell.row.id
  const columnId = cell.column.id
  const updateCount = useAtomValue(cellUpdatesOf(table, rowId, columnId))

  if (updateCount === 0) return cell

  return table.getRowModel().rowsById[rowId]?.getAllCellsByColumnId()[columnId] ?? cell
}
