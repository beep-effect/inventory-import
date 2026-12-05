/**
 * Local change: its native Map and Set moved to Effect's collections (collections:check, 2026-11-29). A map or set a
 * function fills is a `MutableHashMap` or `MutableHashSet`; the search matches and the presence of one row, which a row
 * is handed, are a `HashSet` and a `HashMap`. Each set of one cell's listeners is marked by reference
 * (`Eq.byReferenceUnsafe`) where it is made, as it is itself a member of the set of those to notify, and Effect's sets
 * compare an unmarked object by its fields. The cell values a search reads are remembered by identity, a primitive in a
 * `MutableHashMap` and an object in a `WeakMap`, as upstream's `Map` did. Effects and `Result` stand for upstream's
 * `try` statements, as marked below.
 *
 * @packageDocumentation
 */

// Local change: `Effect` and `Result` carry grid actions' outcomes.
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Fiber from "effect/Fiber"
import { dual, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type {
  Cell,
  CellData,
  Column,
  OnChangeFn,
  RowData,
  Table,
  TableFeature,
  TableFeatures,
  Updater
} from "@tanstack/react-table"
import {
  assignPrototypeAPIs,
  assignTableAPIs,
  cellSelectionFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  makeObjectMap,
  makeStateUpdater,
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  setStateSlice,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  tableFeatures
} from "@tanstack/react-table"

// Local change: timers and the history clock run on the page's one runtime.
import { pageRuntime } from "@beep/browser/PageRuntime"

import {
  createDataGridCoreRowModel,
  createDataGridFilteredRowModel,
  createDataGridSortedRowModel,
  patchedRows,
  rowChangeHints
} from "@inventory/ui/components/data-grid/data-grid-row-models"
import type {
  AddRowsOptions,
  CellChange,
  CellPosition,
  CellPresence,
  CellUpdate,
  ClipboardNotice,
  ColumnValueReader,
  ContextMenuState,
  CreateRowDetails,
  DataChangeDetails,
  DataChangeReason,
  DataGridColumnMeta,
  Direction,
  EditingCell,
  FileCellData,
  NavigationDirection,
  PasteDialogState,
  RowHeightValue,
  RowUpdate,
  StartEditingOptions,
  StopEditingOptions,
  UndoRedoState,
  UpdateCellsOptions
} from "@inventory/ui/components/data-grid/data-grid-types"
import {
  GridActionFailed,
  NavigationDirections,
  getCellKey,
  getColumnValueReader,
  getEmptyCellValue,
  getFocusedCellPosition,
  getHasCellRangeSelection,
  getHasCustomCell,
  getIsDataColumn,
  getLineCount,
  getRowDisplayIndex,
  getRowHeightValue,
  getTabTargetCell,
  parsePastedCellValue,
  parseTsv,
  saidInstead,
  serializeCellValue,
  // Local change: adapt row callbacks to Effect at the grid boundary.
  settle,
  stringifyUnknown,
  swapItems
} from "@inventory/ui/components/data-grid/data-grid-utils"

// Local change: compose table actions as Effects and run them at the event boundary.
/**
 * The Effect returned by a grid action that finishes without a result value.
 *
 * @category models
 */
export type GridActionResult = Effect.Effect<void>

type DataGridInstance = Table<DataGridFeatures, RowData>
type DataGridColumnInstance = Column<DataGridFeatures, RowData>
type DataGridCellInstance = Cell<DataGridFeatures, RowData>

// Local change: upstream's truthiness test of an optional text, written out (a defined, non-empty string).
const isFilledText = (value: string | undefined): value is string => P.isNotUndefined(value) && Str.isNonEmpty(value)

interface TableState_DataGridRowHeight {
  rowHeight: RowHeightValue
}

interface TableOptions_DataGridRowHeight {
  onRowHeightChange?: OnChangeFn<RowHeightValue>
}

interface Table_DataGridRowHeight {
  getRowHeight: () => RowHeightValue
  getRowSize: () => number
  getRowLineCount: () => number
  setRowHeight: (updater: Updater<RowHeightValue>) => void
  resetRowHeight: (defaultState?: boolean) => void
}

interface TableState_DataGridCellEditing {
  editingCell: EditingCell | null
}

interface TableOptions_DataGridCellEditing {
  enableCellEditing?: boolean
  onEditingCellChange?: OnChangeFn<EditingCell | null>
}

interface ColumnDef_DataGridCellEditing {
  enableCellEditing?: boolean
}

interface ColumnDef_DataGridColumnOrdering {
  enableOrdering?: boolean
}

interface Column_DataGridColumnOrdering {
  getCanOrder: () => boolean
  getCanMove: (step: number) => boolean
  move: (step: number) => void
}

interface Table_DataGridCellEditing {
  getEditingCell: () => EditingCell | null
  setEditingCell: (updater: Updater<EditingCell | null>) => void
  resetEditingCell: (defaultState?: boolean) => void
  stopEditing: (options?: StopEditingOptions) => void
}

interface Column_DataGridCellEditing {
  getCanEdit: () => boolean
}

interface Cell_DataGridCellEditing {
  getCanEdit: () => boolean
  getIsEditing: () => boolean
  startEditing: (options?: StartEditingOptions) => void
}

interface TableState_DataGridData {
  undoRedo: UndoRedoState
}

interface TableOptions_DataGridData<TData extends RowData> {
  readOnly?: boolean
  readonly onDataChange?: {
    (details: DataChangeDetails<TData>): (data: TData[]) => void
    (data: TData[], details: DataChangeDetails<TData>): void
  }
  batchUpdateDelay?: number
  // Local change: row creation may finish inline or return an Effect.
  createRow?: (details: CreateRowDetails) => TData | null | Effect.Effect<TData | null, string>
  enableRowDeletion?: boolean
  enableUndoRedo?: boolean
  maxHistory?: number
  onUndoRedoChange?: OnChangeFn<UndoRedoState>
  // Local change: file actions return Effects with failures the cell may display.
  uploadFiles?: (params: { files: File[]; rowId: string; columnId: string }) => Effect.Effect<FileCellData[], string>
  deleteFiles?: (params: { fileIds: string[]; rowId: string; columnId: string }) => void | Effect.Effect<void, string>
}

interface Table_DataGridData<TData extends RowData> {
  getIsReadOnly: () => boolean
  readonly updateCells: {
    (options: UpdateCellsOptions): (updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[]) => void
    (updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[], options: UpdateCellsOptions): void
  }
  commitCellUpdates: () => void
  readonly subscribeCell: {
    (columnId: string, listener: () => void): (rowId: string) => () => void
    (rowId: string, columnId: string, listener: () => void): () => void
  }
  clearCells: (cells: CellPosition[]) => void
  readonly addRows: {
    (options: AddRowsOptions): (rows: TData[]) => string[]
    (rows: TData[], options: AddRowsOptions): string[]
  }
  deleteRows: (rowIds: string[]) => void
  undo: () => number
  redo: () => number
  getCanUndo: () => boolean
  getCanRedo: () => boolean
  clearHistory: () => void
  autoResetHistory: () => void
}

interface Cell_DataGridData {
  setValue: (value: unknown) => void
  clearValue: () => void
}

interface TableState_DataGridNavigation {
  focusedHeaderColumnId: string | null
}

interface TableOptions_DataGridNavigation {
  dir?: Direction
  onCellScroll?: (cell: CellPosition) => void
  onCellFocus?: (cell: CellPosition) => void
  onFocusedHeaderColumnIdChange?: OnChangeFn<string | null>
}

interface NavigateOptions {
  extend?: boolean
  pageSize?: number | undefined
}

interface Table_DataGridNavigation {
  readonly getNavigationTarget: {
    (direction: NavigationDirection, options: NavigateOptions): (from: CellPosition) => CellPosition | null
    (from: CellPosition, direction: NavigationDirection, options: NavigateOptions): CellPosition | null
  }
  readonly navigate: {
    (options: NavigateOptions): (direction: NavigationDirection) => CellPosition | null
    (direction: NavigationDirection, options: NavigateOptions): CellPosition | null
  }
  readonly scrollToCell: {
    (columnId: string): (rowId: string) => void
    (rowId: string, columnId: string): void
  }
  getFocusedHeaderColumnId: () => string | null
  setFocusedHeaderColumnId: (updater: Updater<string | null>) => void
}

interface TableState_DataGridClipboard {
  cutCellGrid: (CellPosition | null)[][]
  pasteDialog: PasteDialogState
}

interface TableOptions_DataGridClipboard {
  enablePaste?: boolean
  onClipboardNotice?: (notice: ClipboardNotice) => void
  onCutCellGridChange?: OnChangeFn<(CellPosition | null)[][]>
  onPasteDialogChange?: OnChangeFn<PasteDialogState>
}

interface PasteCellsOptions {
  expandRows?: boolean
}

interface Table_DataGridClipboard {
  getSelectedCells: () => CellPosition[]
  getCutCellGrid: () => (CellPosition | null)[][]
  setCutCellGrid: (updater: Updater<(CellPosition | null)[][]>) => void
  resetCutCellGrid: (defaultState?: boolean) => void
  getPasteDialog: () => PasteDialogState
  setPasteDialog: (updater: Updater<PasteDialogState>) => void
  resetPasteDialog: (defaultState?: boolean) => void
  copySelectedCells: () => GridActionResult
  cutSelectedCells: () => GridActionResult
  pasteCells: (options?: PasteCellsOptions) => GridActionResult
}

interface TableState_DataGridSearch {
  searchOpen: boolean
  searchQuery: string
  searchMatchIndex: number
}

interface TableOptions_DataGridSearch {
  enableSearch?: boolean
  onSearchOpenChange?: OnChangeFn<boolean>
  onSearchQueryChange?: OnChangeFn<string>
  onSearchMatchIndexChange?: OnChangeFn<number>
}

interface Table_DataGridSearch {
  getSearchOpen: () => boolean
  openSearch: () => void
  closeSearch: () => void
  getSearchQuery: () => string
  setSearchQuery: (query: string) => void
  getSearchMatchIndex: () => number
  getSearchMatches: () => CellPosition[]
  getSearchMatchesByRowId: () => MutableHashMap.MutableHashMap<string, HashSet.HashSet<string>>
  getActiveSearchMatch: () => CellPosition | null
  goToNextSearchMatch: () => void
  goToPrevSearchMatch: () => void
}

interface Cell_DataGridSearch {
  getIsSearchMatch: () => boolean
  getIsActiveSearchMatch: () => boolean
}

interface TableState_DataGridPresence {
  cellPresence: CellPresence[]
}

interface TableOptions_DataGridPresence {
  onCellPresenceChange?: OnChangeFn<CellPresence[]>
}

interface Table_DataGridPresence {
  getCellPresence: () => CellPresence[]
  setCellPresence: (updater: Updater<CellPresence[]>) => void
  getCellPresenceByRowId: () => MutableHashMap.MutableHashMap<string, HashMap.HashMap<string, CellPresence>>
}

interface Cell_DataGridPresence {
  getPresence: () => CellPresence | null
}

interface TableState_DataGridSelection {
  cellDragAnchor: CellPosition | null
  contextMenu: ContextMenuState
}

interface TableOptions_DataGridSelection {
  enableSingleCellSelection?: boolean
  enableColumnSelection?: boolean
  onCellDragAnchorChange?: OnChangeFn<CellPosition | null>
  onContextMenuChange?: OnChangeFn<ContextMenuState>
}

interface Table_DataGridSelection {
  getHasCellRangeSelection: () => boolean
  getHasRowSelection: () => boolean
  readonly getIsCellSelected: {
    (columnId: string): (rowId: string) => boolean
    (rowId: string, columnId: string): boolean
  }
  getSelectedRangeCellCount: () => number
  clearSelection: () => void
  clearRowSelection: () => void
  selectAllDataCells: () => void
  extendCellSelectionTo: (cell: CellPosition) => void
  selectColumnCells: (columnId: string) => void
  getCellDragAnchor: () => CellPosition | null
  startCellDrag: (cell: CellPosition) => void
  endCellDrag: () => void
  getContextMenu: () => ContextMenuState
  openContextMenu: (position: { x: number; y: number }) => void
  closeContextMenu: () => void
}

declare module "@tanstack/react-table" {
  interface Plugins {
    dataGridRowHeightFeature: TableFeature
    dataGridCellEditingFeature: TableFeature
    dataGridColumnOrderingFeature: TableFeature
    dataGridDataFeature: TableFeature
    dataGridNavigationFeature: TableFeature
    dataGridClipboardFeature: TableFeature
    dataGridSearchFeature: TableFeature
    dataGridPresenceFeature: TableFeature
    dataGridSelectionFeature: TableFeature
  }

  interface TableState_FeatureMap {
    dataGridRowHeightFeature: TableState_DataGridRowHeight
    dataGridCellEditingFeature: TableState_DataGridCellEditing
    dataGridDataFeature: TableState_DataGridData
    dataGridNavigationFeature: TableState_DataGridNavigation
    dataGridClipboardFeature: TableState_DataGridClipboard
    dataGridSearchFeature: TableState_DataGridSearch
    dataGridPresenceFeature: TableState_DataGridPresence
    dataGridSelectionFeature: TableState_DataGridSelection
  }

  interface TableOptions_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
    dataGridRowHeightFeature: TableOptions_DataGridRowHeight
    dataGridCellEditingFeature: TableOptions_DataGridCellEditing
    dataGridDataFeature: TableOptions_DataGridData<TData>
    dataGridNavigationFeature: TableOptions_DataGridNavigation
    dataGridClipboardFeature: TableOptions_DataGridClipboard
    dataGridSearchFeature: TableOptions_DataGridSearch
    dataGridPresenceFeature: TableOptions_DataGridPresence
    dataGridSelectionFeature: TableOptions_DataGridSelection
  }

  interface ColumnDef_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData
  > {
    dataGridCellEditingFeature: ColumnDef_DataGridCellEditing
    dataGridColumnOrderingFeature: ColumnDef_DataGridColumnOrdering
  }

  interface Table_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
    dataGridRowHeightFeature: Table_DataGridRowHeight
    dataGridCellEditingFeature: Table_DataGridCellEditing
    dataGridDataFeature: Table_DataGridData<TData>
    dataGridNavigationFeature: Table_DataGridNavigation
    dataGridClipboardFeature: Table_DataGridClipboard
    dataGridSearchFeature: Table_DataGridSearch
    dataGridPresenceFeature: Table_DataGridPresence
    dataGridSelectionFeature: Table_DataGridSelection
  }

  interface Column_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
    dataGridCellEditingFeature: Column_DataGridCellEditing
    dataGridColumnOrderingFeature: Column_DataGridColumnOrdering
  }

  interface Cell_FeatureMap {
    dataGridCellEditingFeature: Cell_DataGridCellEditing
    dataGridDataFeature: Cell_DataGridData
    dataGridSearchFeature: Cell_DataGridSearch
    dataGridPresenceFeature: Cell_DataGridPresence
  }
}

