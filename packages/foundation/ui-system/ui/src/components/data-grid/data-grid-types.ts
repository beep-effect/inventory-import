import type { Cell, ColumnPinningPosition, RowData } from "@tanstack/react-table"

import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"

/**
 * The reading direction used to lay out and navigate a grid.
 *
 * @category models
 */
export type Direction = "ltr" | "rtl"

/**
 * The row density that sets the height and number of visible text lines.
 *
 * @category models
 */
export type RowHeightValue = "short" | "medium" | "tall" | "extra-tall"

/**
 * A keyboard movement within the grid, including page jumps and tab traversal.
 *
 * @category models
 */
export type NavigationDirection =
  | "up"
  | "down"
  | "left"
  | "right"
  | "home"
  | "end"
  | "ctrl+up"
  | "ctrl+down"
  | "ctrl+home"
  | "ctrl+end"
  | "pageup"
  | "pagedown"
  | "pageleft"
  | "pageright"
  | "tab"
  | "shift+tab"

/**
 * A selectable column value with its display label and optional icon or count.
 *
 * @category models
 */
export interface ColumnSelectOption {
  label: string
  value: string
  count?: number
  icon?: React.ComponentType<React.ComponentProps<"svg">>
}

/**
 * A text, URL or date editor that needs no variant-specific options.
 *
 * @category models
 */
export type PlainColumnVariant = "text" | "long-text" | "url" | "date"

/**
 * The configuration accepted by each editor that needs constraints, choices or file settings.
 *
 * @category models
 */
export interface ColumnVariantOptions {
  number: {
    min?: number
    max?: number
    step?: number
    format?: Intl.NumberFormatOptions
  }
  boolean: {
    control?: "checkbox" | "switch"
  }
  select: {
    options: ColumnSelectOption[]
  }
  "multi-select": {
    options: ColumnSelectOption[]
  }
  file: {
    maxFileSize?: number
    maxFiles?: number
    accept?: string
    multiple?: boolean
  }
}

/**
 * The editor or display mode for a grid column.
 *
 * @category models
 */
export type ColumnVariant = PlainColumnVariant | keyof ColumnVariantOptions

/**
 * Pairs an editor’s variant with the settings accepted by that variant.
 *
 * @category models
 */
export type ColumnVariantMeta =
  | { variant?: PlainColumnVariant }
  | {
      [TVariant in keyof ColumnVariantOptions]: {
        variant: TVariant
      } & ColumnVariantOptions[TVariant]
    }[keyof ColumnVariantOptions]

/**
 * Column presentation and editor settings, with an optional writer for the rendered cell.
 *
 * @category models
 */
export type DataGridColumnMeta = {
  label?: string
  icon?: React.ComponentType<React.ComponentProps<"svg">>
  writeCell?: {
    (value: unknown): (element: HTMLElement) => void
    (element: HTMLElement, value: unknown): void
  }
} & ColumnVariantMeta

/**
 * An attached file’s identity, media type and byte count, with its URL when available.
 *
 * @category models
 */
export interface FileCellData {
  id: string
  name: string
  size: number
  type: string
  url?: string | undefined
}

/**
 * The row and column identifiers locating a single cell.
 *
 * @category models
 */
export interface CellPosition {
  rowId: string
  columnId: string
}

/**
 * The person and display color associated with a cell position.
 *
 * @category models
 */
export interface CellPresence extends CellPosition {
  name: string
  color: string
}

/**
 * The cell being edited and any character typed to begin the edit.
 *
 * @category models
 */
export interface EditingCell extends CellPosition {
  pendingChar?: string
}

/**
 * The pending character to carry into a newly opened editor.
 *
 * @category models
 */
export interface StartEditingOptions {
  pendingChar?: string
}

/**
 * Where keyboard focus should move after an edit ends.
 *
 * @category models
 */
export interface StopEditingOptions {
  direction?: NavigationDirection
  moveToNextRow?: boolean
}

/**
 * A replacement value addressed to one row and column.
 *
 * @category models
 */
export interface CellUpdate {
  rowId: string
  columnId: string
  value: unknown
}

/**
 * A row identifier and the replacement values keyed by column.
 *
 * @category models
 */
export interface RowUpdate {
  rowId: string
  values: Record<string, unknown>
}

/**
 * Controls batching and history recording for a cell update.
 *
 * @category models
 */
export interface UpdateCellsOptions {
  batch?: boolean
  history?: boolean
}

/**
 * The previous and new values of an identified cell.
 *
 * @category models
 */
export interface CellChange {
  rowId: string
  columnId: string
  previousValue: unknown
  newValue: unknown
}

/**
 * The operation that changed grid data, including edits, row operations and history navigation.
 *
 * @category models
 */
