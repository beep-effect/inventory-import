/**
 * Editors keep a separate draft, pending uploads and pending deletions for each mounted cell.
 *
 * **Details**
 *
 * Focusing a text editor synchronously lets the browser deliver the opening keystroke to its selection. Escape restores the value from the start of the edit. Unmounting clears the cell’s pending save and error timers.
 *
 * @packageDocumentation
 */

"use client"

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
// Local change: `Effect` and `Result` carry the file actions' outcomes.
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"

import type { RowData } from "@tanstack/react-table"
import type { ToastOptions } from "@ui-sdk/react/toast"
import { cn } from "cn"
import { Upload, X } from "lucide-react"
import * as React from "react"

// Local change: run file-cell actions on the page runtime.
import { pageRuntime } from "@beep/browser/PageRuntime"

import { gridParts } from "@inventory/ui/components/GridParts.data"
import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { Checkbox } from "@inventory/ui/components/checkbox"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator
} from "@inventory/ui/components/command"
import { DataGridCell, useCellValue } from "@inventory/ui/components/data-grid/data-grid-cell"
import { drawnRefs, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import type {
  ColumnSelectOption,
  DataGridCellProps,
  FileCellData,
  RowHeightValue,
  StopEditingOptions
} from "@inventory/ui/components/data-grid/data-grid-types"
import {
  createFileObjectUrl,
  // Local change: upstream imported `execInsertText` here.
  formatDateForDisplay,
  formatDateToString,
  formatFileSize,
  formatNumberForDisplay,
  getBooleanCellValue,
  getCellKey,
  getColumnLabel,
  getColumnVariantOptions,
  getDateCellValue,
  getFileIcon,
  getFilesCellValue,
  getIsInPopover,
  getLineCount,
  getNumberCellValue,
  getOptionCellValue,
  getOptionsCellValue,
  getRowHeightValue,
  getTextCellValue,
  getUrlHref,
  // Local change: upstream also imported `insertTextAtSelection` here.
  moveCaretToEnd,
  parseLocalDate,
  // Local change: `selectEditableText` is imported where upstream imported `replaceEditableText`.
  selectEditableText,
  // Local change: adapt the upload and delete callbacks to Effects.
  settle
} from "@inventory/ui/components/data-grid/data-grid-utils"
// Local change: `getBadgeOverflow` where upstream called `useBadgeOverflow`, whose memo keyed on a label function made
// in each draw and so kept nothing; `oneTimer` where upstream called `useDebouncedCallback`.
import { getBadgeOverflow } from "@inventory/ui/components/data-grid/use-badge-overflow"
import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { Popover, PopoverContent } from "@inventory/ui/components/popover"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Switch } from "@inventory/ui/components/switch"
import { Textarea } from "@inventory/ui/components/textarea"
import { toast } from "@inventory/ui/components/toast"

const CELL_BORDER_WIDTH = 1
const CELL_EDITOR_CLASS_NAME = "max-w-(--available-width) rounded-none p-0 ring-inset transition-none"
const CELL_BADGE_CLASS_NAME = "mt-0.5 mb-px h-4.25 px-1.5 py-0"

/**
 * Edit a short text value within its row.
 *
 * @category constructors
 */
export function ShortTextCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { onCommit, onCancel, textProps } = useEditableText(props)

  return (
    <DataGridCell<TData> {...props} onCommit={onCommit} onCancel={onCancel} commitOnEnter>
      <EditableText {...textProps} />
    </DataGridCell>
  )
}

/**
 * Read or edit a cell containing several lines of text.
 *
 * @category constructors
 */
export function LongTextCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, rowHeight, isEditing, readOnly } = props
  const initialValue = getTextCellValue(useCellValue(cell))
  const { value, setDraftValue, clearDraft } = useCellDraft(textDrafts, {
    key: initialValue,
    fallback: initialValue,
    enabled: isEditing
  })
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const instance = React.useId()
  const kept = useAtomValue(editorKept(instance))
  const saveTimer = useAtomValue(oneTimer(React.useId()))

  const { table } = cell
  const rowId = cell.row.id
  const columnId = cell.column.id
  // Local change: the text box is drawn only while the popover is open, so it comes when the editing starts. The value
  // then is what Escape puts back, and a new editing is not being cancelled: upstream's effect on `isEditing`. The
  // callback is the same function while the table, the row and the column are.
  const textareaRefCallback = useAtomValue(textareaRefs(refKey([instance, table, rowId, columnId])))
  textareaRefCallback.draw((textarea) => {
    textareaRef.current = textarea
    if (textarea === null) return
    kept.setStartValue(getTextCellValue(table.getRowModel().rowsById[rowId]?.getValue(columnId)))
    kept.setCancelling(false)
    return () => {
      textareaRef.current = null
    }
  })

  const debouncedSave = (newValue: string) => {
    saveTimer.start(() => {
      if (!readOnly) {
        cell.setValue(newValue)
      }
    }, Duration.millis(300))
  }

  const onSave = (options?: StopEditingOptions) => {
    saveTimer.cancel()
    if (kept.cancelling()) {
      cell.table.stopEditing(options)
      return
    }
    if (!readOnly && value !== initialValue) {
      cell.setValue(value)
    }
    clearDraft()
    cell.table.stopEditing(options)
  }

  const onCancel = () => {
    saveTimer.cancel()
    kept.setCancelling(true)
    clearDraft()
    const editStartValue = kept.startValue()
    if (!readOnly && getTextCellValue(cell.getValue()) !== editStartValue) {
      cell.setValue(editStartValue)
    }
    cell.table.stopEditing()
  }

  const onOpenChange = (open: boolean) => {
    if (open && !readOnly) {
      cell.startEditing()
    } else {
      onSave()
    }
  }

  const onOpenFocus = () => {
    const textarea = textareaRef.current
    if (textarea === null) return

    textarea.focus()
    const length = textarea.value.length
    textarea.setSelectionRange(length, length)

    // Local change: the browser types the key that opened the editor, after the text (see `typesInPlace` in
    // the grid cell keyboard handler). Upstream typed it here on the next frame, and lost it when a second key came first.
    textarea.scrollTop = textarea.scrollHeight
  }

  const onBlur = () => onSave()

  // Local change: Escape closes the editor and keeps what was typed, as in the published grid, where the popover saved
  // and stopped the key before the grid cell saw it. ui-sdk's popover lets the key reach the cell, which would put the
  // starting value back (`onCancel`), so the text box saves and stops it here.
  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Escape") return
    event.preventDefault()
    event.stopPropagation()
    onSave()
  }

  const onChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = event.target.value
    setDraftValue(newValue)
    debouncedSave(newValue)
  }

  return (
    <DataGridCell<TData> {...props} ref={containerRef} onCommit={onSave} onCancel={onCancel}>
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        rowHeight={rowHeight}
        containerRef={containerRef}
        side="bottom"
        className={gridParts.LongTextCell.className}
        onOpenChange={onOpenChange}
        onOpenFocus={onOpenFocus}
        overlap
      >
        <Textarea
          aria-label={getColumnLabel(cell.column)}
          placeholder="Enter text..."
          className="max-h-75 min-h-37.5 resize-none overflow-y-auto rounded-none border-0 px-2 pt-1.75 shadow-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset dark:bg-transparent"
          ref={textareaRefCallback.ref}
          value={value}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          onChange={onChange}
        />
      </CellEditorPopover>
      <span data-slot="data-grid-cell-content" dir="auto">
        {value}
      </span>
    </DataGridCell>
  )
}