const DEFAULT_ROW_HEIGHT: RowHeightValue = "short"

const dataGridRowHeightFeature: TableFeature = {
  getInitialState: (initialState) => ({
    rowHeight: DEFAULT_ROW_HEIGHT,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridRowHeight = {
      onRowHeightChange: makeStateUpdater("rowHeight", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    const setRowHeight = (updater: Updater<RowHeightValue>) => setStateSlice(instance, "rowHeight", updater)

    assignTableAPIs("dataGridRowHeightFeature", table, {
      table_getRowHeight: {
        fn: () => instance.atoms.rowHeight.get()
      },
      table_getRowSize: {
        fn: () => getRowHeightValue(instance.atoms.rowHeight.get())
      },
      table_getRowLineCount: {
        fn: () => getLineCount(instance.atoms.rowHeight.get())
      },
      table_setRowHeight: { fn: setRowHeight },
      table_resetRowHeight: {
        fn: (defaultState?: boolean) =>
          setRowHeight(
            defaultState === true ? DEFAULT_ROW_HEIGHT : (instance.initialState.rowHeight ?? DEFAULT_ROW_HEIGHT)
          )
      }
    })
  }
}

const dataGridCellEditingFeature: TableFeature = {
  getInitialState: (initialState) => ({
    editingCell: null,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridCellEditing = {
      onEditingCellChange: makeStateUpdater("editingCell", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    const setEditingCell = (updater: Updater<EditingCell | null>) => {
      const previous = instance.atoms.editingCell.get()
      const next = typeof updater === "function" ? updater(previous) : updater
      if (previous?.rowId !== next?.rowId || previous?.columnId !== next?.columnId) {
        sealHistory(instance)
      }
      setStateSlice(instance, "editingCell", next)
    }

    assignTableAPIs("dataGridCellEditingFeature", table, {
      table_getEditingCell: {
        fn: () => instance.atoms.editingCell.get()
      },
      table_setEditingCell: { fn: setEditingCell },
      table_resetEditingCell: {
        fn: (defaultState?: boolean) =>
          setEditingCell(defaultState === true ? null : (instance.initialState.editingCell ?? null))
      },
      table_stopEditing: {
        fn: (options?: StopEditingOptions) => {
          if (instance.atoms.editingCell.get() === null) return

          setEditingCell(null)

          const direction = options?.moveToNextRow === true ? "down" : options?.direction
          if (direction !== undefined) instance.navigate(direction, {})
        }
      }
    })
  },
  assignColumnPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridCellEditingFeature", prototype, table, {
      column_getCanEdit: { fn: getCanEditColumn }
    })
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridCellEditingFeature", prototype, table, {
      cell_getCanEdit: {
        fn: (cell: DataGridCellInstance) => getCanEditColumn(cell.column)
      },
      cell_getIsEditing: {
        fn: (cell: DataGridCellInstance) => {
          const editingCell = cell.table.atoms.editingCell.get()
          return editingCell?.rowId === cell.row.id && editingCell.columnId === cell.column.id
        }
      },
      cell_startEditing: {
        fn: (cell: DataGridCellInstance, options?: StartEditingOptions) => {
          if (!getCanEditColumn(cell.column)) return

          const { table } = cell
          table.setFocusedCell(cell.row.id, cell.column.id)
          const editingCell: EditingCell = {
            rowId: cell.row.id,
            columnId: cell.column.id
          }
          if (isFilledText(options?.pendingChar)) {
            editingCell.pendingChar = options.pendingChar
          }
          table.setEditingCell(editingCell)
        }
      }
    })
  }
}

function getCanEditColumn<TData extends RowData>(column: Column<DataGridFeatures, TData>) {
  const { options } = column.table
  return (
    options.readOnly !== true &&
    options.enableCellEditing !== false &&
    column.columnDef.enableCellEditing !== false &&
    !getHasCustomCell(column)
  )
}

const dataGridColumnOrderingFeature: TableFeature = {
  assignColumnPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridColumnOrderingFeature", prototype, table, {
      column_getCanOrder: {
        fn: (column: { columnDef: ColumnDef_DataGridColumnOrdering }) => column.columnDef.enableOrdering !== false
      },
      column_getCanMove: {
        fn: (column: DataGridColumnInstance, step: number) => getMoveTarget(column, step) !== null
      },
      column_move: {
        fn: moveColumn
      }
    })
  }
}

const getMoveTarget: {
  (step: number): (column: DataGridColumnInstance) => DataGridColumnInstance | null
  (column: DataGridColumnInstance, step: number): DataGridColumnInstance | null
} = dual(2, (column: DataGridColumnInstance, step: number): DataGridColumnInstance | null => {
  if (!column.getCanOrder()) return null
  const position = column.getIsPinned() || "center"
  const target = column.table.getPinnedVisibleLeafColumns(position)[column.getIndex(position) + step]
  return target?.getCanOrder() === true ? target : null
})

const moveColumn: {
  (step: number): (column: DataGridColumnInstance) => void
  (column: DataGridColumnInstance, step: number): void
} = dual(2, (column: DataGridColumnInstance, step: number): void => {
  const target = getMoveTarget(column, step)
  if (target === null) return
  const { table } = column
  const position = column.getIsPinned()

  if (position !== false) {
    table.setColumnPinning((prev) => ({
      ...prev,
      [position]: swapItems(prev[position] ?? [], column.id, target.id)
    }))
    return
  }

  const leafColumnIds = A.map(table.getAllLeafColumns(), ({ id }) => id)
  table.setColumnOrder((prev) =>
    swapItems(
      [
        ...A.filter(prev, (id) => A.contains(leafColumnIds, id)),
        ...A.filter(leafColumnIds, (id) => !A.contains(prev, id))
      ],
      column.id,
      target.id
    )
  )
})

const DEFAULT_BATCH_UPDATE_DELAY = Duration.millis(500)
const DEFAULT_MAX_HISTORY = 100
const HISTORY_MERGE_DELAY = Duration.millis(300)

interface IndexedRow {
  row: RowData
  index: number
}

const byIndex: Order.Order<IndexedRow> = Order.mapInput(Order.Number, (row: IndexedRow) => row.index)

interface RowInsert {
  row: RowData
  index?: number
}

interface HistoryEntry {
  changes: CellChange[]
  addedRows: IndexedRow[]
  removedRows: IndexedRow[]
  monotonicNanos: bigint
  editingCellKey?: string | undefined
}

type CellListeners = MutableHashSet.MutableHashSet<() => void>
type RowValues = Record<string, unknown>

interface CellUpdateStore {
  listeners: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, CellListeners>>
  queued: MutableHashMap.MutableHashMap<string, RowValues>
  deferred: MutableHashMap.MutableHashMap<string, RowValues>
  lateKeys: MutableHashSet.MutableHashSet<string>
  pending: MutableHashSet.MutableHashSet<string>
  copies: MutableHashMap.MutableHashMap<string, { base: unknown; copy: RowValues }>
  notify: MutableHashSet.MutableHashSet<CellListeners>
  recordedCells: MutableHashMap.MutableHashMap<string, MutableHashSet.MutableHashSet<string>>
  reported: { from: readonly RowData[]; data: RowData[] } | null
  undoStack: HistoryEntry[]
  redoStack: HistoryEntry[]
  isHistorySealed: boolean
  rowIndexes: WeakMap<readonly RowData[], MutableHashMap.MutableHashMap<string, number>>
  reason: DataChangeReason | null
  isFrameScheduled: boolean
  frameHandle: Fiber.Fiber<void> | number
  commitTimer: Fiber.Fiber<void> | null
}