export type DataChangeReason = "edit" | "paste" | "update-cells" | "add-rows" | "delete-rows" | "undo" | "redo"

/**
 * The cause of an update together with its changed cells and added or removed rows.
 *
 * @category models
 */
export interface DataChangeDetails<TData = unknown> {
  reason: DataChangeReason
  changes: CellChange[]
  addedRows: TData[]
  removedRows: TData[]
}

/**
 * The neighboring row identifier used to place new rows.
 *
 * @category models
 */
export interface AddRowsOptions {
  afterRowId?: string
  beforeRowId?: string
}

/**
 * What requested a new row and the triggering event or insertion point when applicable.
 *
 * @category models
 */
export type CreateRowDetails =
  | {
      reason: "add-row-press"
      event?: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement> | undefined
    }
  | { reason: "insert-below"; event: KeyboardEvent; afterRowId: string }
  | { reason: "paste"; event?: undefined }

/**
 * Whether the current history supports undo and redo.
 *
 * @category models
 */
export interface UndoRedoState {
  canUndo: boolean
  canRedo: boolean
}

/**
 * Reads a value from a row’s original record and index.
 *
 * @category models
 */
export interface ColumnValueReader<TData extends RowData = RowData> {
  (row: { original: TData; index: number }): unknown
}

/**
 * A visible column’s index and measured start and end positions.
 *
 * @category models
 */
export interface ColumnWindowItem {
  index: number
  start: number
  end: number
}

/**
 * The visible center columns and the bounds needed to lay them out alongside pinned columns.
 *
 * @category models
 */
export interface ColumnWindow {
  items: ColumnWindowItem[]
  centerStart: number
  centerEnd: number
  startCount: number
  centerCount: number
}

/**
 * The cell model, layout and interaction state used to draw a single grid cell.
 *
 * @category models
 */
export interface DataGridCellProps<TData extends RowData> {
  cell: Cell<DataGridFeatures, TData>
  columnIndex: number
  width: number
  rowHeight: RowHeightValue
  isEditing: boolean
  isFocused: boolean
  isSelected: boolean
  isSearchMatch: boolean
  isActiveSearchMatch: boolean
  presence: CellPresence | null
  readOnly: boolean
  pinned: ColumnPinningPosition
  pinnedOffset: number
  grow: boolean
  showStartBorder: boolean
  showEndBorder: boolean
}

/**
 * A success or failure message for a grid clipboard operation.
 *
 * @category models
 */
export interface ClipboardNotice {
  variant: "success" | "error"
  message: string
}

/**
 * Whether the context menu is open and the coordinates at which it appears.
 *
 * @category models
 */
export interface ContextMenuState {
  open: boolean
  x: number
  y: number
}

/**
 * The clipboard text and number of additional rows awaiting paste confirmation.
 *
 * @category models
 */
export interface PasteDialogState {
  open: boolean
  rowsNeeded: number
  clipboardText: string
}

/**
 * The text, prefix, suffix and emptiness tests available to a grid filter.
 *
 * @category models
 */
export type TextFilterOperator =
  | "contains"
  | "notContains"
  | "equals"
  | "notEquals"
  | "startsWith"
  | "endsWith"
  | "isEmpty"
  | "isNotEmpty"

/**
 * The equality, ordering, interval and emptiness tests for numeric cells.
 *
 * @category models
 */
export type NumberFilterOperator =
  | "equals"
  | "notEquals"
  | "lessThan"
  | "lessThanOrEqual"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "isBetween"
  | "isEmpty"
  | "isNotEmpty"

/**
 * The calendar comparisons and emptiness tests for date cells.
 *
 * @category models
 */
export type DateFilterOperator =
  | "equals"
  | "notEquals"
  | "before"
  | "after"
  | "onOrBefore"
  | "onOrAfter"
  | "isBetween"
  | "isEmpty"
  | "isNotEmpty"

/**
 * The membership and emptiness tests for selectable values.
 *
 * @category models
 */
export type SelectFilterOperator = "is" | "isNot" | "isAnyOf" | "isNoneOf" | "isEmpty" | "isNotEmpty"

/**
 * The two tests for a checked or unchecked cell.
 *
 * @category models
 */
export type BooleanFilterOperator = "isTrue" | "isFalse"

/**
 * An operation accepted by the table’s filter model.
 *
 * @category models
 */
export type FilterOperator =
  | TextFilterOperator
  | NumberFilterOperator
  | DateFilterOperator
  | SelectFilterOperator
  | BooleanFilterOperator

/**
 * A filter operation with its comparison value and optional upper bound.
 *
 * @category models
 */
export interface FilterValue {
  operator: FilterOperator
  value?: string | number | string[]
  endValue?: string | number
}