/**
 * Edit a numeric value using the column’s configured number options.
 *
 * @category constructors
 */
export function NumberCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, isEditing, readOnly } = props
  const initialValue = getNumberCellValue(useCellValue(cell))
  const { value, setDraftValue, clearDraft } = useCellDraft(textDrafts, {
    key: initialValue,
    fallback: String(initialValue ?? ""),
    enabled: isEditing
  })
  const inputRef = React.useRef<HTMLInputElement>(null)
  const instance = React.useId()
  const kept = useAtomValue(editorKept(instance))
  const inputRefCallback = useAtomValue(numberInputRefs(refKey([instance, cell.table])))

  const numberMeta = getColumnVariantOptions(cell.column, "number")
  const min = numberMeta?.min
  const max = numberMeta?.max
  const step = numberMeta?.step
  const format = numberMeta?.format
  const displayNumber = getNumberCellValue(value)
  const inputMode =
    min !== undefined && min >= 0
      ? Number.isInteger(min) && (step === undefined || Number.isInteger(step))
        ? "numeric"
        : "decimal"
      : undefined

  const onSave = (options?: StopEditingOptions) => {
    const numValue = Str.isEmpty(value) ? null : Number(value)
    if (!readOnly && numValue !== initialValue) {
      cell.setValue(numValue)
    }
    clearDraft()
    cell.table.stopEditing(options)
  }

  const onBlur = () => {
    // Escape blurs too, and the typed value hasn't been cleared by then.
    if (kept.cancelling()) {
      kept.setCancelling(false)
      cell.table.stopEditing()
      return
    }
    onSave()
  }

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setDraftValue(event.target.value)
  }

  const onCancel = () => {
    clearDraft()
    kept.setCancelling(true)
    inputRef.current?.blur()
  }

  // Local change: the input is drawn only while the cell is edited, so it comes when the editing starts: it takes the
  // focus, and a new editing is not being cancelled (upstream's effect on `isEditing`). The browser types the key over
  // the selection (see `typesInPlace` in the grid cell keyboard handler). Upstream's list also held `setDraftValue`, which its
  // fallback called. The callback is the same function while the table is.
  inputRefCallback.draw((input) => {
    inputRef.current = input
    if (input === null) return
    kept.setCancelling(false)
    input.focus()
    if (hasPendingChar(cell)) input.select()
    return () => {
      inputRef.current = null
    }
  })

  return (
    <DataGridCell<TData>
      {...props}
      className={gridParts.NumberCell.className}
      onCommit={onSave}
      onCancel={onCancel}
      commitOnEnter
    >
      {isEditing ? (
        <input
          aria-label={getColumnLabel(cell.column)}
          type="number"
          inputMode={inputMode}
          ref={inputRefCallback.ref}
          min={min}
          max={max}
          step={step}
          className="w-full [appearance:textfield] border-none bg-transparent p-0 text-right outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          defaultValue={value}
          onChange={onChange}
          onBlur={onBlur}
        />
      ) : (
        <span data-slot="data-grid-cell-content" dir="auto" className="ms-auto tabular-nums">
          {displayNumber === null ? "" : formatNumberForDisplay(displayNumber, { format })}
        </span>
      )}
    </DataGridCell>
  )
}

/**
 * Follow a link from the grid or edit its address.
 *
 * @category constructors
 */
export function UrlCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { isEditing, isFocused } = props
  const { value, onCommit, onCancel, textProps } = useEditableText({
    ...props,
    parse: parseUrlText
  })

  const onWrapperKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isEditing && isFocused && event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      if (Str.isEmpty(value)) return
      const href = getUrlHref(value)
      if (Str.isNonEmpty(href)) {
        window.open(href, "_blank", "noopener,noreferrer")
      } else {
        toastDangerousUrl()
      }
    }
  }

  const onLinkClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (isEditing) {
      event.preventDefault()
      return
    }

    const href = getUrlHref(value)
    if (Str.isEmpty(href)) {
      event.preventDefault()
      toastDangerousUrl()
      return
    }

    event.stopPropagation()
  }

  const displayValue = isEditing ? "" : value
  const urlHref = Str.isNonEmpty(displayValue) ? getUrlHref(displayValue) : ""
  const isDangerousUrl = Str.isNonEmpty(displayValue) && Str.isEmpty(urlHref)

  return (
    <DataGridCell<TData> {...props} onCommit={onCommit} onCancel={onCancel} onKeyDown={onWrapperKeyDown} commitOnEnter>
      {!isEditing && Str.isNonEmpty(displayValue) ? (
        <div data-slot="data-grid-cell-content" dir="auto" className={gridParts.UrlCell.className}>
          <a
            data-focused={isFocused && !isDangerousUrl ? "" : undefined}
            data-invalid={isDangerousUrl ? "" : undefined}
            tabIndex={-1}
            href={urlHref}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary/60 data-focused:text-foreground data-focused:decoration-foreground/50 data-focused:hover:decoration-foreground/70 data-invalid:cursor-not-allowed data-invalid:text-destructive data-invalid:decoration-destructive/50 data-invalid:hover:decoration-destructive/70"
            onClick={onLinkClick}
          >
            {displayValue}
          </a>
        </div>
      ) : (
        <EditableText {...textProps} />
      )}
    </DataGridCell>
  )
}

/**
 * Toggle a cell using the checkbox or switch configured for its column.
 *
 * @category constructors
 */
export function BooleanCell<TData extends RowData>(props: Omit<DataGridCellProps<TData>, "isEditing">) {
  const { cell, isFocused, readOnly } = props
  const value = getBooleanCellValue(useCellValue(cell))
  const control = getColumnVariantOptions(cell.column, "boolean")?.control ?? "checkbox"
  const containerRef = React.useRef<HTMLDivElement>(null)

  const onCheckedChange = (checked: boolean) => {
    if (readOnly) return
    cell.setValue(checked)
  }

  const onWrapperKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (isFocused && !readOnly && (event.key === " " || event.key === "Enter")) {
      event.preventDefault()
      event.stopPropagation()
      onCheckedChange(!value)
    }
  }

  const onWrapperClick = (event: React.MouseEvent) => {
    if (isFocused && !readOnly) {
      event.preventDefault()
      event.stopPropagation()
      onCheckedChange(!value)
    }
  }

  const onControlMouseDown = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    event.preventDefault()
    cell.table.setFocusedCell(cell.row.id, cell.column.id)
    containerRef.current?.focus()
  }

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      isEditing={false}
      onClick={onWrapperClick}
      onKeyDown={onWrapperKeyDown}
      className={gridParts.BooleanCell.className}
    >
      {control === "switch" ? (
        <Switch
          aria-label={getColumnLabel(cell.column)}
          tabIndex={-1}
          size="sm"
          checked={value}
          onCheckedChange={onCheckedChange}
          onClick={stopPropagation}
          onMouseDown={onControlMouseDown}
          onDoubleClick={stopPropagation}
          disabled={readOnly}
        />
      ) : (
        <Checkbox
          aria-label={getColumnLabel(cell.column)}
          tabIndex={-1}
          className="border-primary"
          checked={value}
          onCheckedChange={(checked) => onCheckedChange(checked === true)}
          onClick={stopPropagation}
          onMouseDown={onControlMouseDown}
          onDoubleClick={stopPropagation}
          disabled={readOnly}
        />
      )}
    </DataGridCell>
  )
}