const dataGridDataFeature: TableFeature = {
  getInitialState: (initialState) => ({
    undoRedo: { canUndo: false, canRedo: false },
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: Pick<TableOptions_DataGridData<RowData>, "onUndoRedoChange"> = {
      onUndoRedoChange: makeStateUpdater("undoRedo", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    assignTableAPIs("dataGridDataFeature", table, {
      table_getIsReadOnly: {
        fn: () => instance.options.readOnly === true
      },
      table_updateCells: {
        fn: dual(2, (updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[], options: UpdateCellsOptions): void =>
          updateCells(instance, updates, options)
        )
      },
      table_commitCellUpdates: {
        fn: () => commitCellUpdates(instance, getCellUpdateStore(instance))
      },
      table_subscribeCell: {
        fn: dual(3, (rowId: string, columnId: string, listener: () => void): (() => void) =>
          subscribeCell(instance, rowId, columnId, listener)
        )
      },
      table_clearCells: {
        fn: (cells: CellPosition[]) =>
          updateEditableCells(
            instance,
            A.map(cells, ({ rowId, columnId }) => ({
              rowId,
              columnId,
              value: getEmptyValueForColumn(instance, columnId)
            }))
          )
      },
      table_addRows: {
        fn: dual(2, (rows: RowData[], options: AddRowsOptions): string[] =>
          runWithReason(instance, "add-rows", () => addRows(instance, rows, options))
        )
      },
      table_deleteRows: {
        fn: (rowIds: string[]) => runWithReason(instance, "delete-rows", () => deleteRows(instance, rowIds))
      },
      table_undo: {
        fn: () => runWithReason(instance, "undo", () => undo(instance))
      },
      table_redo: {
        fn: () => runWithReason(instance, "redo", () => redo(instance))
      },
      table_getCanUndo: {
        fn: () => instance.atoms.undoRedo.get().canUndo && !getIsHistoryStale(instance, getCellUpdateStore(instance))
      },
      table_getCanRedo: {
        fn: () => instance.atoms.undoRedo.get().canRedo && !getIsHistoryStale(instance, getCellUpdateStore(instance))
      },
      table_clearHistory: {
        fn: () => clearHistory(instance)
      },
      table_autoResetHistory: {
        fn: () => autoResetHistory(instance)
      }
    })
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridDataFeature", prototype, table, {
      cell_setValue: {
        fn: (cell: DataGridCellInstance, value: unknown) =>
          updateEditableCells(cell.table, {
            rowId: cell.row.id,
            columnId: cell.column.id,
            value
          })
      },
      cell_clearValue: {
        fn: (cell: DataGridCellInstance) => {
          const { table } = cell
          updateEditableCells(table, {
            rowId: cell.row.id,
            columnId: cell.column.id,
            value: getEmptyValueForColumn(table, cell.column.id)
          })
        }
      }
    })
  }
}

const subscribeCell: {
  (rowId: string, columnId: string, listener: () => void): (table: DataGridInstance) => () => void
  (table: DataGridInstance, rowId: string, columnId: string, listener: () => void): () => void
} = dual(4, (table: DataGridInstance, rowId: string, columnId: string, listener: () => void): (() => void) => {
  const store = getCellUpdateStore(table)
  const { listeners } = store

  const deferred = MutableHashMap.get(store.deferred, rowId)
  if (O.isSome(deferred)) {
    const waiting = deferred.value
    MutableHashMap.remove(store.deferred, rowId)
    const current = table.getCoreRowModel().rowsById[rowId]?.original as RowValues | undefined
    let isRowChanged = false
    for (const changedColumnId in waiting) {
      if (!Object.is(current?.[changedColumnId], waiting[changedColumnId])) {
        MutableHashSet.add(store.lateKeys, getCellKey(rowId, changedColumnId))
        isRowChanged = true
      }
    }
    if (isRowChanged) {
      for (const dependentColumnId of getDependentColumnIds(table)) {
        MutableHashSet.add(store.lateKeys, getCellKey(rowId, dependentColumnId))
      }
    }
    applyRowValues(table, store, MutableHashMap.make([rowId, waiting]))
  }

  const rowListeners = entryOf(listeners, rowId, () => MutableHashMap.empty<string, CellListeners>())
  // Local change: marked by reference, for it is a member of `store.notify`, and Effect's sets compare an unmarked
  // object (two empty sets of listeners, say) by its fields.
  const cellListeners = entryOf(rowListeners, columnId, () => Eq.byReferenceUnsafe(MutableHashSet.empty<() => void>()))
  MutableHashSet.add(cellListeners, listener)
  if (MutableHashSet.size(store.lateKeys) > 0) {
    const cellKey = getCellKey(rowId, columnId)
    if (MutableHashSet.has(store.lateKeys, cellKey)) {
      MutableHashSet.remove(store.lateKeys, cellKey)
      listener()
    }
  }
  return () => {
    MutableHashSet.remove(cellListeners, listener)
    if (MutableHashSet.size(cellListeners) > 0) return
    MutableHashMap.remove(rowListeners, columnId)
    if (MutableHashMap.isEmpty(rowListeners)) MutableHashMap.remove(listeners, rowId)
  }
})

// Local change: the entry of `map` at `key`, made by `make` and set there when it has none, for upstream's `get`
// followed by a `set` when it found nothing.
const entryOf: {
  <K, V>(key: K, make: () => V): (map: MutableHashMap.MutableHashMap<K, V>) => V
  <K, V>(map: MutableHashMap.MutableHashMap<K, V>, key: K, make: () => V): V
} = dual(3, <K, V>(map: MutableHashMap.MutableHashMap<K, V>, key: K, make: () => V): V =>
  O.match(MutableHashMap.get(map, key), {
    onNone: () => {
      const made = make()
      MutableHashMap.set(map, key, made)
      return made
    },
    onSome: identity
  })
)

const cellUpdateStores = new WeakMap<object, CellUpdateStore>()

function getCellUpdateStore(table: DataGridInstance) {
  let store = cellUpdateStores.get(table)
  if (store === undefined) {
    store = {
      listeners: MutableHashMap.empty(),
      queued: MutableHashMap.empty(),
      deferred: MutableHashMap.empty(),
      lateKeys: MutableHashSet.empty(),
      pending: MutableHashSet.empty(),
      copies: MutableHashMap.empty(),
      notify: MutableHashSet.empty(),
      recordedCells: MutableHashMap.empty(),
      rowIndexes: new WeakMap(),
      reason: null,
      reported: null,
      undoStack: [],
      redoStack: [],
      isHistorySealed: false,
      isFrameScheduled: false,
      frameHandle: 0,
      commitTimer: null
    }
    cellUpdateStores.set(table, store)
  }
  return store
}

const dependentColumnIdsCache = new WeakMap<object, string[]>()

function getDependentColumnIds(table: DataGridInstance) {
  const columns = table.getAllLeafColumns()
  let columnIds = dependentColumnIdsCache.get(columns)
  if (columnIds === undefined) {
    columnIds = []
    for (const column of columns) {
      const { accessorKey } = column.columnDef as { accessorKey?: unknown }
      if (accessorKey !== column.id || getHasCustomCell(column)) {
        columnIds.push(column.id)
      }
    }
    dependentColumnIdsCache.set(columns, columnIds)
  }
  return columnIds
}

const applyRowValues: {
  (store: CellUpdateStore, rows: MutableHashMap.MutableHashMap<string, RowValues>): (table: DataGridInstance) => void
  (table: DataGridInstance, store: CellUpdateStore, rows: MutableHashMap.MutableHashMap<string, RowValues>): void
} = dual(
  3,
  (table: DataGridInstance, store: CellUpdateStore, rows: MutableHashMap.MutableHashMap<string, RowValues>): void => {
    const coreRowsById = table.getCoreRowModel().rowsById
    const shownRowsById = table.getRowModel().rowsById
    let dependentColumnIds: string[] | undefined

    for (const [rowId, values] of rows) {
      const row = coreRowsById[rowId]
      if (row === undefined) continue

      const current = row.original as RowValues
      const listening = MutableHashMap.get(store.listeners, rowId)
      let copy: RowValues | null = null

      if (O.isSome(listening)) {
        const rowListeners = listening.value
        for (const columnId in values) {
          const value = values[columnId]
          if (Object.is(current[columnId], value)) continue
          copy ??= getRowCopy(store, rowId, current)
          copy[columnId] = value
          const cellListeners = MutableHashMap.get(rowListeners, columnId)
          if (O.isSome(cellListeners)) MutableHashSet.add(store.notify, cellListeners.value)
        }
        if (copy === null) continue
        dependentColumnIds ??= getDependentColumnIds(table)
        for (const dependentColumnId of dependentColumnIds) {
          const cellListeners = MutableHashMap.get(rowListeners, dependentColumnId)
          if (O.isSome(cellListeners)) MutableHashSet.add(store.notify, cellListeners.value)
        }
      } else {
        copy = Object.assign(getRowCopy(store, rowId, current), values)
      }

      const shownRow = shownRowsById[rowId]
      for (const target of shownRow !== undefined && shownRow !== row ? [row, shownRow] : [row]) {
        target.original = copy
        patchedRows.add(target)
        if (getHasKeys(target._valuesCache)) {
          target._valuesCache = makeObjectMap()
        }
        if (getHasKeys(target._uniqueValuesCache)) {
          target._uniqueValuesCache = makeObjectMap()
        }
      }
    }
  }
)

const getRowCopy: {
  (rowId: string, current: RowValues): (store: CellUpdateStore) => RowValues
  (store: CellUpdateStore, rowId: string, current: RowValues): RowValues
} = dual(3, (store: CellUpdateStore, rowId: string, current: RowValues): RowValues => {
  const shown = MutableHashMap.get(store.copies, rowId)
  const copy = { ...current }
  MutableHashMap.set(store.copies, rowId, {
    base: O.isSome(shown) && current === shown.value.copy ? shown.value.base : current,
    copy
  })
  MutableHashSet.add(store.pending, rowId)
  return copy
})

function getHasKeys(object: object) {
  for (const _ in object) return true
  return false
}

const updateEditableCells: {
  (updates: CellUpdate | CellUpdate[]): (table: DataGridInstance) => void
  (table: DataGridInstance, updates: CellUpdate | CellUpdate[]): void
} = dual(2, (table: DataGridInstance, updates: CellUpdate | CellUpdate[]): void => {
  if (table.options.readOnly === true) return
  const updateArray = A.isArray(updates) ? updates : [updates]
  runWithReason(table, "edit", () =>
    updateCells(
      table,
      A.filter(updateArray, ({ columnId }) => getCanEditCell(table, columnId)),
      {}
    )
  )
})

const runWithReason: {
  <T>(reason: DataChangeReason, fn: () => T): (table: DataGridInstance) => T
  <T>(table: DataGridInstance, reason: DataChangeReason, fn: () => T): T
} = dual(3, <T>(table: DataGridInstance, reason: DataChangeReason, fn: () => T): T => {
  const store = getCellUpdateStore(table)
  if (store.reason !== null) return fn()
  commitCellUpdates(table, store)
  store.reason = reason
  // Local change: `Result.try` where upstream has `try` and `finally`. The reason is cleared whether `fn` returns or
  // throws, and what it threw is thrown on unchanged, as upstream's `finally` did.
  const outcome = Result.try({ try: fn, catch: (thrown) => ({ thrown }) })
  store.reason = null
  return Result.getOrThrowWith(outcome, ({ thrown }) => thrown)
})

const commitCellUpdates: {
  (store: CellUpdateStore): (table: DataGridInstance) => void
  (table: DataGridInstance, store: CellUpdateStore): void
} = dual(2, (table: DataGridInstance, store: CellUpdateStore): void => {
  if (store.commitTimer !== null) {
    pageRuntime().runFork(Fiber.interrupt(store.commitTimer))
    store.commitTimer = null
  }
  flushCellUpdates(table, store, { isComplete: true })
  if (MutableHashSet.size(store.pending) === 0) {
    MutableHashMap.clear(store.recordedCells)
    return
  }

  if (table.options.onDataChange == null) {
    MutableHashSet.clear(store.pending)
    MutableHashMap.clear(store.copies)
    MutableHashMap.clear(store.recordedCells)
    MutableHashSet.clear(store.lateKeys)
    return
  }

  const rowsById = table.getCoreRowModel().rowsById
  const data = getCurrentData(table, store)
  const nextData = [...data]
  const changes: CellChange[] = []
  const recordedChanges: CellChange[] = []
  for (const rowId of store.pending) {
    const copied = MutableHashMap.get(store.copies, rowId)
    const index = getDataIndex(table, data, rowId)
    if (O.isNone(copied) || index === -1) continue
    const shown = copied.value
    const base = shown.base as RowValues
    const dataRow = (data[index] ?? rowsById[rowId]?.original) as RowValues
    const recordedColumnIds = MutableHashMap.get(store.recordedCells, rowId)
    const isSameBase = shown.base === dataRow
    const nextRow = isSameBase ? shown.copy : { ...dataRow }
    let isRowChanged = false
    for (const columnId in shown.copy) {
      const newValue = shown.copy[columnId]
      if (Object.is(newValue, base[columnId])) continue
      if (!isSameBase) nextRow[columnId] = newValue
      if (Object.is(newValue, dataRow[columnId])) continue
      const change = {
        rowId,
        columnId,
        previousValue: dataRow[columnId],
        newValue
      }
      changes.push(change)
      if (O.isSome(recordedColumnIds) && MutableHashSet.has(recordedColumnIds.value, columnId)) {
        recordedChanges.push(change)
      }
      isRowChanged = true
    }
    if (isRowChanged) nextData[index] = nextRow
  }
  MutableHashSet.clear(store.pending)
  MutableHashMap.clear(store.copies)
  MutableHashMap.clear(store.recordedCells)
  MutableHashSet.clear(store.lateKeys)
  if (A.isReadonlyArrayEmpty(changes)) return

  reportDataChange(table, store, nextData, {
    changes,
    addedRows: [],
    removedRows: []
  })
  if (A.isReadonlyArrayNonEmpty(recordedChanges)) {
    pushHistory(table, store, {
      changes: recordedChanges,
      addedRows: [],
      removedRows: [],
      monotonicNanos: pageRuntime().runSync(Clock.monotonicTimeNanos),
      editingCellKey: getEditingCellKey(table, recordedChanges)
    })
  }
})

type FlushCellUpdatesOptions = { readonly isComplete?: boolean | undefined }

const flushCellUpdates: {
  (store: CellUpdateStore, options: FlushCellUpdatesOptions): (table: DataGridInstance) => void
  (table: DataGridInstance, store: CellUpdateStore, options: FlushCellUpdatesOptions): void
} = dual(
  3,
  (table: DataGridInstance, store: CellUpdateStore, { isComplete = false }: FlushCellUpdatesOptions): void => {
    if (store.isFrameScheduled) {
      cancelFrame(store.frameHandle)
      store.isFrameScheduled = false
    }
    if (MutableHashMap.size(store.queued) > 0) {
      const shown = MutableHashMap.empty<string, RowValues>()
      for (const [rowId, values] of store.queued) {
        const waiting = MutableHashMap.get(store.deferred, rowId)
        if (O.isSome(waiting)) Object.assign(waiting.value, values)
        if (isComplete || MutableHashMap.has(store.listeners, rowId)) {
          MutableHashMap.set(shown, rowId, O.match(waiting, { onNone: () => values, onSome: identity }))
          if (O.isSome(waiting)) MutableHashMap.remove(store.deferred, rowId)
        } else if (O.isNone(waiting)) {
          MutableHashMap.set(store.deferred, rowId, values)
        }
      }
      MutableHashMap.clear(store.queued)
      applyRowValues(table, store, shown)
    }
    if (isComplete && MutableHashMap.size(store.deferred) > 0) {
      applyRowValues(table, store, store.deferred)
      MutableHashMap.clear(store.deferred)
    }
    notifyCells(store)
  }
)

// Local change: a frame is a number from `requestAnimationFrame`, or the fiber `runAfter` started where the platform
// has none (upstream's `setTimeout`), interrupted to cancel it.
function cancelFrame(handle: Fiber.Fiber<void> | number) {
  if (typeof handle === "number") {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(handle)
  } else {
    pageRuntime().runFork(Fiber.interrupt(handle))
  }
}

// Local change: an Effect fiber that runs `run` after the given delay, for upstream's `setTimeout`;
// interrupting the fiber cancels the wait.
const runAfter: {
  (delay: Duration.Duration): (run: () => void) => Fiber.Fiber<void>
  (run: () => void, delay: Duration.Duration): Fiber.Fiber<void>
} = dual(2, (run: () => void, delay: Duration.Duration): Fiber.Fiber<void> =>
  pageRuntime().runFork(delay.pipe(Effect.sleep, Effect.andThen(Effect.sync(run))))
)

function notifyCells(store: CellUpdateStore) {
  const notify = A.fromIterable(store.notify)
  MutableHashSet.clear(store.notify)
  for (const cellListeners of notify) {
    for (const listener of cellListeners) listener()
  }
}

const getCurrentData: {
  (store: CellUpdateStore): (table: DataGridInstance) => readonly RowData[]
  (table: DataGridInstance, store: CellUpdateStore): readonly RowData[]
} = dual(2, (table: DataGridInstance, store: CellUpdateStore): readonly RowData[] => {
  const { data } = table.options
  return store.reported?.from === data ? store.reported.data : data
})

const getDataIndex: {
  (data: readonly RowData[], rowId: string): (table: DataGridInstance) => number
  (table: DataGridInstance, data: readonly RowData[], rowId: string): number
} = dual(3, (table: DataGridInstance, data: readonly RowData[], rowId: string): number => {
  if (data === table.options.data) {
    return table.getCoreRowModel().rowsById[rowId]?.index ?? -1
  }
  const { rowIndexes } = getCellUpdateStore(table)
  let indexes = rowIndexes.get(data)
  if (indexes === undefined) {
    indexes = MutableHashMap.empty()
    for (let index = 0; index < data.length; index++) {
      const row = data[index]
      if (row !== undefined) MutableHashMap.set(indexes, table.getRowId(row, index), index)
    }
    rowIndexes.set(data, indexes)
  }
  return O.match(MutableHashMap.get(indexes, rowId), { onNone: () => -1, onSome: identity })
})

const reportDataChange: {
  (
    store: CellUpdateStore,
    nextData: RowData[],
    details: Omit<DataChangeDetails<RowData>, "reason">
  ): (table: DataGridInstance) => void
  (
    table: DataGridInstance,
    store: CellUpdateStore,
    nextData: RowData[],
    details: Omit<DataChangeDetails<RowData>, "reason">
  ): void
} = dual(
  4,
  (
    table: DataGridInstance,
    store: CellUpdateStore,
    nextData: RowData[],
    details: Omit<DataChangeDetails<RowData>, "reason">
  ): void => {
    store.reported = { from: table.options.data, data: nextData }
    table.options.onDataChange?.(nextData, {
      reason: store.reason ?? "update-cells",
      ...details
    })
  }
)

const pushHistory: {
  (store: CellUpdateStore, entry: HistoryEntry): (table: DataGridInstance) => void
  (table: DataGridInstance, store: CellUpdateStore, entry: HistoryEntry): void
} = dual(3, (table: DataGridInstance, store: CellUpdateStore, entry: HistoryEntry): void => {
  if (!getIsUndoRedoEnabled(table)) return
  const last = O.getOrUndefined(A.last(store.undoStack))
  const byKey = MutableHashMap.empty<string, CellChange>()
  if (P.isNotUndefined(last)) {
    for (const change of last.changes) MutableHashMap.set(byKey, getCellKey(change.rowId, change.columnId), change)
  }

  if (
    last !== undefined &&
    !store.isHistorySealed &&
    getIsCellsOnly(last) &&
    getIsCellsOnly(entry) &&
    (Duration.isLessThan(Duration.nanos(entry.monotonicNanos - last.monotonicNanos), HISTORY_MERGE_DELAY) ||
      (entry.editingCellKey !== undefined && entry.editingCellKey === last.editingCellKey)) &&
    A.every(entry.changes, (change) => MutableHashMap.has(byKey, getCellKey(change.rowId, change.columnId)))
  ) {
    for (const change of entry.changes) {
      const key = getCellKey(change.rowId, change.columnId)
      MutableHashMap.set(
        byKey,
        key,
        O.match(MutableHashMap.get(byKey, key), {
          onNone: () => change,
          onSome: (existing) => ({ ...existing, newValue: change.newValue })
        })
      )
    }
    last.changes = byKey.pipe(
      MutableHashMap.values,
      A.fromIterable,
      A.filter((change) => !Object.is(change.previousValue, change.newValue))
    )
    last.monotonicNanos = entry.monotonicNanos
    if (A.isReadonlyArrayEmpty(last.changes)) store.undoStack.pop()
  } else {
    store.undoStack.push(entry)
    const maxHistory = table.options.maxHistory ?? DEFAULT_MAX_HISTORY
    if (store.undoStack.length > maxHistory) store.undoStack.shift()
  }

  store.isHistorySealed = false
  store.redoStack = []
  setUndoRedoState(table, store)
})

const getEditingCellKey: {
  (changes: CellChange[]): (table: DataGridInstance) => string | undefined
  (table: DataGridInstance, changes: CellChange[]): string | undefined
} = dual(2, (table: DataGridInstance, changes: CellChange[]): string | undefined => {
  const editingCell = table.atoms.editingCell.get()
  const [change] = changes
  if (
    change === undefined ||
    changes.length !== 1 ||
    change.rowId !== editingCell?.rowId ||
    change.columnId !== editingCell.columnId
  ) {
    return undefined
  }
  return getCellKey(change.rowId, change.columnId)
})

function sealHistory(table: DataGridInstance) {
  getCellUpdateStore(table).isHistorySealed = true
}

function getIsUndoRedoEnabled(table: DataGridInstance) {
  const { enableUndoRedo, readOnly } = table.options
  return enableUndoRedo ?? readOnly !== true
}

function getIsCellsOnly(step: HistoryEntry) {
  return A.isReadonlyArrayEmpty(step.addedRows) && A.isReadonlyArrayEmpty(step.removedRows)
}

const setUndoRedoState: {
  (store: CellUpdateStore): (table: DataGridInstance) => void
  (table: DataGridInstance, store: CellUpdateStore): void
} = dual(2, (table: DataGridInstance, store: CellUpdateStore): void => {
  const canUndo = A.isReadonlyArrayNonEmpty(store.undoStack)
  const canRedo = A.isReadonlyArrayNonEmpty(store.redoStack)
  const current = table.atoms.undoRedo?.get()
  if (current?.canUndo === canUndo && current.canRedo === canRedo) return
  setStateSlice(table, "undoRedo", { canUndo, canRedo })
})

const getCanEditCell: {
  (columnId: string): (table: DataGridInstance) => boolean
  (table: DataGridInstance, columnId: string): boolean
} = dual(2, (table: DataGridInstance, columnId: string): boolean => {
  const column = table.getAllFlatColumnsById()[columnId]
  return column !== undefined
    ? column.getCanEdit()
    : table.options.readOnly !== true && table.options.enableCellEditing !== false
})

const getEmptyValueForColumn: {
  (columnId: string): (table: DataGridInstance) => unknown
  (table: DataGridInstance, columnId: string): unknown
} = dual(2, (table: DataGridInstance, columnId: string): unknown => {
  const column = table.getAllFlatColumnsById()[columnId]
  return getEmptyCellValue(column?.columnDef.meta?.variant)
})

const addRows: {
  (rows: readonly RowData[], options: AddRowsOptions): (table: DataGridInstance) => string[]
  (table: DataGridInstance, rows: readonly RowData[], options: AddRowsOptions): string[]
} = dual(
  3,
  (table: DataGridInstance, rows: readonly RowData[], { afterRowId, beforeRowId }: AddRowsOptions): string[] => {
    const store = getCellUpdateStore(table)
    const data = getCurrentData(table, store)

    let index = data.length
    const anchorRowId = afterRowId ?? beforeRowId
    if (anchorRowId !== undefined) {
      const anchorIndex = getDataIndex(table, data, anchorRowId)
      if (anchorIndex !== -1) {
        index = afterRowId === undefined ? anchorIndex : anchorIndex + 1
      }
    }

    return A.map(
      applyRowChanges(
        table,
        store,
        A.map(rows, (row, offset) => ({ row, index: index + offset })),
        [],
        {}
      ),
      ({ row, index: rowIndex }) => table.getRowId(row, rowIndex)
    )
  }
)

type ApplyRowChangesOptions = { readonly history?: boolean | undefined }

const applyRowChanges: {
  (
    store: CellUpdateStore,
    inserts: readonly RowInsert[],
    removedRowIds: readonly string[],
    options: ApplyRowChangesOptions
  ): (table: DataGridInstance) => IndexedRow[]
  (
    table: DataGridInstance,
    store: CellUpdateStore,
    inserts: readonly RowInsert[],
    removedRowIds: readonly string[],
    options: ApplyRowChangesOptions
  ): IndexedRow[]
} = dual(
  5,
  (
    table: DataGridInstance,
    store: CellUpdateStore,
    inserts: readonly RowInsert[],
    removedRowIds: readonly string[],
    { history = true }: ApplyRowChangesOptions
  ): IndexedRow[] => {
    commitCellUpdates(table, store)
    const data = getCurrentData(table, store)

    const foundRows: IndexedRow[] = []
    for (const rowId of removedRowIds) {
      const index = getDataIndex(table, data, rowId)
      const row = data[index]
      if (index !== -1 && row !== undefined) foundRows.push({ row, index })
    }
    const removedRows = A.sort(foundRows, byIndex)

    let remaining: RowData[] = [...data]
    if (A.isReadonlyArrayNonEmpty(removedRows)) {
      const removedIndexes = MutableHashSet.fromIterable(A.map(removedRows, ({ index }) => index))
      remaining = A.filter(data, (_, index) => !MutableHashSet.has(removedIndexes, index))
    }

    const addedRows: IndexedRow[] = A.sort(
      A.map(inserts, ({ row, index }) => ({
        row,
        index: Math.max(0, index ?? Number.POSITIVE_INFINITY)
      })),
      byIndex
    )
    const nextData: RowData[] = []
    let insertAt = 0
    for (let index = 0; index <= remaining.length; index++) {
      while (insertAt < addedRows.length) {
        const insert = addedRows[insertAt]
        if (insert === undefined || insert.index > nextData.length) break
        insert.index = nextData.length
        nextData.push(insert.row)
        insertAt++
      }
      if (index < remaining.length) nextData.push(remaining[index] as RowData)
    }
    for (; insertAt < addedRows.length; insertAt++) {
      const insert = addedRows[insertAt]
      if (insert === undefined) continue
      insert.index = nextData.length
      nextData.push(insert.row)
    }

    if (A.isReadonlyArrayEmpty(addedRows) && A.isReadonlyArrayEmpty(removedRows)) return addedRows
    rowChangeHints.set(nextData, {
      from: data,
      removedIndexes: A.map(removedRows, ({ index }) => index),
      insertedIndexes: A.map(addedRows, ({ index }) => index)
    })
    reportDataChange(table, store, nextData, {
      changes: [],
      addedRows: A.map(addedRows, ({ row }) => row),
      removedRows: A.map(removedRows, ({ row }) => row)
    })
    if (history) {
      pushHistory(table, store, {
        changes: [],
        addedRows,
        removedRows,
        monotonicNanos: pageRuntime().runSync(Clock.monotonicTimeNanos)
      })
      store.isHistorySealed = true
    }
    return addedRows
  }
)

const deleteRows: {
  (rowIds: string[]): (table: DataGridInstance) => void
  (table: DataGridInstance, rowIds: string[]): void
} = dual(2, (table: DataGridInstance, rowIds: string[]): void => {
  if (A.isReadonlyArrayEmpty(rowIds)) return

  const rowIdSet = MutableHashSet.fromIterable(rowIds)
  const rows = table.getRowModel().rows
  const deletedRows: typeof rows = []
  let firstDeletedIndex = -1
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]
    if (row === undefined || !MutableHashSet.has(rowIdSet, row.id)) continue
    if (firstDeletedIndex === -1) firstDeletedIndex = index
    deletedRows.push(row)
  }
  if (firstDeletedIndex === -1) return

  let nextFocusedRow = rows[firstDeletedIndex - 1]
  for (let index = firstDeletedIndex + 1; index < rows.length; index++) {
    const row = rows[index]
    if (row !== undefined && !MutableHashSet.has(rowIdSet, row.id)) {
      nextFocusedRow = row
      break
    }
  }
  const focusedColumn = table.getFocusedCell()?.column
  const focusedColumnId =
    focusedColumn !== undefined && !getIsDataColumn(focusedColumn)
      ? O.getOrUndefined(A.findFirst(table.getVisibleLeafColumns(), (column) => getIsDataColumn(column)))?.id
      : focusedColumn?.id

  applyRowChanges(
    table,
    getCellUpdateStore(table),
    [],
    A.map(deletedRows, (row) => row.id),
    {}
  )

  table.resetEditingCell(true)
  table.resetRowSelection(true)
  if (nextFocusedRow !== undefined && isFilledText(focusedColumnId)) {
    table.setFocusedCell(nextFocusedRow.id, focusedColumnId)
    table.options.onCellFocus?.({
      rowId: nextFocusedRow.id,
      columnId: focusedColumnId
    })
  } else {
    table.resetCellSelection(true)
  }
})

