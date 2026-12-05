/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * Its native Map and Set moved to Effect's collections (collections:check, 2026-11-29): the rows by index are a
 * `MutableHashMap`, and the read-only columns, a row's search matches and its presence a `HashSet` and a `HashMap`.
 * A row's ref callback, which files its element by index for the grid, composed with a caller's own ref in place of
 * Radix's internal `useComposedRefs`, is an atom's value for each grid's map, index and caller's ref while a row with
 * them is on screen (`rowRefs`), so React sees the same function across draws and calls it anew only when the row's
 * index or the caller's ref changes, as upstream's `useCallback` and `useComposedRefs` did. The utility cell's focus handler goes to a plain element, so it is a plain
 * function. `DataGridRowContext` stays React context, read with `useContext`: it carries what the grid was drawn with
 * down to its rows, which an atom could hold only if written during that draw or after it (batch 1, `faceted.tsx`).
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type {
  Cell,
  CellSelectionBounds,
  Column,
  ColumnPinningPosition,
  Row,
  RowData,
  Table,
  TableState
} from "@tanstack/react-table"
import { Subscribe, flexRender } from "@tanstack/react-table"
import type { VirtualItem } from "@tanstack/react-virtual"
import { cn } from "cn"
import * as React from "react"

import { DataGridDataCell } from "@inventory/ui/components/data-grid/data-grid-data-cell"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import { drawnRefs, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import type { CellPresence, ColumnWindow, RowHeightValue } from "@inventory/ui/components/data-grid/data-grid-types"
import {
  CELL_TINTS,
  getCellLayoutStyle,
  getColumnBorderVisibility,
  getFocusedCellPosition,
  getIsDataColumn,
  getRowCellSelectionKey,
  getRowHeightValue,
  getWindowedColumns
} from "@inventory/ui/components/data-grid/data-grid-utils"

const EMPTY_CELL_SELECTION_BOUNDS: CellSelectionBounds[] = []

interface DataGridRowContextValue {
  stretchColumns: boolean
  adjustLayout: boolean
  readOnlyColumnIds: HashSet.HashSet<string>
  /** The grid's rows by index: a `useRef`, or any object of the grid's own whose `current` is that map. */
  rowMapRef: RowMapRef
}

interface RowMapRef {
  readonly current: MutableHashMap.MutableHashMap<number, HTMLDivElement>
}

/**
 * Shares a rendered row’s grid context with the cells beneath it.
 *
 * @category constants
 */
export const DataGridRowContext = React.createContext<DataGridRowContextValue | null>(null)

type RowRef = (node: HTMLDivElement | null) => void

/** What files row `index`'s element in the grid's map while it is on screen. */
const fileRow: {
  (index: number): (rowMapRef: RowMapRef) => RowRef
  (rowMapRef: RowMapRef, index: number): RowRef
} = dual(2, (rowMapRef: RowMapRef, index: number): RowRef => (node) => {
  if (node !== null) {
    MutableHashMap.set(rowMapRef.current, index, node)
  } else {
    MutableHashMap.remove(rowMapRef.current, index)
  }
})

/**
 * The rows' ref callbacks, one for each grid's map, index and caller's ref, kept while a row with them is on screen, so
 * the family holds only the rows on screen, not every index scrolled past. A slot that takes over an index from another
 * slot in the same commit reads the callback that slot let go, and keeps it.
 */
const rowRefs = drawnRefs<HTMLDivElement>(0)

type Cleanup = () => void

const setRef: {
  (value: HTMLDivElement | null): (ref: React.Ref<HTMLDivElement>) => Cleanup | undefined
  (ref: React.Ref<HTMLDivElement>, value: HTMLDivElement | null): Cleanup | undefined
} = dual(2, (ref: React.Ref<HTMLDivElement>, value: HTMLDivElement | null): Cleanup | undefined => {
  if (typeof ref === "function") {
    const cleanup = ref(value)
    return typeof cleanup === "function" ? cleanup : undefined
  }
  if (ref !== null) ref.current = value
  return undefined
})

/**
 * The row's own ref and the caller's, as one ref callback, as Radix's `useComposedRefs` gave. A cleanup one of them
 * returns runs when the row goes; a ref that returned none is set to null.
 */
const composedRefOf: {
  (own: RowRef): (ref: React.Ref<HTMLDivElement> | undefined) => React.RefCallback<HTMLDivElement>
  (ref: React.Ref<HTMLDivElement> | undefined, own: RowRef): React.RefCallback<HTMLDivElement>
} = dual(2, (ref: React.Ref<HTMLDivElement> | undefined, own: RowRef): React.RefCallback<HTMLDivElement> => {
  if (ref === null || ref === undefined) return own
  const refs: ReadonlyArray<React.Ref<HTMLDivElement>> = [ref, own]
  return (node) => {
    const set = A.map(refs, (each) => ({ ref: each, cleanup: setRef(each, node) }))
    if (!A.some(set, ({ cleanup }) => cleanup !== undefined)) return undefined
    return () => {
      for (const { ref: each, cleanup } of set) {
        if (cleanup !== undefined) cleanup()
        else setRef(each, null)
      }
    }
  }
})

interface DataGridRowProps<TData extends RowData> extends React.ComponentProps<"div"> {
  row: Row<DataGridFeatures, TData>
  leafColumns: Column<DataGridFeatures, TData>[]
  virtualItem: VirtualItem
  columnWindow: ColumnWindow | null
  isScrolling: boolean
}

/**
 * Read the visible cells of a row, including selection and focus indicators.
 *
 * @category constructors
 */
export const DataGridRow = React.memo(
  DataGridRowImpl,
  (prev, next) =>
    prev.row.id === next.row.id &&
    prev.row.original === next.row.original &&
    prev.leafColumns === next.leafColumns &&
    prev.virtualItem.index === next.virtualItem.index &&
    prev.virtualItem.start === next.virtualItem.start &&
    prev.columnWindow === next.columnWindow &&
    prev.isScrolling === next.isScrolling
) as typeof DataGridRowImpl

function DataGridRowImpl<TData extends RowData>({
  row,
  leafColumns: _leafColumns,
  virtualItem,
  ...props
}: DataGridRowProps<TData>) {
  // Re-renders on `leafColumns` changes so the selector re-reads the row's cells.
  "use no memo"
  const table = row.table
  const rowIndex = virtualItem.index

  return (
    <Subscribe source={table.store} selector={(state) => selectRowState(table, state, row, rowIndex)}>
      {(rowState) => <DataGridRowContent virtualItem={virtualItem} rowState={rowState} {...props} />}
    </Subscribe>
  )
}

interface RowState<TData extends RowData> {
  visibleCells: Cell<DataGridFeatures, TData>[]
  columnSizing: TableState<DataGridFeatures>["columnSizing"]
  rowHeight: RowHeightValue
  focusedColumnId: string | null
  editingColumnId: string | null
  cellSelectionKey: string
  searchMatchColumns: HashSet.HashSet<string> | null
  activeSearchColumnId: string | null
  presenceColumns: HashMap.HashMap<string, CellPresence> | null
  isRowSelected: boolean
}

const selectRowState: {
  <TData extends RowData>(
    state: TableState<DataGridFeatures>,
    row: Row<DataGridFeatures, TData>,
    rowIndex: number
  ): (table: Table<DataGridFeatures, TData>) => RowState<TData>
  <TData extends RowData>(
    table: Table<DataGridFeatures, TData>,
    state: TableState<DataGridFeatures>,
    row: Row<DataGridFeatures, TData>,
    rowIndex: number
  ): RowState<TData>
} = dual(
  4,
  <TData extends RowData>(
    table: Table<DataGridFeatures, TData>,
    state: TableState<DataGridFeatures>,
    row: Row<DataGridFeatures, TData>,
    rowIndex: number
  ): RowState<TData> => {
    const rowId = row.id
    const activeRange = state.cellSelection[state.cellSelection.length - 1]
    const editingCell = state.editingCell
    const activeSearchMatch = table.getActiveSearchMatch()
    const cellSelectionBounds =
      table.options.enableSingleCellSelection === true || table.getHasCellRangeSelection()
        ? table.getCellSelectionBounds()
        : EMPTY_CELL_SELECTION_BOUNDS
    const isRowSelected = state.rowSelection[rowId] === true
    const currentRow = table.getRowModel().rows[rowIndex]

    return {
      visibleCells: (currentRow?.id === rowId ? currentRow : row).getVisibleCells(),
      columnSizing: state.columnSizing,
      rowHeight: state.rowHeight,
      focusedColumnId:
        state.focusedHeaderColumnId === null && activeRange?.anchorRowId === rowId ? activeRange.anchorColumnId : null,
      editingColumnId: editingCell?.rowId === rowId ? editingCell.columnId : null,
      cellSelectionKey:
        !isRowSelected && getHasKeys(state.rowSelection) ? "" : getRowCellSelectionKey(cellSelectionBounds, rowIndex),
      searchMatchColumns: O.match(MutableHashMap.get(table.getSearchMatchesByRowId(), rowId), {
        onNone: () => null,
        onSome: identity
      }),
      activeSearchColumnId: activeSearchMatch?.rowId === rowId ? activeSearchMatch.columnId : null,
      presenceColumns: O.match(MutableHashMap.get(table.getCellPresenceByRowId(), rowId), {
        onNone: () => null,
        onSome: identity
      }),
      isRowSelected
    }
  }
)

function getHasKeys(object: object) {
  for (const _ in object) return true
  return false
}

interface DataGridRowContentProps<TData extends RowData> extends Omit<DataGridRowProps<TData>, "row" | "leafColumns"> {
  rowState: RowState<TData>
}

function DataGridRowContent<TData extends RowData>({
  ref,
  virtualItem,
  columnWindow,
  rowState,
  isScrolling,
  className,
  style,
  ...props
}: DataGridRowContentProps<TData>) {
  const { stretchColumns, adjustLayout, readOnlyColumnIds, rowMapRef } = useDataGridRowContext()
  const virtualRowIndex = virtualItem.index
  const {
    visibleCells,
    rowHeight,
    focusedColumnId,
    editingColumnId,
    cellSelectionKey,
    searchMatchColumns,
    activeSearchColumnId,
    presenceColumns,
    isRowSelected
  } = rowState

  const rowRef = useAtomValue(rowRefs(refKey([rowMapRef, virtualRowIndex, ref])))
  rowRef.draw(composedRefOf(ref, fileRow(rowMapRef, virtualRowIndex)))

  return (
    <div
      role="row"
      aria-rowindex={virtualRowIndex + 2}
      aria-selected={isRowSelected}
      data-index={virtualRowIndex}
      data-slot="data-grid-row"
      tabIndex={-1}
      {...props}
      ref={rowRef.ref}
      className={cn("absolute flex w-full border-b", className)}
      style={{
        height: `${getRowHeightValue(rowHeight)}px`,
        ...(adjustLayout ? { top: `${virtualItem.start}px` } : { transform: `translateY(${virtualItem.start}px)` }),
        ...style
      }}
    >
      {A.map(getWindowedColumns(visibleCells, columnWindow), (entry) => {
        if (entry.type === "spacer") {
          return <div key={entry.key} aria-hidden="true" className="shrink-0" style={{ width: entry.size }} />
        }

        const { item: cell, colIndex: columnIndex } = entry
        const columnId = cell.column.id

        const isCellFocused = focusedColumnId === columnId
        const isCellEditing = editingColumnId === columnId
        const isCellSelected = Str.isNonEmpty(cellSelectionKey) && cell.getIsSelected()
        const isUtilityCell = !getIsDataColumn(cell.column)

        const isSearchMatch = searchMatchColumns !== null && HashSet.has(searchMatchColumns, columnId)
        const isActiveSearchMatch = activeSearchColumnId === columnId

        const nextCell = visibleCells[columnIndex + 1]
        const { showEndBorder, showStartBorder } = getColumnBorderVisibility({
          column: cell.column,
          nextColumn: nextCell?.column
        })

        const pinned = cell.column.getIsPinned()
        const pinnedOffset =
          pinned === "start" ? cell.column.getStart("start") : pinned === "end" ? cell.column.getAfter("end") : 0

        if (isUtilityCell) {
          const isSelectColumn = columnId === "select"

          return (
            <DataGridUtilityCell
              key={columnId}
              cell={cell}
              columnIndex={columnIndex}
              width={cell.column.getSize()}
              isFocused={isCellFocused}
              isRowSelected={isRowSelected}
              pinned={pinned}
              pinnedOffset={pinnedOffset}
              grow={stretchColumns && !isSelectColumn}
              showStartBorder={showStartBorder && !isSelectColumn}
              showEndBorder={showEndBorder && !isSelectColumn}
            />
          )
        }

        return (
          <DataGridDataCell
            key={columnId}
            cell={cell}
            columnIndex={columnIndex}
            width={cell.column.getSize()}
            rowHeight={rowHeight}
            isFocused={isCellFocused}
            isEditing={isCellEditing}
            isSelected={isCellSelected}
            isSearchMatch={isSearchMatch}
            isActiveSearchMatch={isActiveSearchMatch}
            presence={
              presenceColumns === null
                ? null
                : O.match(HashMap.get(presenceColumns, columnId), { onNone: () => null, onSome: identity })
            }
            readOnly={HashSet.has(readOnlyColumnIds, columnId)}
            pinned={pinned}
            pinnedOffset={pinnedOffset}
            grow={stretchColumns}
            showStartBorder={showStartBorder}
            showEndBorder={showEndBorder}
            isScrolling={isScrolling}
          />
        )
      })}
    </div>
  )
}

function useDataGridRowContext() {
  // oxlint-disable-next-line no-restricted-properties -- the rows read what the grid was drawn with (file header)
  const context = React.useContext(DataGridRowContext)
  if (context === null) {
    throw new Error("`DataGridRow` must be rendered within `DataGrid`")
  }
  return context
}

interface DataGridUtilityCellProps<TData extends RowData> {
  cell: Cell<DataGridFeatures, TData>
  columnIndex: number
  width: number
  isFocused: boolean
  isRowSelected: boolean
  pinned: ColumnPinningPosition
  pinnedOffset: number
  grow: boolean
  showStartBorder: boolean
  showEndBorder: boolean
}

const DataGridUtilityCell = React.memo(DataGridUtilityCellImpl) as typeof DataGridUtilityCellImpl

function DataGridUtilityCellImpl<TData extends RowData>({
  cell,
  columnIndex,
  width,
  isFocused,
  isRowSelected,
  pinned,
  pinnedOffset,
  grow,
  showStartBorder,
  showEndBorder
}: DataGridUtilityCellProps<TData>) {
  // Utility renderers read row state, like selection, through the stable `cell`.
  "use no memo"
  function onFocus() {
    const { table, row, column } = cell
    const ranges = table.atoms.cellSelection.get()
    const focusedCell = getFocusedCellPosition(ranges)
    if (focusedCell?.rowId === row.id && focusedCell.columnId === column.id) {
      return
    }

    if (table.getHasRowSelection()) {
      table.setCellSelection([
        ...A.dropRight(ranges, 1),
        {
          anchorRowId: row.id,
          anchorColumnId: column.id,
          focusRowId: row.id,
          focusColumnId: column.id
        }
      ])
      return
    }

    table.setFocusedCell(row.id, column.id)
  }

  return (
    <div
      role="gridcell"
      aria-colindex={columnIndex + 1}
      data-slot="data-grid-cell"
      data-utility=""
      data-row-id={cell.row.id}
      data-column-id={cell.column.id}
      data-focused={isFocused ? "" : undefined}
      tabIndex={-1}
      onFocus={onFocus}
      className={cn("h-full px-3 pt-1.75 pb-2 outline-none", {
        grow,
        "border-s": showStartBorder,
        "border-e": showEndBorder,
        "bg-background": !isRowSelected,
        [CELL_TINTS.tinted]: isRowSelected,
        [CELL_TINTS.selected]: isRowSelected,
        "ring-1 ring-ring ring-inset": isFocused
      })}
      style={getCellLayoutStyle({ width, pinned, pinnedOffset })}
    >
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </div>
  )
}