const NO_OPTIONS: ColumnSelectOption[] = []

/**
 * Choose a single value from the column’s available options.
 *
 * @category constructors
 */
export function SelectCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, rowHeight, isEditing, readOnly } = props
  const value = getOptionCellValue(useCellValue(cell))
  const containerRef = React.useRef<HTMLDivElement>(null)
  const commandRef = React.useRef<HTMLDivElement>(null)
  const options = getColumnVariantOptions(cell.column, "select")?.options ?? NO_OPTIONS

  const onValueChange = (newValue: string) => {
    if (readOnly) return
    cell.setValue(newValue)
    cell.table.stopEditing()
  }

  const onOpenFocus = () => {
    commandRef.current?.focus()
  }

  const displayLabel = value !== undefined && Str.isNonEmpty(value) ? getOptionLabel(value, options) : null

  return (
    <DataGridCell<TData> {...props} ref={containerRef} onMouseDown={isEditing ? onEditingCellMouseDown : undefined}>
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        rowHeight={rowHeight}
        containerRef={containerRef}
        className={gridParts.SelectCell.className}
        onOpenFocus={onOpenFocus}
      >
        <Command
          ref={commandRef}
          tabIndex={-1}
          className="bg-transparent p-px outline-none"
          {...(value !== undefined && Str.isNonEmpty(value) ? { defaultValue: value } : {})}
          loop
        >
          <CommandList>
            <CommandGroup className="p-1.5">
              {A.map(options, (option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label]}
                  data-checked={option.value === value}
                  onSelect={() => onValueChange(option.value)}
                >
                  <span>{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CellEditorPopover>
      {displayLabel !== null && Str.isNonEmpty(displayLabel) ? (
        <Badge
          data-slot="data-grid-cell-content"
          dir="auto"
          variant="secondary"
          className="mt-0.5 mb-px h-auto px-1.5 py-0 leading-3.75 whitespace-pre-wrap"
        >
          {displayLabel}
        </Badge>
      ) : null}
    </DataGridCell>
  )
}

/**
 * Choose several values and review the selected options in the cell.
 *
 * @category constructors
 */
export function MultiSelectCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, width, rowHeight, isEditing, readOnly } = props
  const rowId = cell.row.id
  const columnId = cell.column.id
  // Local change: the values are kept while the cell's value is the same array, as upstream's memo kept them: the draft
  // below holds only while its key, this array, is the same.
  const cellValue = optionValuesOf(useCellValue(cell))

  const cellKey = getCellKey(rowId, columnId)

  const {
    value: selectedValues,
    setDraftValue: setDraftValues,
    clearDraft
  } = useCellDraft(optionDrafts, { key: cellValue, fallback: cellValue })
  const {
    value: searchValue,
    setDraftValue: onSearchValueChange,
    clearDraft: clearSearch
  } = useCellDraft(textDrafts, { key: cellKey, fallback: "" })
  const containerRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const options = getColumnVariantOptions(cell.column, "multi-select")?.options ?? NO_OPTIONS

  const commitValues = (newValues: string[]) => {
    setDraftValues(newValues)
    queueMicrotask(() => {
      cell.setValue(newValues)
      clearDraft()
      inputRef.current?.focus()
    })
  }

  const onValueChange = (value: string) => {
    if (readOnly) return
    commitValues(
      A.contains(selectedValues, value) ? A.filter(selectedValues, (v) => v !== value) : [...selectedValues, value]
    )
    clearSearch()
  }

  const removeValue: {
    (event: React.MouseEvent): (valueToRemove: string) => void
    (valueToRemove: string, event: React.MouseEvent): void
  } = dual(2, (valueToRemove: string, event: React.MouseEvent): void => {
    if (readOnly) return
    event.stopPropagation()
    event.preventDefault()
    commitValues(A.filter(selectedValues, (v) => v !== valueToRemove))
  })

  const clearAll = () => {
    if (readOnly) return
    clearDraft()
    cell.setValue([])
    queueMicrotask(() => inputRef.current?.focus())
  }

  const onOpenChange = (open: boolean) => {
    if (!open) clearSearch()
    setCellEditing(cell, open, readOnly)
  }

  const onOpenFocus = () => {
    inputRef.current?.focus()
  }

  const onCommit = (options?: StopEditingOptions) => {
    clearSearch()
    cell.table.stopEditing(options)
  }

  const onCancel = () => {
    clearDraft()
    clearSearch()
    cell.table.stopEditing()
  }

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && Str.isEmpty(searchValue)) {
      event.preventDefault()
      if (A.isReadonlyArrayNonEmpty(selectedValues)) {
        commitValues(A.dropRight(selectedValues, 1))
      } else {
        queueMicrotask(() => inputRef.current?.focus())
      }
    }
    if (event.key === "Escape") {
      event.stopPropagation()
    }
  }

  const displayLabels = A.filter(
    A.map(selectedValues, (value) => getOptionLabel(value, options)),
    (label) => Str.isNonEmpty(label)
  )

  const selectedValuesSet = MutableHashSet.fromIterable(selectedValues)

  const lineCount = getLineCount(rowHeight)

  const { visibleItems: visibleLabels, hiddenCount: hiddenBadgeCount } = getBadgeOverflow({
    items: displayLabels,
    getLabel: (label) => label,
    containerWidth: width,
    lineCount
  })

  return (
    <DataGridCell<TData> {...props} ref={containerRef} onCommit={onCommit} onCancel={onCancel}>
      {isEditing ? (
        <CellEditorPopover
          cell={cell}
          open={isEditing}
          readOnly={readOnly}
          rowHeight={rowHeight}
          containerRef={containerRef}
          className={gridParts.MultiSelectCell.className}
          onOpenChange={onOpenChange}
          onOpenFocus={onOpenFocus}
          overlap
        >
          <Command
            query={searchValue}
            onQueryChange={onSearchValueChange}
            className="bg-transparent p-px **:data-[slot=command-input-wrapper]:min-w-16 **:data-[slot=command-input-wrapper]:flex-1 **:data-[slot=command-input-wrapper]:p-0 **:data-[slot=input-group]:h-auto! **:data-[slot=input-group]:rounded-none! **:data-[slot=input-group]:border-none **:data-[slot=input-group]:bg-transparent **:data-[slot=input-group-addon]:hidden **:data-[slot=input-group]:dark:bg-transparent"
          >
            <div className="flex flex-wrap items-center gap-1 border-b px-3.5 py-2 has-data-[slot=badge]:px-1.75">
              {A.map(selectedValues, (value) => {
                const label = getOptionLabel(value, options)

                return (
                  <Badge key={value} variant="secondary" className="gap-1 px-1.5 py-px">
                    {label}
                    <button
                      aria-label={`Remove ${label}`}
                      type="button"
                      onClick={(event) => removeValue(value, event)}
                      onPointerDown={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                      }}
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                )
              })}
              <CommandInput
                aria-label={`Search ${getColumnLabel(cell.column)}`}
                ref={inputRef}
                onKeyDown={onInputKeyDown}
                placeholder={A.isReadonlyArrayNonEmpty(selectedValues) ? undefined : "Search..."}
                className="p-0! placeholder:text-muted-foreground pointer-coarse:text-base"
              />
            </div>
            <CommandList className="max-h-full">
              <CommandEmpty>No options found.</CommandEmpty>
              <CommandGroup className="max-h-75 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5">
                {A.map(options, (option) => {
                  const isSelected = MutableHashSet.has(selectedValuesSet, option.value)

                  return (
                    <CommandItem
                      key={option.value}
                      value={option.label}
                      onSelect={() => onValueChange(option.value)}
                      data-checked={isSelected}
                    >
                      <span>{option.label}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
              {A.isReadonlyArrayNonEmpty(selectedValues) && (
                <>
                  <CommandSeparator />
                  <CommandGroup className="p-1.5">
                    <CommandItem onSelect={clearAll} className="justify-center text-muted-foreground">
                      Clear all
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </CellEditorPopover>
      ) : null}
      {A.isReadonlyArrayNonEmpty(displayLabels) ? (
        <div className="flex flex-wrap items-center gap-x-1 overflow-hidden">
          {A.map(visibleLabels, (label, index) => (
            <Badge
              key={selectedValues[index]}
              variant="secondary"
              className={cn(
                CELL_BADGE_CLASS_NAME,
                "max-w-full",
                hiddenBadgeCount > 0 && index === visibleLabels.length - 1 && "max-w-[calc(100%-2.75rem)]"
              )}
            >
              <span dir="auto" className="truncate">
                {label}
              </span>
            </Badge>
          ))}
          {hiddenBadgeCount > 0 && <OverflowBadge count={hiddenBadgeCount} />}
        </div>
      ) : null}
    </DataGridCell>
  )
}

/**
 * Read or change the calendar date stored in the row.
 *
 * @category constructors
 */
export function DateCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, rowHeight, isEditing, readOnly } = props
  const value = getDateCellValue(useCellValue(cell))
  const containerRef = React.useRef<HTMLDivElement>(null)
  const isInvalidDate = Str.isNonEmpty(value) && parseLocalDate(value) === null

  // The calendar reads and writes ISO days. A stored day it can read is shown as that day, written the ISO way.
  const selectedDay = Str.isNonEmpty(value)
    ? pipe(O.fromNullishOr(parseLocalDate(value)), O.map(formatDateToString), O.getOrNull)
    : null

  const onDateSelect = (day: unknown) => {
    if (!P.isString(day) || readOnly) return

    cell.setValue(day)
    cell.table.stopEditing()
  }

  return (
    <DataGridCell<TData> {...props} ref={containerRef} onMouseDown={isEditing ? onEditingCellMouseDown : undefined}>
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        rowHeight={rowHeight}
        containerRef={containerRef}
        className={gridParts.DateCell.className}
        initialFocus="[data-slot=calendar-day][tabindex='0']"
      >
        <Calendar
          captionLayout="dropdown"
          mode="single"
          {...(selectedDay !== null ? { defaultMonth: Str.slice(0, 7)(selectedDay) } : {})}
          value={selectedDay}
          onValueChange={onDateSelect}
        />
      </CellEditorPopover>
      <span
        data-slot="data-grid-cell-content"
        dir="auto"
        data-invalid={isInvalidDate ? "" : undefined}
        className="data-invalid:text-destructive"
      >
        {formatDateForDisplay(value)}
      </span>
    </DataGridCell>
  )
}

/**
 * Review and manage the files attached to a row’s cell.
 *
 * @category constructors
 */
export function FileCell<TData extends RowData>(props: DataGridCellProps<TData>) {
  const { cell, width, rowHeight, isEditing, readOnly } = props

  const labelId = React.useId()
  const descriptionId = React.useId()

  const rowId = cell.row.id
  const columnId = cell.column.id
  const cellKey = getCellKey(rowId, columnId)
  // Local change: the files are kept while the cell's value is the same array, as upstream's memo kept them: the error
  // below holds only while its key, this array, is the same.
  const cellValue = filesOf(useCellValue(cell))

  const fileMeta = getColumnVariantOptions(cell.column, "file")
  const maxFileSize = fileMeta?.maxFileSize ?? 10 * 1024 * 1024
  const maxFiles = fileMeta?.maxFiles ?? 10
  const accept = fileMeta?.accept
  const multiple = fileMeta?.multiple ?? false

  const {
    value: uploadingFiles,
    setDraftValue: setUploadingFiles,
    clearDraft: clearUploadingFiles
  } = useCellDraft(uploadDrafts, { key: cellKey, fallback: null })
  const [deletingIds, setDeletingIds] = useAtom(deletingFiles(React.useId()))
  const {
    value: error,
    setDraftValue: setError,
    clearDraft: clearError
  } = useCellDraft(errorDrafts, { key: cellValue, fallback: null })
  // Local change: the error's two seconds are a `oneTimer`, cleared when the cell leaves the screen (upstream's
  // timeout, cleared by an effect's cleanup).
  const errorTimer = useAtomValue(oneTimer(React.useId()))

  const files = uploadingFiles !== null ? [...cellValue, ...uploadingFiles] : cellValue
  const uploadingIds = MutableHashSet.fromIterable(
    uploadingFiles === null ? [] : A.map(uploadingFiles, (file) => file.id)
  )
  const isPending = uploadingFiles !== null || HashSet.size(deletingIds) > 0

  const acceptedTypes =
    accept !== undefined && Str.isNonEmpty(accept) ? A.map(Str.split(accept, ","), (t) => Str.trim(t)) : null

  const flashError: {
    (toastOptions: ToastOptions<React.ReactNode>): (message: string) => void
    (message: string, toastOptions: ToastOptions<React.ReactNode>): void
  } = dual(2, (message: string, toastOptions: ToastOptions<React.ReactNode>): void => {
    setError(message)
    toast(message, toastOptions)
    errorTimer.start(clearError, Duration.seconds(2))
  })

  // Local change: keep file validation and the upload in one Effect.
  const addFiles = Effect.fnUntraced(function* (newFiles: File[]): Effect.fn.Return<void> {
    if (readOnly || isPending || A.isReadonlyArrayEmpty(newFiles)) return
    clearError()

    if (maxFiles !== 0 && cellValue.length + newFiles.length > maxFiles) {
      flashError(`Maximum ${maxFiles} files allowed`, {})
      return
    }

    const accepted: { file: File; data: FileCellData }[] = []
    const rejected: { name: string; reason: string }[] = []

    for (const file of newFiles) {
      const reason = validateFile(file, maxFileSize, acceptedTypes)
      if (reason !== null && Str.isNonEmpty(reason)) {
        rejected.push({ name: file.name, reason })
        continue
      }
      accepted.push({
        file,
        data: {
          id: SecureRandom.uuidV4Unsafe(),
          name: file.name,
          size: file.size,
          type: file.type,
          url: undefined
        }
      })
    }

    const firstRejected = rejected[0]
    if (firstRejected !== undefined) {
      const truncatedName =
        firstRejected.name.length > 20 ? `${pipe(firstRejected.name, Str.slice(0, 20))}...` : firstRejected.name

      flashError(firstRejected.reason, {
        description:
          rejected.length === 1
            ? `"${truncatedName}" has been rejected`
            : `"${truncatedName}" and ${rejected.length - 1} more rejected`
      })
    }

    if (A.isReadonlyArrayEmpty(accepted)) return

    setUploadingFiles(A.map(accepted, ({ data }) => data))

    let uploadedFiles: FileCellData[]

    const options = cell.table.options
    const uploadFiles = options.uploadFiles
    if (uploadFiles != null) {
      // Local change: a refused upload still shows a toast and clears the progress state.
      const uploaded = yield* Effect.result(
        settle(
          () =>
            uploadFiles.call(options, {
              files: A.map(accepted, ({ file }) => file),
              rowId,
              columnId
            }),
          accepted.length === 1
            ? "The file was not uploaded. Try again."
            : `The ${accepted.length} files were not uploaded. Try again.`
        )
      )
      if (Result.isFailure(uploaded)) {
        toast.error(uploaded.failure)
        clearUploadingFiles()
        return
      }
      uploadedFiles = uploaded.success
    } else {
      uploadedFiles = A.map(accepted, ({ file, data }) => ({
        ...data,
        url: createFileObjectUrl(cell.table, file)
      }))
    }

    cell.setValue([...getFilesCellValue(cell.getValue()), ...A.filter(uploadedFiles, (file) => file.url !== undefined)])
    clearUploadingFiles()
  })

  // Local change: keep the delete and its pending state in one Effect.
  const deleteFiles = Effect.fnUntraced(function* (fileIds: string[]): Effect.fn.Return<void> {
    if (readOnly || isPending) return
    clearError()

    const filesToDelete = A.filter(cellValue, (file) => A.contains(fileIds, file.id))
    if (A.isReadonlyArrayEmpty(filesToDelete)) return

    // Local change: the ids in the cell's order (`A.dedupe`), which `deleteFiles` is given as upstream's `Set` gave them,
    // and as a `HashSet`, which the atom holds and the cell reads.
    const idListToDelete = A.dedupe(A.map(filesToDelete, (file) => file.id))
    const idsToDelete = HashSet.fromIterable(idListToDelete)
    setDeletingIds(idsToDelete)

    const options = cell.table.options
    const deleteFiles = options.deleteFiles
    if (deleteFiles != null) {
      // Local change: a refused delete still shows a toast and clears the pending state.
      const deleted = yield* Effect.result(
        settle(
          () =>
            deleteFiles.call(options, {
              fileIds: idListToDelete,
              rowId,
              columnId
            }),
          A.match(filesToDelete, {
            onEmpty: () => "The files were not deleted. Try again.",
            onNonEmpty: ([first, ...others]) =>
              A.isReadonlyArrayEmpty(others)
                ? `${first.name} was not deleted. Try again.`
                : "The files were not deleted. Try again."
          })
        )
      )
      if (Result.isFailure(deleted)) {
        toast.error(deleted.failure)
        setDeletingIds(HashSet.empty())
        return
      }
    }

    cell.setValue(A.filter(getFilesCellValue(cell.getValue()), (file) => !HashSet.has(idsToDelete, file.id)))
    setDeletingIds(HashSet.empty())
  })

  const containerRef = React.useRef<HTMLDivElement>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const dropzoneRef = React.useRef<HTMLDivElement>(null)

  const onDropFiles = (droppedFiles: File[]) => {
    pageRuntime().runFork(addFiles(droppedFiles))
  }

  const { isDragActive: isDraggingOver, dropTargetProps: cellDropProps } = useFileDropTarget(onDropFiles)
  const { isDragActive: isDragging, dropTargetProps: dropzoneDropProps } = useFileDropTarget(onDropFiles)

  const onDropzoneClick = () => {
    fileInputRef.current?.click()
  }

  const onDropzoneKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      onDropzoneClick()
    }
  }

  const onFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = A.fromIterable(event.target.files ?? [])
    pageRuntime().runFork(addFiles(selectedFiles))
    event.target.value = ""
  }

  const onOpenChange = (open: boolean) => {
    clearError()
    setCellEditing(cell, open, readOnly)
  }

  const onOpenFocus = () => {
    queueMicrotask(() => {
      dropzoneRef.current?.focus()
    })
  }

  const onCancel = () => {
    clearError()
    cell.table.stopEditing()
  }

  const onWrapperKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (isEditing && event.key === " ") {
      event.preventDefault()
      onDropzoneClick()
    }
  }

  const lineCount = getLineCount(rowHeight)

  const { visibleItems: visibleFiles, hiddenCount: hiddenFileCount } = getBadgeOverflow({
    items: files,
    getLabel: (file) => file.name,
    containerWidth: width,
    lineCount,
    cacheKeyPrefix: "file",
    iconSize: 12,
    maxWidth: 100
  })

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      {...cellDropProps}
      onCancel={onCancel}
      onKeyDown={onWrapperKeyDown}
      className={cn({
        "ring-1 ring-primary/80 ring-inset": isDraggingOver
      })}
    >
      {isEditing ? (
        <CellEditorPopover
          cell={cell}
          open={isEditing}
          readOnly={readOnly}
          rowHeight={rowHeight}
          containerRef={containerRef}
          className={gridParts.FileCell.className}
          onOpenChange={onOpenChange}
          onOpenFocus={onOpenFocus}
          onKeyDown={stopEscape}
          overlap
        >
          <div className="flex flex-col gap-2 p-3">
            <span id={labelId} className="sr-only">
              File upload
            </span>
            <div
              role="region"
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              aria-invalid={error !== null && Str.isNonEmpty(error)}
              aria-disabled={isPending}
              data-dragging={isDragging ? "" : undefined}
              data-invalid={error !== null && Str.isNonEmpty(error) ? "" : undefined}
              data-disabled={isPending ? "" : undefined}
              tabIndex={isDragging || isPending ? -1 : 0}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 transition-colors outline-none hover:bg-accent/30 focus-visible:border-ring/50 data-dragging:border-primary/30 data-dragging:bg-accent/30 data-invalid:border-destructive data-invalid:ring-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50"
              ref={dropzoneRef}
              onClick={onDropzoneClick}
              {...dropzoneDropProps}
              onKeyDown={onDropzoneKeyDown}
            >
              <Upload className="size-8 text-muted-foreground" />
              <div className="text-center text-sm">
                <p className="font-medium">{isDragging ? "Drop files here" : "Drag files here"}</p>
                <p className="text-xs text-muted-foreground">or click to browse</p>
              </div>
              <p id={descriptionId} className="text-xs text-muted-foreground">
                {maxFileSize !== 0 && !Number.isNaN(maxFileSize)
                  ? `Max size: ${formatFileSize(maxFileSize)}${maxFiles !== 0 && !Number.isNaN(maxFiles) ? ` • Max ${maxFiles} files` : ""}`
                  : maxFiles !== 0 && !Number.isNaN(maxFiles)
                    ? `Max ${maxFiles} files`
                    : "Select files to upload"}
              </p>
            </div>
            <input
              type="file"
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              multiple={multiple}
              accept={accept}
              className="sr-only"
              ref={fileInputRef}
              onChange={onFileInputChange}
            />
            {A.isReadonlyArrayNonEmpty(files) && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    {files.length} {files.length === 1 ? "file" : "files"}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-6 text-xs text-muted-foreground"
                    onClick={() => {
                      pageRuntime().runFork(deleteFiles(A.map(cellValue, (file) => file.id)))
                    }}
                    disabled={isPending}
                  >
                    Clear all
                  </Button>
                </div>
                <div className="max-h-50 space-y-1 overflow-y-auto">
                  {A.map(files, (file) => {
                    const FileIcon = getFileIcon(file.type)
                    const isFileUploading = MutableHashSet.has(uploadingIds, file.id)
                    const isFileDeleting = HashSet.has(deletingIds, file.id)
                    const isFilePending = isFileUploading || isFileDeleting

                    return (
                      <div
                        key={file.id}
                        data-pending={isFilePending ? "" : undefined}
                        className="flex items-center gap-2 rounded-md border bg-muted/50 px-2 py-1.5 data-pending:opacity-60"
                      >
                        {FileIcon && <FileIcon className="size-4 shrink-0 text-muted-foreground" />}
                        <div className="flex-1 overflow-hidden">
                          <p className="truncate text-sm">{file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {isFileUploading
                              ? "Uploading..."
                              : isFileDeleting
                                ? "Deleting..."
                                : formatFileSize(file.size)}
                          </p>
                        </div>
                        <Button
                          aria-label={`Remove ${file.name}`}
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-5 rounded-sm"
                          onClick={() => {
                            pageRuntime().runFork(deleteFiles([file.id]))
                          }}
                          disabled={isPending}
                        >
                          <X className="size-3" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </CellEditorPopover>
      ) : null}
      {isDraggingOver ? (
        <div className="flex items-center justify-center gap-2 text-sm text-primary">
          <Upload className="size-4" />
          <span>Drop files here</span>
        </div>
      ) : A.isReadonlyArrayNonEmpty(files) ? (
        <div className="flex flex-wrap items-center gap-x-1 overflow-hidden">
          {A.map(visibleFiles, (file) => {
            const isUploading = MutableHashSet.has(uploadingIds, file.id)

            if (isUploading) {
              return (
                <Skeleton
                  key={file.id}
                  className="mt-0.5 mb-px h-4.25 shrink-0 px-1.5"
                  style={{
                    width: `${Math.min(file.name.length * 8 + 30, 100)}px`
                  }}
                />
              )
            }

            const FileIcon = getFileIcon(file.type)

            return (
              <Badge key={file.id} variant="secondary" className={cn(CELL_BADGE_CLASS_NAME, "gap-1")}>
                {FileIcon && <FileIcon className="size-3 shrink-0" />}
                <span dir="auto" className="max-w-25 truncate">
                  {file.name}
                </span>
              </Badge>
            )
          })}
          {hiddenFileCount > 0 && <OverflowBadge count={hiddenFileCount} />}
        </div>
      ) : null}
    </DataGridCell>
  )
}

interface OverflowBadgeProps {
  count: number
}

function OverflowBadge({ count }: OverflowBadgeProps) {
  return (
    <Badge variant="outline" dir="ltr" className={cn(CELL_BADGE_CLASS_NAME, gridParts.OverflowBadge.className)}>
      +{count}
    </Badge>
  )
}

interface CellEditorPopoverProps<TData extends RowData> extends Omit<
  React.ComponentProps<typeof PopoverContent>,
  "align" | "alignOffset" | "sideOffset"
> {
  cell: DataGridCellProps<TData>["cell"]
  open: boolean
  readOnly: boolean
  rowHeight: RowHeightValue
  containerRef: React.RefObject<HTMLDivElement | null>
  onOpenChange?: (open: boolean) => void
  onOpenFocus?: () => void
  overlap?: boolean
}

function CellEditorPopover<TData extends RowData>({
  cell,
  open,
  readOnly,
  rowHeight,
  containerRef,
  onOpenChange,
  onOpenFocus,
  overlap,
  className,
  ...props
}: CellEditorPopoverProps<TData>) {
  const onEditorOpenChange = (nextOpen: boolean) => {
    if (onOpenChange != null) {
      onOpenChange(nextOpen)
    } else {
      setCellEditing(cell, nextOpen, readOnly)
    }
  }

  // The editor's own opening focus: `onOpenFocus` focuses (and places the caret), and the popover keeps that element.
  // An editor that focuses later (the file cell, after a microtask) gives the popover nothing to move.
  const focusEditor = (): HTMLElement | undefined => {
    onOpenFocus?.()
    const active = document.activeElement
    return active instanceof HTMLElement && active.closest("[data-grid-cell-editor]") !== null ? active : undefined
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (
          !nextOpen &&
          details.reason === "outside-press" &&
          getIsOnCell({ containerRef, target: details.event?.target })
        ) {
          details.cancel()
          return
        }
        onEditorOpenChange(nextOpen)
      }}
    >
      <PopoverContent
        aria-label={getColumnLabel(cell.column)}
        data-grid-cell-editor=""
        anchor={cellAnchor(containerRef)}
        align="start"
        sideOffset={overlap === true ? getOverlapOffset(rowHeight) : 0}
        className={cn(CELL_EDITOR_CLASS_NAME, className)}
        initialFocus={onOpenFocus != null ? focusEditor : "auto"}
        finalFocus={() => getCellEditorFinalFocus(containerRef)}
        {...props}
      />
    </Popover>
  )
}

interface UseEditableTextOptions<TData extends RowData> extends DataGridCellProps<TData> {
  parse?: (text: string) => string | null
}

function useEditableText<TData extends RowData>({
  cell,
  isEditing,
  readOnly,
  parse = parsePlainText
}: UseEditableTextOptions<TData>) {
  const initialValue = getTextCellValue(useCellValue(cell))
  const { value, setDraftValue, clearDraft } = useCellDraft(textDrafts, {
    key: initialValue,
    fallback: initialValue,
    enabled: isEditing
  })
  const textRef = React.useRef<HTMLDivElement>(null)
  const kept = useAtomValue(editorKept(React.useId()))

  // Local change: one ref callback for the two effects upstream ran on the text. While the cell is not edited, the text
  // shows the value (upstream's layout effect on the value and `isEditing`), so the callback changes with the value.
  // When the editing starts, the text takes the focus with the value in it, selected when a key opened the editor, so
  // the browser types the key over it (see `typesInPlace` in the grid cell keyboard handler), else with the caret after it; when
  // it ends, the text scrolls back to its start (upstream's effect, which acted only when `isEditing` changed). So the
  // callback stays the same while the cell is edited, however the typed value changes.
  const textRefCallback = kept.ref(isEditing ? [true] : [false, initialValue], () =>
    isEditing
      ? (element: HTMLDivElement | null) => {
          textRef.current = element
          if (element === null) return
          element.focus()

          if (Str.isEmpty(element.textContent) && Str.isNonEmpty(value)) {
            element.textContent = value
          }

          if (hasPendingChar(cell)) {
            selectEditableText(element)
          } else if (Str.isNonEmpty(element.textContent)) {
            moveCaretToEnd(element)
          }
          return () => {
            textRef.current = null
          }
        }
      : (element: HTMLDivElement | null) => {
          textRef.current = element
          if (element === null) return
          if (element.textContent !== initialValue) {
            element.textContent = initialValue
          }
          element.scrollLeft = 0
          return () => {
            textRef.current = null
          }
        }
  )

  const onSave = (options?: StopEditingOptions) => {
    const value = parse(textRef.current?.textContent ?? "")
    if (!readOnly && value !== parse(initialValue)) {
      cell.setValue(value)
    }
    clearDraft()
    cell.table.stopEditing(options)
  }

  const onBlur = () => onSave()

  const onInput = (event: React.InputEvent<HTMLDivElement>) => {
    setDraftValue(event.currentTarget.textContent ?? "")
  }

  const onCancel = () => {
    clearDraft()
    const element = textRef.current
    if (element === null) return
    // Blurring saves the DOM text, so the typed text is undone first.
    element.textContent = initialValue
    element.blur()
  }

  return {
    value,
    onCommit: onSave,
    onCancel,
    textProps: {
      ref: textRefCallback,
      isEditing,
      label: getColumnLabel(cell.column),
      value,
      onBlur,
      onInput
    }
  }
}

function parsePlainText(text: string) {
  return text
}

function parseUrlText(text: string) {
  return Str.trim(text) || null
}

interface EditableTextProps extends React.ComponentProps<"div"> {
  isEditing: boolean
  label: string
  value: string
}

function EditableText({ isEditing, label, value, className, ...props }: EditableTextProps) {
  return (
    <div
      role={isEditing ? "textbox" : undefined}
      aria-label={isEditing ? label : undefined}
      data-slot="data-grid-cell-content"
      dir="auto"
      contentEditable={isEditing}
      tabIndex={-1}
      suppressContentEditableWarning
      {...props}
      className={cn(
        gridParts.EditableText.className,
        {
          "whitespace-nowrap **:inline **:whitespace-nowrap [&_br]:hidden": isEditing
        },
        className
      )}
    >
      {isEditing ? "" : value}
    </div>
  )
}

/**
 * What one editor on screen keeps between draws, where upstream kept refs that were not DOM nodes: whether the edit is
 * being cancelled, the value Escape puts back, and its ref callback, made again only when what it closes over changes.
 */
interface EditorKept {
  readonly cancelling: () => boolean
  readonly setCancelling: (cancelling: boolean) => void
  readonly startValue: () => string
  readonly setStartValue: (value: string) => void
  readonly ref: {
    <T>(make: () => React.RefCallback<T>): (deps: ReadonlyArray<unknown>) => React.RefCallback<T>
    <T>(deps: ReadonlyArray<unknown>, make: () => React.RefCallback<T>): React.RefCallback<T>
  }
}

/**
 * An editor's `EditorKept`, made for each instance (its `useId`); read it with `useAtomValue` to keep it. It is let go
 * the moment nobody reads it, so a cell drawn again for another row starts afresh, as upstream's refs did.
 */
const editorKept = Atom.family((_instance: string) =>
  Atom.readable((): EditorKept => {
    let cancelling = false
    let startValue = ""
    let kept: { readonly deps: ReadonlyArray<unknown>; readonly ref: React.RefCallback<any> } | undefined
    return {
      cancelling: () => cancelling,
      setCancelling: (next) => {
        cancelling = next
      },
      startValue: () => startValue,
      setStartValue: (next) => {
        startValue = next
      },
      ref: dual(2, <T,>(deps: ReadonlyArray<unknown>, make: () => React.RefCallback<T>): React.RefCallback<T> => {
        if (
          kept !== undefined &&
          kept.deps.length === deps.length &&
          A.every(kept.deps, (dep, index) => Object.is(dep, deps[index]))
        ) {
          return kept.ref
        }
        const ref = make()
        kept = { deps, ref }
        return ref
      })
    }
  }).pipe(Atom.setIdleTTL(0))
)

/** The long text editor's ref callbacks, one for each editor on screen and the cell it edits. */
const textareaRefs = drawnRefs<HTMLTextAreaElement>(0)

/** The number editor's ref callbacks, one for each editor on screen and its table. */
const numberInputRefs = drawnRefs<HTMLInputElement>(0)

/** A draft typed into one cell: its value holds only while the cell's value it was typed over (its key) is the same. */
interface CellDraft<TValue> {
  readonly key: unknown
  readonly value: TValue
}

/** The drafts of one kind of value, one atom for each cell on screen (its `useId`). */
function cellDrafts<TValue>() {
  return Atom.family((_instance: string) => Atom.make<CellDraft<TValue> | null>(null))
}

type CellDrafts<TValue> = ReturnType<typeof cellDrafts<TValue>>

const textDrafts = cellDrafts<string>()
const optionDrafts = cellDrafts<string[]>()
const uploadDrafts = cellDrafts<FileCellData[] | null>()
const errorDrafts = cellDrafts<string | null>()

/** The files one file cell on screen is removing, made for each instance (its `useId`). */
const deletingFiles = Atom.family((_instance: string) => Atom.make<HashSet.HashSet<string>>(HashSet.empty<string>()))

/** Whether files are dragged over one drop target on screen, made for each instance (its `useId`). */
const fileDragActive = Atom.family((_instance: string) => Atom.make(false))

interface UseCellDraftOptions<TValue> {
  key: unknown
  fallback: TValue
  enabled?: boolean
}

function useCellDraft<TValue>(
  drafts: CellDrafts<TValue>,
  { key, fallback, enabled = true }: UseCellDraftOptions<TValue>
) {
  const [draft, setDraft] = useAtom(drafts(React.useId()))
  const value = enabled && draft !== null && draft.key === key ? draft.value : fallback

  const setDraftValue = (newValue: TValue) => setDraft({ key, value: newValue })

  const clearDraft = () => setDraft(null)

  return { value, setDraftValue, clearDraft }
}

// What a cell's value holds, kept while that value is the same object, as upstream's memo on it kept it: a draft keyed
// by it holds only while it is the same array.
const NO_OPTION_VALUES: string[] = []
const optionValuesKept = new WeakMap<object, string[]>()

function optionValuesOf(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return NO_OPTION_VALUES
  const kept = optionValuesKept.get(value)
  if (kept !== undefined) return kept
  const values = getOptionsCellValue(value)
  optionValuesKept.set(value, values)
  return values
}

const NO_FILES: FileCellData[] = []
const filesKept = new WeakMap<object, FileCellData[]>()

function filesOf(value: unknown): FileCellData[] {
  if (typeof value !== "object" || value === null) return NO_FILES
  const kept = filesKept.get(value)
  if (kept !== undefined) return kept
  const files = getFilesCellValue(value)
  filesKept.set(value, files)
  return files
}

// Local change: plain functions where upstream had a hook of two memoised callbacks. The editor renders in place, inside
// the cell, so "on the cell" means inside the cell's container and not inside the editor.

/** The editor sits on its cell: a rectangle read from the cell's container at each check. */
function cellAnchor(containerRef: React.RefObject<HTMLDivElement | null>) {
  return {
    getBoundingClientRect: () => containerRef.current?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 }
  }
}

/** A press on the cell itself keeps its editor open, as a press on Radix's anchor did. */
function getIsOnCell({
  containerRef,
  target
}: {
  readonly containerRef: React.RefObject<HTMLDivElement | null>
  readonly target: unknown
}): boolean {
  return (
    target instanceof Element &&
    containerRef.current?.contains(target) === true &&
    target.closest("[data-grid-cell-editor]") === null
  )
}

/** Focus goes back to the cell when the editor closes, unless it is already on another part of the grid. */
function getCellEditorFinalFocus(containerRef: React.RefObject<HTMLDivElement | null>): HTMLElement | null {
  const container = containerRef.current
  const active = document.activeElement
  const isOnGrid = container?.closest('[role="grid"]')?.contains(active) === true && !getIsInPopover(active)
  return isOnGrid ? null : container
}

function getOverlapOffset(rowHeight: RowHeightValue) {
  return -getRowHeightValue(rowHeight) + CELL_BORDER_WIDTH
}

const setCellEditing: {
  (open: boolean, readOnly: boolean): <TData extends RowData>(cell: DataGridCellProps<TData>["cell"]) => void
  <TData extends RowData>(cell: DataGridCellProps<TData>["cell"], open: boolean, readOnly: boolean): void
} = dual(3, <TData extends RowData>(cell: DataGridCellProps<TData>["cell"], open: boolean, readOnly: boolean): void => {
  if (open && !readOnly) {
    cell.startEditing()
  } else {
    cell.table.stopEditing()
  }
})

function getPendingChar<TData extends RowData>(cell: DataGridCellProps<TData>["cell"]) {
  return cell.table.getEditingCell()?.pendingChar ?? null
}

/** Whether the editing was opened by a key that the editor will type. */
function hasPendingChar<TData extends RowData>(cell: DataGridCellProps<TData>["cell"]) {
  const pendingChar = getPendingChar(cell)
  return pendingChar !== null && Str.isNonEmpty(pendingChar)
}

function onEditingCellMouseDown(event: React.MouseEvent) {
  event.preventDefault()
}

const getOptionLabel: {
  (options: ColumnSelectOption[]): (value: string) => string
  (value: string, options: ColumnSelectOption[]): string
} = dual(
  2,
  (value: string, options: ColumnSelectOption[]): string =>
    O.getOrUndefined(A.findFirst(options, (option) => option.value === value))?.label ?? value
)

const validateFile: {
  (maxFileSize: number, acceptedTypes: string[] | null): (file: File) => string | null
  (file: File, maxFileSize: number, acceptedTypes: string[] | null): string | null
} = dual(3, (file: File, maxFileSize: number, acceptedTypes: string[] | null): string | null => {
  if (maxFileSize !== 0 && file.size > maxFileSize) {
    return `File size exceeds ${formatFileSize(maxFileSize)}`
  }
  if (acceptedTypes !== null) {
    const fileExtension = `.${A.lastNonEmpty(Str.split(file.name, "."))}`
    const isAccepted = A.some(acceptedTypes, (type) => {
      if (pipe(type, Str.endsWith("/*"))) {
        const baseType = pipe(type, Str.slice(0, -2))
        return pipe(file.type, Str.startsWith(`${baseType}/`))
      }
      if (pipe(type, Str.startsWith("."))) {
        return Str.toLowerCase(fileExtension) === Str.toLowerCase(type)
      }
      return file.type === type
    })
    if (!isAccepted) {
      return "File type not accepted"
    }
  }
  return null
})

function useFileDropTarget(onDropFiles: (files: File[]) => void) {
  const [isDragActive, setIsDragActive] = useAtom(fileDragActive(React.useId()))

  const onDragEnter = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (A.contains(event.dataTransfer.types, "Files")) {
      setIsDragActive(true)
    }
  }

  const onDragLeave = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (getIsDragLeaving(event)) setIsDragActive(false)
  }

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragActive(false)

    const droppedFiles = A.fromIterable(event.dataTransfer.files)
    if (A.isReadonlyArrayNonEmpty(droppedFiles)) {
      onDropFiles(droppedFiles)
    }
  }

  return {
    isDragActive,
    dropTargetProps: {
      onDragEnter,
      onDragLeave,
      onDragOver: onFileDragOver,
      onDrop
    }
  }
}

function getIsDragLeaving(event: React.DragEvent) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = event.clientX
  const y = event.clientY
  return x <= rect.left || x >= rect.right || y <= rect.top || y >= rect.bottom
}

function onFileDragOver(event: React.DragEvent) {
  event.preventDefault()
  event.stopPropagation()
}

function toastDangerousUrl() {
  toast.error("Invalid URL", {
    description: "URL contains a dangerous protocol (javascript:, data:, vbscript:, or file:)"
  })
}

// Local change: one handler where upstream memoised the same body in each cell.
function stopPropagation(event: { readonly stopPropagation: () => void }) {
  event.stopPropagation()
}

/** Escape in the file editor closes the editor only; the popover closes itself, and the cell does not see the key. */
function stopEscape(event: React.KeyboardEvent) {
  if (event.key === "Escape") event.stopPropagation()
}