function undo(table: DataGridInstance) {
  const store = getCellUpdateStore(table)
  if (getIsHistoryStale(table, store)) {
    clearHistory(table)
    return 0
  }
  const entry = store.undoStack.pop()
  if (entry === undefined) return 0
  const count = applyHistoryEntry(table, store, entry, true)
  store.redoStack.push(entry)
  store.isHistorySealed = true
  setUndoRedoState(table, store)
  return count
}

const getIsHistoryStale: {
  (store: CellUpdateStore): (table: DataGridInstance) => boolean
  (table: DataGridInstance, store: CellUpdateStore): boolean
} = dual(
  2,
  (table: DataGridInstance, store: CellUpdateStore): boolean =>
    table.options.getRowId == null && store.reported !== null && getCurrentData(table, store) !== store.reported.data
)

function clearHistory(table: DataGridInstance) {
  const store = getCellUpdateStore(table)
  store.undoStack = []
  store.redoStack = []
  setUndoRedoState(table, store)
}

const applyHistoryEntry: {
  (store: CellUpdateStore, entry: HistoryEntry, isUndo: boolean): (table: DataGridInstance) => number
  (table: DataGridInstance, store: CellUpdateStore, entry: HistoryEntry, isUndo: boolean): number
} = dual(4, (table: DataGridInstance, store: CellUpdateStore, entry: HistoryEntry, isUndo: boolean): number => {
  const applyCells = () =>
    updateCells(
      table,
      A.map(entry.changes, ({ rowId, columnId, previousValue, newValue }) => ({
        rowId,
        columnId,
        value: isUndo ? previousValue : newValue
      })),
      { history: false }
    )
  const getRowIds = (rows: IndexedRow[]) => A.map(rows, ({ row, index }) => table.getRowId(row, index))
  const getMissingRows = (rows: IndexedRow[]) => {
    if (table.options.getRowId == null) return rows
    const data = getCurrentData(table, store)
    return A.filter(rows, ({ row, index }) => getDataIndex(table, data, table.getRowId(row, index)) === -1)
  }
  const applyRows = () =>
    isUndo
      ? applyRowChanges(table, store, getMissingRows(entry.removedRows), getRowIds(entry.addedRows), { history: false })
      : applyRowChanges(table, store, getMissingRows(entry.addedRows), getRowIds(entry.removedRows), { history: false })

  if (isUndo) {
    applyCells()
    applyRows()
  } else {
    applyRows()
    applyCells()
  }
  return entry.changes.length + entry.addedRows.length + entry.removedRows.length
})

const updateCells: {
  (
    updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
    options: UpdateCellsOptions
  ): (table: DataGridInstance) => void
  (
    table: DataGridInstance,
    updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
    options: UpdateCellsOptions
  ): void
} = dual(
  3,
  (
    table: DataGridInstance,
    updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
    options: UpdateCellsOptions
  ): void => {
    const updateArray = A.isArray(updates) ? updates : [updates]
    if (A.isReadonlyArrayEmpty(updateArray)) return
    const store = getCellUpdateStore(table)

    if (options?.history ?? options?.batch !== true) {
      for (const update of updateArray) {
        const columnIds = entryOf(store.recordedCells, update.rowId, () => MutableHashSet.empty<string>())
        if ("values" in update) {
          for (const columnId in update.values) MutableHashSet.add(columnIds, columnId)
        } else {
          MutableHashSet.add(columnIds, update.columnId)
        }
      }
    }

    if (options?.batch === true) {
      mergeUpdates(updateArray, (rowId) => (MutableHashMap.has(store.listeners, rowId) ? store.queued : store.deferred))
      if (MutableHashMap.size(store.queued) > 0 && !store.isFrameScheduled) {
        store.isFrameScheduled = true
        store.frameHandle = requestFrame(() => {
          store.isFrameScheduled = false
          flushCellUpdates(table, store, {})
        })
      }
      store.commitTimer ??= runAfter(
        () => {
          store.commitTimer = null
          commitCellUpdates(table, store)
        },
        O.getOrElse(
          O.map(O.fromUndefinedOr(table.options.batchUpdateDelay), Duration.millis),
          () => DEFAULT_BATCH_UPDATE_DELAY
        )
      )
      return
    }

    flushCellUpdates(table, store, { isComplete: true })
    const rows = MutableHashMap.empty<string, RowValues>()
    mergeUpdates(updateArray, () => rows)
    applyRowValues(table, store, rows)
    commitCellUpdates(table, store)
  }
)

const mergeUpdates: {
  (
    getTarget: (rowId: string) => MutableHashMap.MutableHashMap<string, RowValues>
  ): (updates: (CellUpdate | RowUpdate)[]) => void
  (
    updates: (CellUpdate | RowUpdate)[],
    getTarget: (rowId: string) => MutableHashMap.MutableHashMap<string, RowValues>
  ): void
} = dual(
  2,
  (
    updates: (CellUpdate | RowUpdate)[],
    getTarget: (rowId: string) => MutableHashMap.MutableHashMap<string, RowValues>
  ): void => {
    for (const update of updates) {
      const values = entryOf(getTarget(update.rowId), update.rowId, (): RowValues => ({}))
      if ("values" in update) Object.assign(values, update.values)
      else values[update.columnId] = update.value
    }
  }
)

function requestFrame(callback: () => void) {
  return typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(callback)
    : runAfter(callback, Duration.millis(16))
}

function redo(table: DataGridInstance) {
  const store = getCellUpdateStore(table)
  if (getIsHistoryStale(table, store)) {
    clearHistory(table)
    return 0
  }
  const entry = store.redoStack.pop()
  if (entry === undefined) return 0
  const count = applyHistoryEntry(table, store, entry, false)
  store.undoStack.push(entry)
  store.isHistorySealed = true
  setUndoRedoState(table, store)
  return count
}

function autoResetHistory(table: DataGridInstance) {
  if (getIsHistoryStale(table, getCellUpdateStore(table))) clearHistory(table)
}

const DEFAULT_PAGE_SIZE = 10
const HORIZONTAL_PAGE_SIZE = 5

const dataGridNavigationFeature: TableFeature = {
  getInitialState: (initialState) => ({
    focusedHeaderColumnId: null,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridNavigation = {
      onFocusedHeaderColumnIdChange: makeStateUpdater("focusedHeaderColumnId", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    assignTableAPIs("dataGridNavigationFeature", table, {
      table_getNavigationTarget: {
        fn: dual(
          3,
          (from: CellPosition, direction: NavigationDirection, options: NavigateOptions): CellPosition | null =>
            getNavigationTarget(instance, from, direction, options)
        )
      },
      table_navigate: {
        fn: dual(2, (direction: NavigationDirection, options: NavigateOptions): CellPosition | null =>
          navigate(instance, direction, options)
        )
      },
      table_scrollToCell: {
        fn: dual(2, (rowId: string, columnId: string): void => instance.options.onCellScroll?.({ rowId, columnId }))
      },
      table_getFocusedHeaderColumnId: {
        fn: () => instance.atoms.focusedHeaderColumnId.get()
      },
      table_setFocusedHeaderColumnId: {
        fn: (updater: Updater<string | null>) => setStateSlice(instance, "focusedHeaderColumnId", updater)
      }
    })
  }
}

const navigate: {
  (direction: NavigationDirection, options: NavigateOptions): (table: DataGridInstance) => CellPosition | null
  (table: DataGridInstance, direction: NavigationDirection, options: NavigateOptions): CellPosition | null
} = dual(
  3,
  (table: DataGridInstance, direction: NavigationDirection, options: NavigateOptions): CellPosition | null => {
    const ranges = table.atoms.cellSelection.get()
    const activeRange = ranges[ranges.length - 1]
    if (activeRange === undefined) return null

    if (options.extend !== true) {
      const target = getNavigationTarget(
        table,
        { rowId: activeRange.anchorRowId, columnId: activeRange.anchorColumnId },
        direction,
        options
      )
      if (target === null) return null
      table.setFocusedCell(target.rowId, target.columnId)
      table.setEditingCell(null)
      return target
    }

    const target = getNavigationTarget(
      table,
      { rowId: activeRange.focusRowId, columnId: activeRange.focusColumnId },
      direction,
      options
    )
    if (target === null) return null
    table.setCellSelection([
      ...A.dropRight(ranges, 1),
      {
        ...activeRange,
        focusRowId: target.rowId,
        focusColumnId: target.columnId
      }
    ])
    return target
  }
)

const getNavigationTarget: {
  (
    from: CellPosition,
    direction: NavigationDirection,
    options: NavigateOptions
  ): (table: DataGridInstance) => CellPosition | null
  (
    table: DataGridInstance,
    from: CellPosition,
    direction: NavigationDirection,
    options: NavigateOptions
  ): CellPosition | null
} = dual(
  4,
  (
    table: DataGridInstance,
    from: CellPosition,
    direction: NavigationDirection,
    options: NavigateOptions
  ): CellPosition | null => {
    const rows = table.getRowModel().rows
    const rowIndex = getRowDisplayIndex(table, from.rowId)
    if (rowIndex === -1) return null

    const columnIds = A.map(table.getVisibleLeafColumns(), (column) => column.id)
    const dataColumnIds = pipe(
      table.getVisibleLeafColumns(),
      A.filter((column) => getIsDataColumn(column)),
      A.map((column) => column.id)
    )
    const firstDataColumnId = dataColumnIds[0]
    const lastDataColumnId = dataColumnIds[dataColumnIds.length - 1]
    const lastRowIndex = rows.length - 1
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE

    // Local change: each direction answers the cell it lands on (null when Tab has nowhere to go), read with the
    // directions' LiteralKit instead of a `switch` that wrote to two variables.
    type Landing = { rowIndex: number; columnId: string } | null
    const at: {
      (nextColumn: string): (nextRow: number) => Landing
      (nextRow: number, nextColumn: string): Landing
    } = dual(2, (nextRow: number, nextColumn: string): Landing => ({
      rowIndex: nextRow,
      columnId: nextColumn
    }))
    const sideways = (toward: "left" | "right"): Landing => {
      const horizontalIds = options.extend === true ? dataColumnIds : columnIds
      const columnIndex = O.getOrElse(
        A.findFirstIndex(horizontalIds, (id) => id === from.columnId),
        () => -1
      )
      const step = (toward === "right") !== (table.options.dir === "rtl") ? 1 : -1
      const adjacentColumnId = horizontalIds[columnIndex + step]
      return at(rowIndex, columnIndex !== -1 && isFilledText(adjacentColumnId) ? adjacentColumnId : from.columnId)
    }
    const pageSideways = (toward: "pageleft" | "pageright"): Landing => {
      const columnIndex = O.getOrElse(
        A.findFirstIndex(dataColumnIds, (id) => id === from.columnId),
        () => -1
      )
      if (columnIndex === -1) return at(rowIndex, from.columnId)
      const step = toward === "pageright" ? HORIZONTAL_PAGE_SIZE : -HORIZONTAL_PAGE_SIZE
      return at(
        rowIndex,
        dataColumnIds[Math.min(dataColumnIds.length - 1, Math.max(0, columnIndex + step))] ?? from.columnId
      )
    }
    const tabbed = (toward: "tab" | "shift+tab"): Landing => {
      const dataColumnIdSet = MutableHashSet.fromIterable(dataColumnIds)
      const target = getTabTargetCell({
        rowIndex,
        columnId: from.columnId,
        columnIds,
        rowCount: rows.length,
        isBackward: toward === "shift+tab",
        getIsColumnTabbable: (columnId) => MutableHashSet.has(dataColumnIdSet, columnId)
      })
      return target !== null ? at(target.rowIndex, target.columnId) : null
    }

    const landing = NavigationDirections.match(direction, {
      up: () => at(Math.max(0, rowIndex - 1), from.columnId),
      down: () => at(Math.min(lastRowIndex, rowIndex + 1), from.columnId),
      left: sideways,
      right: sideways,
      home: () => at(rowIndex, firstDataColumnId ?? from.columnId),
      end: () => at(rowIndex, lastDataColumnId ?? from.columnId),
      "ctrl+home": () => at(0, firstDataColumnId ?? from.columnId),
      "ctrl+end": () => at(lastRowIndex, lastDataColumnId ?? from.columnId),
      "ctrl+up": () => at(0, from.columnId),
      "ctrl+down": () => at(lastRowIndex, from.columnId),
      pageup: () => at(Math.max(0, rowIndex - pageSize), from.columnId),
      pagedown: () => at(Math.min(lastRowIndex, rowIndex + pageSize), from.columnId),
      pageleft: pageSideways,
      pageright: pageSideways,
      tab: tabbed,
      "shift+tab": tabbed
    })
    if (landing === null) return null
    const nextRowIndex = landing.rowIndex
    const nextColumnId = landing.columnId

    const nextRow = rows[nextRowIndex]
    if (nextRow === undefined) return null
    if (nextRow.id === from.rowId && nextColumnId === from.columnId) return null

    return { rowId: nextRow.id, columnId: nextColumnId }
  }
)

const DEFAULT_PASTE_DIALOG: PasteDialogState = {
  open: false,
  rowsNeeded: 0,
  clipboardText: ""
}
// Local change: the row-count poll uses the Effect clock.
const ROWS_ADD_POLL_INTERVAL = "100 millis"
const ROWS_ADD_POLL_ATTEMPTS = 50

const dataGridClipboardFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cutCellGrid: [],
    pasteDialog: DEFAULT_PASTE_DIALOG,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridClipboard = {
      onCutCellGridChange: makeStateUpdater("cutCellGrid", table),
      onPasteDialogChange: makeStateUpdater("pasteDialog", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    const setCutCellGrid = (updater: Updater<(CellPosition | null)[][]>) =>
      setStateSlice(instance, "cutCellGrid", updater)
    const setPasteDialog = (updater: Updater<PasteDialogState>) => setStateSlice(instance, "pasteDialog", updater)

    assignTableAPIs("dataGridClipboardFeature", table, {
      table_getSelectedCells: {
        fn: () => getSelectedCells(instance)
      },
      table_getCutCellGrid: {
        fn: () => instance.atoms.cutCellGrid.get()
      },
      table_setCutCellGrid: { fn: setCutCellGrid },
      table_resetCutCellGrid: {
        fn: (defaultState?: boolean) =>
          setCutCellGrid(defaultState === true ? [] : (instance.initialState.cutCellGrid ?? []))
      },
      table_getPasteDialog: {
        fn: () => instance.atoms.pasteDialog.get()
      },
      table_setPasteDialog: { fn: setPasteDialog },
      table_resetPasteDialog: {
        fn: (defaultState?: boolean) =>
          setPasteDialog(
            defaultState === true ? DEFAULT_PASTE_DIALOG : (instance.initialState.pasteDialog ?? DEFAULT_PASTE_DIALOG)
          )
      },
      table_copySelectedCells: {
        fn: () => writeSelectedCells(instance, false)
      },
      table_cutSelectedCells: {
        fn: () => writeSelectedCells(instance, true)
      },
      table_pasteCells: {
        fn: (options?: PasteCellsOptions) => pasteCells(instance, options ?? {})
      }
    })
  }
}

// Local change: write to the clipboard inside the event and keep the existing copy/cut notices.
const writeSelectedCells: {
  (isCut: boolean): (table: DataGridInstance) => GridActionResult
  (table: DataGridInstance, isCut: boolean): GridActionResult
} = dual(
  2,
  Effect.fnUntraced(
    function* (table: DataGridInstance, isCut: boolean): Effect.fn.Return<void, string> {
      const notify = table.options.onClipboardNotice
      if (isCut && table.options.readOnly === true) return

      const serialized = serializeSelectedCells(table, isCut)
      if (serialized === null) return

      yield* Effect.tryPromise({
        try: () => navigator.clipboard.writeText(serialized.text),
        catch: (cause) => GridActionFailed.make({ cause })
      }).pipe(
        Effect.catchTag(
          "GridActionFailed",
          saidInstead(
            isCut
              ? "The cells were not cut. Allow this page to use the clipboard, then cut again."
              : "The cells were not copied. Allow this page to use the clipboard, then copy again."
          )
        )
      )
      if (isCut) table.setCutCellGrid(serialized.cellGrid)
      else if (A.isReadonlyArrayNonEmpty(table.atoms.cutCellGrid.get())) table.resetCutCellGrid(true)
      notify?.({
        variant: "success",
        message: `${pluralizeCells(serialized.cellCount)} ${isCut ? "cut" : "copied"}`
      })
    },
    (effect, table) =>
      effect.pipe(
        Effect.catch((message) => {
          const notify = table.options.onClipboardNotice
          return notify != null
            ? Effect.sync(() => notify({ variant: "error", message }))
            : Effect.logWarning("Grid clipboard write failed")
        })
      )
  )
)

type SelectedCellsPayload<CellGrid = ReturnType<DataGridInstance["getCutCellGrid"]>> = {
  readonly text: string
  readonly cellGrid: CellGrid
  readonly cellCount: number
}

const serializeSelectedCells: {
  (includeCellGrid: boolean): (table: DataGridInstance) => SelectedCellsPayload | null
  (table: DataGridInstance, includeCellGrid: boolean): SelectedCellsPayload | null
} = dual(2, (table: DataGridInstance, includeCellGrid: boolean): SelectedCellsPayload | null => {
  const bounds = table.getCellSelectionBounds()
  const [bound] = bounds
  if (bounds.length === 1 && bound !== undefined) {
    return serializeCellRange(table, bound, includeCellGrid)
  }

  const cells = getSelectedCells(table)
  if (A.isReadonlyArrayEmpty(cells)) return null

  const cellKeys = MutableHashSet.fromIterable(A.map(cells, (c) => getCellKey(c.rowId, c.columnId)))
  const rowIds = MutableHashSet.fromIterable(A.map(cells, (cell) => cell.rowId))
  const columnIdSet = MutableHashSet.fromIterable(A.map(cells, (cell) => cell.columnId))
  const rows = A.filter(table.getRowModel().rows, (row) => MutableHashSet.has(rowIds, row.id))
  const columnIds = A.filter(getDataColumnIds(table), (id) => MutableHashSet.has(columnIdSet, id))

  const cellGrid = A.map(rows, (row) =>
    A.map(columnIds, (columnId) =>
      MutableHashSet.has(cellKeys, getCellKey(row.id, columnId)) ? { rowId: row.id, columnId } : null
    )
  )

  const text = pipe(
    rows,
    A.map((row) => {
      const cellsByColumnId = row.getAllCellsByColumnId()
      return pipe(
        columnIds,
        A.map((columnId) => {
          if (!MutableHashSet.has(cellKeys, getCellKey(row.id, columnId))) return ""
          const cell = cellsByColumnId[columnId]
          return cell !== undefined
            ? quoteTsvField(serializeCellValue(cell.getValue(), cell.column.columnDef.meta?.variant))
            : ""
        }),
        A.join("\t")
      )
    }),
    A.join("\n")
  )

  return { text, cellGrid, cellCount: cells.length }
})

const serializeCellRange: {
  (
    bound: ReturnType<DataGridInstance["getCellSelectionBounds"]>[number],
    includeCellGrid: boolean
  ): (table: DataGridInstance) => SelectedCellsPayload<CellPosition[][]> | null
  (
    table: DataGridInstance,
    bound: ReturnType<DataGridInstance["getCellSelectionBounds"]>[number],
    includeCellGrid: boolean
  ): SelectedCellsPayload<CellPosition[][]> | null
} = dual(
  3,
  (
    table: DataGridInstance,
    bound: ReturnType<DataGridInstance["getCellSelectionBounds"]>[number],
    includeCellGrid: boolean
  ): SelectedCellsPayload<CellPosition[][]> | null => {
    const columnIndexes = table.getCellSelectionColumnIndexes()
    const columns = A.filter(table.getVisibleLeafColumns(), (column) => {
      const columnIndex = columnIndexes[column.id]
      return (
        getIsDataColumn(column) &&
        columnIndex !== undefined &&
        columnIndex >= bound.minColumnIndex &&
        columnIndex <= bound.maxColumnIndex
      )
    })
    const rows = pipe(table.getRowModel().rows, A.take(bound.maxRowIndex + 1), A.drop(bound.minRowIndex))
    if (A.isReadonlyArrayEmpty(columns) || A.isReadonlyArrayEmpty(rows)) return null

    const readValues = A.map(columns, (column) => getColumnValueReader(column))
    const variants = A.map(columns, (column) => column.columnDef.meta?.variant)
    const lines: string[] = []
    for (const row of rows) {
      let line = ""
      for (let index = 0; index < columns.length; index++) {
        if (index > 0) line += "\t"
        line += quoteTsvField(serializeCellValue(readValues[index]?.(row), variants[index]))
      }
      lines.push(line)
    }

    return {
      text: A.join(lines, "\n"),
      cellGrid: includeCellGrid
        ? A.map(rows, (row) => A.map(columns, (column) => ({ rowId: row.id, columnId: column.id })))
        : [],
      cellCount: rows.length * columns.length
    }
  }
)

function quoteTsvField(field: string) {
  return /[\t\n\r]/.test(field) || Str.startsWith('"')(field) ? `"${Str.replaceAll('"', '""')(field)}"` : field
}

function getSelectedCells(table: DataGridInstance) {
  const bounds = table.getCellSelectionBounds()
  if (A.isReadonlyArrayEmpty(bounds)) return []

  const rows = table.getRowModel().rows
  const columnIds: string[] = []
  for (const [columnId, columnIndex] of R.toEntries(table.getCellSelectionColumnIndexes())) {
    columnIds[columnIndex] = columnId
  }
  const dataColumnIds = MutableHashSet.fromIterable(getDataColumnIds(table))

  const cells: CellPosition[] = []
  for (const bound of bounds) {
    for (let rowIndex = bound.minRowIndex; rowIndex <= bound.maxRowIndex; rowIndex++) {
      const rowId = rows[rowIndex]?.id
      if (!isFilledText(rowId)) continue

      for (let columnIndex = bound.minColumnIndex; columnIndex <= bound.maxColumnIndex; columnIndex++) {
        const columnId = columnIds[columnIndex]
        if (isFilledText(columnId) && MutableHashSet.has(dataColumnIds, columnId)) {
          cells.push({ rowId, columnId })
        }
      }
    }
  }
  return cells
}

function getDataColumnIds(table: DataGridInstance) {
  return pipe(
    table.getVisibleLeafColumns(),
    A.filter((column) => getIsDataColumn(column)),
    A.map((column) => column.id)
  )
}

function pluralizeCells(count: number) {
  return `${count} cell${count !== 1 ? "s" : ""}`
}

// Local change: read from the clipboard inside the event, then keep paste and row expansion in the same Effect.
const pasteCells: {
  (options: PasteCellsOptions): (table: DataGridInstance) => GridActionResult
  (table: DataGridInstance, options: PasteCellsOptions): GridActionResult
} = dual(
  2,
  Effect.fnUntraced(
    function* (table: DataGridInstance, { expandRows = false }: PasteCellsOptions): Effect.fn.Return<void, string> {
      const { readOnly, createRow, onClipboardNotice: notify } = table.options
      if (readOnly === true) return

      const focusedCell = table.getFocusedCell()
      if (focusedCell === undefined) return

      const pasteDialog = table.atoms.pasteDialog.get()
      const dataColumnIds = getDataColumnIds(table)
      const clipboardText = Str.isNonEmpty(pasteDialog.clipboardText)
        ? pasteDialog.clipboardText
        : yield* Effect.tryPromise({
            try: () => navigator.clipboard.readText(),
            catch: (cause) => GridActionFailed.make({ cause })
          }).pipe(
            Effect.catchTag(
              "GridActionFailed",
              saidInstead("Nothing was pasted. Allow this page to use the clipboard, then paste again.")
            )
          )
      if (Str.isEmpty(clipboardText)) return

      const target = getPasteTarget(
        table,
        { rowId: focusedCell.row.id, columnId: focusedCell.column.id },
        parseTsv(clipboardText, dataColumnIds.length),
        dataColumnIds
      )
      if (target.rowIndex === -1 || target.columnIndex === -1) return

      const rowCount = table.getRowModel().rows.length
      const rowsNeeded = target.rowIndex + target.values.length - rowCount

      if (rowsNeeded > 0 && createRow != null) {
        if (!expandRows && Str.isEmpty(pasteDialog.clipboardText)) {
          table.setPasteDialog({ open: true, rowsNeeded, clipboardText })
          return
        }
        if (expandRows) {
          const newRows: RowData[] = []
          for (let i = 0; i < rowsNeeded; i++) {
            const row = yield* settle(
              () => createRow({ reason: "paste" }),
              "Nothing was pasted: the rows it needs were not added. Try the paste again."
            )
            if (row != null) newRows.push(row)
          }
          runWithReason(table, "paste", () => table.addRows(newRows, {}))
          yield* waitForRowCount(table, rowCount + newRows.length)
        }
      }

      const rows = table.getRowModel().rows
      const cutCellGrid = table.atoms.cutCellGrid.get()
      const updates: CellUpdate[] = []
      const writtenCellKeys = MutableHashSet.empty<string>()
      const movedSourceCells: CellPosition[] = []
      let skippedCount = 0
      let endRowIndex = target.rowIndex
      let endColumnIndex = target.columnIndex

      for (const [pasteRowIndex, pasteRow] of target.values.entries()) {
        const rowIndex = target.rowIndex + pasteRowIndex
        const rowId = rows[rowIndex]?.id
        if (!isFilledText(rowId)) break

        for (const [pasteColumnIndex, text] of pasteRow.entries()) {
          const columnIndex = target.columnIndex + pasteColumnIndex
          const columnId = dataColumnIds[columnIndex]
          if (!isFilledText(columnId)) break

          endRowIndex = Math.max(endRowIndex, rowIndex)
          endColumnIndex = Math.max(endColumnIndex, columnIndex)

          const column = table.getAllFlatColumnsById()[columnId]
          const parsed = column?.getCanEdit() === true ? parsePastedCellValue(text, column.columnDef.meta) : null
          if (parsed === null) {
            skippedCount++
            continue
          }

          updates.push({ rowId, columnId, value: parsed.value })
          MutableHashSet.add(writtenCellKeys, getCellKey(rowId, columnId))

          const sourceCell = target.isFill ? cutCellGrid[0]?.[0] : cutCellGrid[pasteRowIndex]?.[pasteColumnIndex]
          if (sourceCell != null) movedSourceCells.push(sourceCell)
        }
      }

      if (A.isReadonlyArrayNonEmpty(updates)) {
        const clearedSourceUpdates = pipe(
          movedSourceCells,
          A.filter((cell) => !MutableHashSet.has(writtenCellKeys, getCellKey(cell.rowId, cell.columnId))),
          A.map((cell) => ({
            ...cell,
            value: getEmptyValueForColumn(table, cell.columnId)
          }))
        )
        table.resetCutCellGrid(true)
        runWithReason(table, "paste", () => updateEditableCells(table, [...updates, ...clearedSourceUpdates]))

        const startRowId = rows[target.rowIndex]?.id
        const startColumnId = dataColumnIds[target.columnIndex]
        const endRowId = rows[endRowIndex]?.id
        const endColumnId = dataColumnIds[endColumnIndex]
        if (
          isFilledText(startRowId) &&
          isFilledText(startColumnId) &&
          isFilledText(endRowId) &&
          isFilledText(endColumnId)
        ) {
          table.selectCellRange({
            anchorRowId: startRowId,
            anchorColumnId: startColumnId,
            focusRowId: endRowId,
            focusColumnId: endColumnId
          })
        }

        notify?.({
          variant: "success",
          message:
            skippedCount > 0
              ? `${pluralizeCells(updates.length)} pasted, ${skippedCount} skipped`
              : `${pluralizeCells(updates.length)} pasted`
        })
      } else if (skippedCount > 0) {
        notify?.({
          variant: "error",
          message: `${pluralizeCells(skippedCount)} skipped pasting for invalid data`
        })
      }

      if (pasteDialog.open) table.resetPasteDialog(true)
    },
    (effect, table) =>
      effect.pipe(
        Effect.catch((message) => {
          const notify = table.options.onClipboardNotice
          return notify != null
            ? Effect.sync(() => notify({ variant: "error", message }))
            : Effect.logWarning("Grid paste failed")
        })
      )
  )
)

type PasteTarget = {
  readonly rowIndex: number
  readonly columnIndex: number
  readonly values: ReadonlyArray<ReadonlyArray<string>>
  readonly isFill: boolean
}

const getPasteTarget: {
  (
    focusedCell: CellPosition,
    clipboardRows: string[][],
    dataColumnIds: string[]
  ): (table: DataGridInstance) => PasteTarget
  (table: DataGridInstance, focusedCell: CellPosition, clipboardRows: string[][], dataColumnIds: string[]): PasteTarget
} = dual(
  4,
  (
    table: DataGridInstance,
    focusedCell: CellPosition,
    clipboardRows: string[][],
    dataColumnIds: string[]
  ): PasteTarget => {
    const rows = table.getRowModel().rows
    const target = {
      rowIndex: getRowDisplayIndex(table, focusedCell.rowId),
      columnIndex: O.getOrElse(
        A.findFirstIndex(dataColumnIds, (id) => id === focusedCell.columnId),
        () => -1
      ),
      values: clipboardRows,
      isFill: false
    }

    const singleValue = clipboardRows[0]?.[0]
    const isSingleValue = clipboardRows.length === 1 && clipboardRows[0]?.length === 1
    const selectedCells = getSelectedCells(table)
    if (!isSingleValue || singleValue === undefined || selectedCells.length < 2) {
      return target
    }

    const rowIndexById = MutableHashMap.fromIterable(A.map(rows, (row, index) => [row.id, index] as const))
    let minRow = Infinity
    let maxRow = -Infinity
    let minColumn = Infinity
    let maxColumn = -Infinity
    for (const { rowId, columnId } of selectedCells) {
      const rowIndex = O.match(MutableHashMap.get(rowIndexById, rowId), { onNone: () => -1, onSome: identity })
      const columnIndex = O.getOrElse(
        A.findFirstIndex(dataColumnIds, (id) => id === columnId),
        () => -1
      )
      if (rowIndex === -1 || columnIndex === -1) continue
      minRow = Math.min(minRow, rowIndex)
      maxRow = Math.max(maxRow, rowIndex)
      minColumn = Math.min(minColumn, columnIndex)
      maxColumn = Math.max(maxColumn, columnIndex)
    }
    if (minRow === Infinity) return target

    return {
      rowIndex: minRow,
      columnIndex: minColumn,
      values: A.makeBy(maxRow - minRow + 1, () => A.makeBy(maxColumn - minColumn + 1, () => singleValue)),
      isFill: true
    }
  }
)

const waitForRowCount: {
  (rowCount: number): (table: DataGridInstance) => GridActionResult
  (table: DataGridInstance, rowCount: number): GridActionResult
} = dual(
  2,
  Effect.fnUntraced(function* (table: DataGridInstance, rowCount: number): Effect.fn.Return<void> {
    for (let attempt = 0; attempt < ROWS_ADD_POLL_ATTEMPTS && table.getRowModel().rows.length < rowCount; attempt++) {
      yield* Effect.sleep(ROWS_ADD_POLL_INTERVAL)
    }
  })
)

type SearchRow = ReturnType<DataGridInstance["getRowModel"]>["rows"][number]

interface SearchResult {
  query: string
  rows: SearchRow[]
  columnsKey: string
  rowTexts: string[][]
  rowKeys: (number | string)[]
  matchedRows: number[]
  matches: CellPosition[]
  matchesByRowId: MutableHashMap.MutableHashMap<string, HashSet.HashSet<string>>
}

// Local change: the columns one row matches, in the grid's order (`columnIds`, which the matches follow) and as a set
// (`set`, which a row is handed), where upstream's `Set` was both: Effect's `HashSet` keeps no order.
interface SearchColumnSet {
  readonly columnIds: ReadonlyArray<string>
  readonly set: HashSet.HashSet<string>
}

interface SearchTextCache {
  columnsKey: string
  textsByRow: WeakMap<object, string[]>
  columnSets: MutableHashMap.MutableHashMap<number | string, SearchColumnSet>
  result: SearchResult | null
}

// Local change: the lower-case text of each cell value one search has read, by identity as upstream's `Map` held
// it: a primitive in a `MutableHashMap` (which keys a primitive by its value) and an object in a `WeakMap`, for
// Effect's maps compare an unmarked object by its fields.
interface LowerTexts {
  readonly primitives: MutableHashMap.MutableHashMap<unknown, string>
  readonly objects: WeakMap<object, string>
}

function makeLowerTexts(): LowerTexts {
  return { primitives: MutableHashMap.empty(), objects: new WeakMap() }
}

type SearchColumns = ReturnType<DataGridInstance["getVisibleLeafColumns"]>

const dataGridSearchFeature: TableFeature = {
  getInitialState: (initialState) => ({
    searchOpen: false,
    searchQuery: "",
    searchMatchIndex: -1,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridSearch = {
      onSearchOpenChange: makeStateUpdater("searchOpen", table),
      onSearchQueryChange: makeStateUpdater("searchQuery", table),
      onSearchMatchIndexChange: makeStateUpdater("searchMatchIndex", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    const searchTextCache: SearchTextCache = {
      columnsKey: "",
      textsByRow: new WeakMap(),
      columnSets: MutableHashMap.empty(),
      result: null
    }

    const setSearchQuery = (query: string) => {
      setStateSlice(instance, "searchQuery", query)
      const firstMatch = instance.getSearchMatches()[0]
      setStateSlice(instance, "searchMatchIndex", firstMatch !== undefined ? 0 : -1)
      if (firstMatch !== undefined) {
        instance.setFocusedCell(firstMatch.rowId, firstMatch.columnId)
      }
    }

    assignTableAPIs("dataGridSearchFeature", table, {
      table_getSearchOpen: {
        fn: () => instance.atoms.searchOpen.get()
      },
      table_openSearch: {
        fn: () => {
          if (instance.options.enableSearch !== true) return
          setStateSlice(instance, "searchOpen", true)
          warmSearchTextCache(instance, searchTextCache)
        }
      },
      table_closeSearch: {
        fn: () => {
          setStateSlice(instance, "searchQuery", "")
          setStateSlice(instance, "searchMatchIndex", -1)
          setStateSlice(instance, "searchOpen", false)
        }
      },
      table_getSearchQuery: {
        fn: () => instance.atoms.searchQuery.get()
      },
      table_setSearchQuery: { fn: setSearchQuery },
      table_getSearchMatchIndex: {
        fn: () => instance.atoms.searchMatchIndex.get()
      },
      table_getSearchMatches: {
        fn: (query: string, rows: SearchRow[], columns: SearchColumns) =>
          getSearchMatches(rows, query, columns, searchTextCache),
        memoDeps: () => [
          instance.atoms.searchQuery.get(),
          instance.getRowModel().rows,
          instance.getVisibleLeafColumns()
        ]
      },
      table_getSearchMatchesByRowId: {
        fn: (matches: CellPosition[]) => {
          const { result } = searchTextCache
          if (result?.matches === matches) return result.matchesByRowId

          const matchesByRowId = MutableHashMap.empty<string, HashSet.HashSet<string>>()
          for (const { rowId, columnId } of matches) {
            MutableHashMap.set(
              matchesByRowId,
              rowId,
              O.match(MutableHashMap.get(matchesByRowId, rowId), {
                onNone: () => HashSet.make(columnId),
                onSome: HashSet.add(columnId)
              })
            )
          }
          return matchesByRowId
        },
        memoDeps: () => [instance.getSearchMatches()]
      },
      table_getActiveSearchMatch: {
        fn: () => instance.getSearchMatches()[instance.atoms.searchMatchIndex.get()] ?? null
      },
      table_goToNextSearchMatch: {
        fn: () => goToSearchMatch(instance, 1)
      },
      table_goToPrevSearchMatch: {
        fn: () => goToSearchMatch(instance, -1)
      }
    })
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridSearchFeature", prototype, table, {
      cell_getIsSearchMatch: {
        fn: (cell: DataGridCellInstance) =>
          O.match(MutableHashMap.get(cell.table.getSearchMatchesByRowId(), cell.row.id), {
            onNone: () => false,
            onSome: HashSet.has(cell.column.id)
          })
      },
      cell_getIsActiveSearchMatch: {
        fn: (cell: DataGridCellInstance) => {
          const match = cell.table.getActiveSearchMatch()
          return match?.rowId === cell.row.id && match.columnId === cell.column.id
        }
      }
    })
  }
}

const warmSearchTextCache: {
  (cache: SearchTextCache): (table: DataGridInstance) => void
  (table: DataGridInstance, cache: SearchTextCache): void
} = dual(2, (table: DataGridInstance, cache: SearchTextCache): void => {
  if (typeof requestIdleCallback === "undefined") return

  const rows = table.getRowModel().rows
  const columns = table.getVisibleLeafColumns()
  getSearchColumnIds(columns, cache)
  const readValues = pipe(
    columns,
    A.filter((column) => getIsDataColumn(column)),
    A.map((column) => getColumnValueReader(column))
  )
  const columnsKey = cache.columnsKey
  const lowerByValue = makeLowerTexts()
  let index = 0

  function onIdle(deadline: IdleDeadline) {
    if (!table.atoms.searchOpen.get() || cache.columnsKey !== columnsKey) {
      return
    }
    while (index < rows.length && deadline.timeRemaining() > 1) {
      const row = rows[index++]
      if (row !== undefined) getRowSearchTexts(row, readValues, cache, lowerByValue)
    }
    if (index < rows.length) requestIdleCallback(onIdle)
  }

  requestIdleCallback(onIdle)
})

const getSearchMatches: {
  (query: string, columns: SearchColumns, cache: SearchTextCache): (rows: SearchRow[]) => CellPosition[]
  (rows: SearchRow[], query: string, columns: SearchColumns, cache: SearchTextCache): CellPosition[]
} = dual(4, (rows: SearchRow[], query: string, columns: SearchColumns, cache: SearchTextCache): CellPosition[] => {
  const lowerQuery = pipe(query, Str.trim, Str.toLowerCase)
  if (Str.isEmpty(lowerQuery)) return []

  const dataColumnIds = getSearchColumnIds(columns, cache)
  const readValues = pipe(
    columns,
    A.filter((column) => getIsDataColumn(column)),
    A.map((column) => getColumnValueReader(column))
  )
  const lowerByValue = makeLowerTexts()

  const previous = cache.result
  const reusable =
    previous !== null && previous.query === lowerQuery && previous.columnsKey === cache.columnsKey ? previous : null
  const isNarrowing =
    previous !== null &&
    previous.rows === rows &&
    previous.columnsKey === cache.columnsKey &&
    Str.includes(previous.query)(lowerQuery)
  const candidateCount = isNarrowing ? previous.matchedRows.length : rows.length

  const hasSameRows = previous !== null && previous.rows === rows && previous.columnsKey === cache.columnsKey
  const rowTexts: string[][] = hasSameRows ? previous.rowTexts : []
  const useBitmask = dataColumnIds.length <= 31

  const matches: CellPosition[] = []
  const matchesByRowId = MutableHashMap.empty<string, HashSet.HashSet<string>>()
  const matchedRows: number[] = []
  const rowKeys: (number | string)[] = []

  for (let candidate = 0; candidate < candidateCount; candidate++) {
    const rowIndex = isNarrowing ? previous.matchedRows[candidate] : candidate
    if (rowIndex === undefined) continue
    const row = rows[rowIndex]
    if (row === undefined) continue

    if (reusable?.rows[rowIndex] === row && !patchedRows.has(row)) {
      const setKey = reusable.rowKeys[rowIndex]
      if (setKey === undefined) continue
      const known = MutableHashMap.get(cache.columnSets, setKey)
      if (O.isSome(known)) {
        for (const columnId of known.value.columnIds) {
          matches.push({ rowId: row.id, columnId })
        }
        MutableHashMap.set(matchesByRowId, row.id, known.value.set)
        matchedRows.push(rowIndex)
        rowKeys[rowIndex] = setKey
        continue
      }
    }

    let texts = rowTexts[rowIndex]
    if (texts === undefined) {
      texts = getRowSearchTexts(row, readValues, cache, lowerByValue)
      rowTexts[rowIndex] = texts
    }

    let mask = 0
    let maskKey = ""
    for (let index = 0; index < texts.length; index++) {
      const columnId = dataColumnIds[index]
      const text = texts[index]
      if (columnId === undefined || text === undefined || !Str.includes(lowerQuery)(text)) {
        continue
      }
      matches.push({ rowId: row.id, columnId })
      if (useBitmask) mask |= 1 << index
      else maskKey += `${index},`
    }
    const setKey = useBitmask ? mask : maskKey
    if (P.isNumber(setKey) ? setKey === 0 : Str.isEmpty(setKey)) continue

    const columnSet = O.match(MutableHashMap.get(cache.columnSets, setKey), {
      onNone: () => {
        const columnIds = useBitmask
          ? A.filter(dataColumnIds, (_, index) => (mask & (1 << index)) !== 0)
          : pipe(
              maskKey,
              Str.slice(0, -1),
              Str.split(","),
              A.flatMap((index) => {
                const columnId = dataColumnIds[Number(index)]
                return columnId === undefined ? [] : [columnId]
              })
            )
        const made: SearchColumnSet = { columnIds, set: HashSet.fromIterable(columnIds) }
        MutableHashMap.set(cache.columnSets, setKey, made)
        return made
      },
      onSome: identity
    })
    MutableHashMap.set(matchesByRowId, row.id, columnSet.set)
    matchedRows.push(rowIndex)
    rowKeys[rowIndex] = setKey
  }

  cache.result = {
    query: lowerQuery,
    rows,
    columnsKey: cache.columnsKey,
    rowTexts,
    rowKeys,
    matchedRows,
    matches,
    matchesByRowId
  }
  return matches
})

const getSearchColumnIds: {
  (cache: SearchTextCache): (columns: SearchColumns) => string[]
  (columns: SearchColumns, cache: SearchTextCache): string[]
} = dual(2, (columns: SearchColumns, cache: SearchTextCache): string[] => {
  const dataColumnIds = pipe(
    columns,
    A.filter((column) => getIsDataColumn(column)),
    A.map((column) => column.id)
  )

  const columnsKey = A.join(dataColumnIds, "\u0000")
  if (cache.columnsKey !== columnsKey) {
    cache.columnsKey = columnsKey
    cache.textsByRow = new WeakMap()
    cache.columnSets = MutableHashMap.empty()
    cache.result = null
  }
  return dataColumnIds
})

const getRowSearchTexts: {
  (readValues: ColumnValueReader[], cache: SearchTextCache, lowerByValue: LowerTexts): (row: SearchRow) => string[]
  (row: SearchRow, readValues: ColumnValueReader[], cache: SearchTextCache, lowerByValue: LowerTexts): string[]
} = dual(
  4,
  (row: SearchRow, readValues: ColumnValueReader[], cache: SearchTextCache, lowerByValue: LowerTexts): string[] => {
    const original = row.original
    const isCacheable = typeof original === "object" && original !== null
    let texts = isCacheable ? cache.textsByRow.get(original) : undefined
    if (texts !== undefined) return texts

    texts = A.map(readValues, (readValue) => {
      const value = readValue(row)
      if (P.isObjectOrArray(value)) {
        const known = lowerByValue.objects.get(value)
        if (known !== undefined) return known
        const text = Str.toLowerCase(stringifyUnknown(value))
        lowerByValue.objects.set(value, text)
        return text
      }
      return entryOf(lowerByValue.primitives, value, () => Str.toLowerCase(stringifyUnknown(value)))
    })
    if (isCacheable) cache.textsByRow.set(original, texts)
    return texts
  }
)

const goToSearchMatch: {
  (step: 1 | -1): (table: DataGridInstance) => void
  (table: DataGridInstance, step: 1 | -1): void
} = dual(2, (table: DataGridInstance, step: 1 | -1): void => {
  const matches = table.getSearchMatches()
  if (A.isReadonlyArrayEmpty(matches)) return

  const index = (table.atoms.searchMatchIndex.get() + step + matches.length) % matches.length
  const match = matches[index]
  if (match === undefined) return

  setStateSlice(table, "searchMatchIndex", index)
  table.setFocusedCell(match.rowId, match.columnId)
})

const EMPTY_CELL_PRESENCE: CellPresence[] = []

const dataGridPresenceFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cellPresence: EMPTY_CELL_PRESENCE,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridPresence = {
      onCellPresenceChange: makeStateUpdater("cellPresence", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    assignTableAPIs("dataGridPresenceFeature", table, {
      table_getCellPresence: {
        fn: () => instance.atoms.cellPresence.get()
      },
      table_setCellPresence: {
        fn: (updater: Updater<CellPresence[]>) => setStateSlice(instance, "cellPresence", updater)
      },
      table_getCellPresenceByRowId: {
        fn: (cellPresence: CellPresence[]) => {
          const presenceByRowId = MutableHashMap.empty<string, HashMap.HashMap<string, CellPresence>>()
          for (const presence of cellPresence) {
            MutableHashMap.set(
              presenceByRowId,
              presence.rowId,
              HashMap.set(
                O.match(MutableHashMap.get(presenceByRowId, presence.rowId), {
                  onNone: () => HashMap.empty<string, CellPresence>(),
                  onSome: identity
                }),
                presence.columnId,
                presence
              )
            )
          }
          return presenceByRowId
        },
        memoDeps: () => [instance.atoms.cellPresence.get()]
      }
    })
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridPresenceFeature", prototype, table, {
      cell_getPresence: {
        fn: (cell: DataGridCellInstance) =>
          O.match(
            O.flatMap(
              MutableHashMap.get(cell.table.getCellPresenceByRowId(), cell.row.id),
              HashMap.get(cell.column.id)
            ),
            {
              onNone: () => null,
              onSome: identity
            }
          )
      }
    })
  }
}

const DEFAULT_CONTEXT_MENU: ContextMenuState = { open: false, x: 0, y: 0 }

const dataGridSelectionFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cellDragAnchor: null,
    contextMenu: DEFAULT_CONTEXT_MENU,
    ...initialState
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridSelection = {
      onCellDragAnchorChange: makeStateUpdater("cellDragAnchor", table),
      onContextMenuChange: makeStateUpdater("contextMenu", table)
    }
    return options
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table)

    const clearSelection = () => {
      const focusedCell = getFocusedCellPosition(instance.atoms.cellSelection.get())
      if (focusedCell !== null) {
        instance.setFocusedCell(focusedCell.rowId, focusedCell.columnId)
      } else {
        instance.resetCellSelection(true)
      }
      clearRowSelection(instance)
      setStateSlice(instance, "cellDragAnchor", null)
    }

    assignTableAPIs("dataGridSelectionFeature", table, {
      table_getHasCellRangeSelection: {
        fn: () => getHasCellRangeSelection(instance.atoms.cellSelection.get())
      },
      table_getHasRowSelection: {
        fn: () => getHasRowSelection(instance)
      },
      table_getIsCellSelected: {
        fn: dual(2, (rowId: string, columnId: string): boolean => {
          if (
            instance.options.enableSingleCellSelection !== true &&
            !getHasCellRangeSelection(instance.atoms.cellSelection.get())
          ) {
            return false
          }
          if (getHasRowSelection(instance) && instance.atoms.rowSelection.get()[rowId] !== true) {
            return false
          }
          const row = instance.getRowModel().rowsById[rowId]
          return row?.getAllCellsByColumnId()[columnId]?.getIsSelected() ?? false
        })
      },
      table_getSelectedRangeCellCount: {
        fn: () =>
          instance.options.enableSingleCellSelection === true ||
          getHasCellRangeSelection(instance.atoms.cellSelection.get())
            ? instance.getSelectedCellCount()
            : 0
      },
      table_clearSelection: { fn: clearSelection },
      table_clearRowSelection: {
        fn: () => clearRowSelection(instance)
      },
      table_selectAllDataCells: {
        fn: () => selectAllDataCells(instance)
      },
      table_extendCellSelectionTo: {
        fn: (cell: CellPosition) => {
          instance.setCellSelection((ranges) => {
            const activeRange = ranges[ranges.length - 1]
            if (activeRange === undefined) {
              return [
                {
                  anchorRowId: cell.rowId,
                  anchorColumnId: cell.columnId,
                  focusRowId: cell.rowId,
                  focusColumnId: cell.columnId
                }
              ]
            }
            return [
              ...A.dropRight(ranges, 1),
              {
                ...activeRange,
                focusRowId: cell.rowId,
                focusColumnId: cell.columnId
              }
            ]
          })
        }
      },
      table_selectColumnCells: {
        fn: (columnId: string) => {
          if (instance.options.enableColumnSelection !== true) {
            clearSelection()
            return
          }
          const rows = instance.getRowModel().rows
          const firstRowId = rows[0]?.id
          const lastRowId = rows[rows.length - 1]?.id
          if (!isFilledText(firstRowId) || !isFilledText(lastRowId)) return
          instance.selectCellRange({
            anchorRowId: firstRowId,
            anchorColumnId: columnId,
            focusRowId: lastRowId,
            focusColumnId: columnId
          })
        }
      },
      table_getCellDragAnchor: {
        fn: () => instance.atoms.cellDragAnchor.get()
      },
      table_startCellDrag: {
        fn: (cell: CellPosition) => {
          clearRowSelection(instance)
          setStateSlice(instance, "cellDragAnchor", cell)
        }
      },
      table_endCellDrag: {
        fn: () => {
          if (instance.atoms.cellDragAnchor.get() !== null) {
            setStateSlice(instance, "cellDragAnchor", null)
          }
        }
      },
      table_getContextMenu: {
        fn: () => instance.atoms.contextMenu.get()
      },
      table_openContextMenu: {
        fn: ({ x, y }: { x: number; y: number }) => setStateSlice(instance, "contextMenu", { open: true, x, y })
      },
      table_closeContextMenu: {
        fn: () => {
          const contextMenu = instance.atoms.contextMenu.get()
          if (!contextMenu.open) return
          setStateSlice(instance, "contextMenu", {
            ...contextMenu,
            open: false
          })
        }
      }
    })
  }
}

function clearRowSelection(table: DataGridInstance) {
  if (getHasRowSelection(table)) makeStateUpdater("rowSelection", table)({})
}

function getHasRowSelection(table: DataGridInstance) {
  return A.isReadonlyArrayNonEmpty(R.keys(table.atoms.rowSelection.get()))
}

function selectAllDataCells(table: DataGridInstance) {
  const rows = table.getRowModel().rows
  const dataColumnIds = getDataColumnIds(table)
  const firstRowId = rows[0]?.id
  const lastRowId = rows[rows.length - 1]?.id
  const firstColumnId = dataColumnIds[0]
  const lastColumnId = dataColumnIds[dataColumnIds.length - 1]
  if (
    !isFilledText(firstRowId) ||
    !isFilledText(lastRowId) ||
    !isFilledText(firstColumnId) ||
    !isFilledText(lastColumnId)
  ) {
    return
  }

  const allRange = {
    anchorRowId: firstRowId,
    anchorColumnId: firstColumnId,
    focusRowId: lastRowId,
    focusColumnId: lastColumnId
  }
  const focusedCell = getFocusedCellPosition(table.atoms.cellSelection.get())

  table.setCellSelection(
    focusedCell !== null
      ? [
          allRange,
          {
            anchorRowId: focusedCell.rowId,
            anchorColumnId: focusedCell.columnId,
            focusRowId: focusedCell.rowId,
            focusColumnId: focusedCell.columnId
          }
        ]
      : [allRange]
  )
}

function asDataGrid(table: object) {
  return table as DataGridInstance
}

/**
 * The TanStack features registered for editable grid tables.
 *
 * @category constants
 */
export const dataGridFeatures = tableFeatures({
  cellSelectionFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  dataGridRowHeightFeature,
  dataGridCellEditingFeature,
  dataGridColumnOrderingFeature,
  dataGridDataFeature,
  dataGridNavigationFeature,
  dataGridClipboardFeature,
  dataGridSearchFeature,
  dataGridPresenceFeature,
  dataGridSelectionFeature,
  filteredRowModel: createDataGridFilteredRowModel(),
  coreRowModel: createDataGridCoreRowModel(),
  sortedRowModel: createDataGridSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text
  },
  columnMeta: metaHelper<DataGridColumnMeta>()
})

/**
 * The set of TanStack Table features installed on the editable grid.
 *
 * @category models
 */
export type DataGridFeatures = typeof dataGridFeatures
