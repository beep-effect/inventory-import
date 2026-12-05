/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * The checkboxes' handlers were `useCallback`s that go to Radix's checkbox, where nothing compares them by identity, so
 * they are plain functions. The one hook left is `useId`, which ties each checkbox to its hitbox's label.
 *
 * @packageDocumentation
 */

"use client"

import { dual } from "effect/Function"

import type { CellContext, ColumnDef, HeaderContext, RowData, TableState } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { cn } from "cn"
import * as React from "react"

import { Checkbox } from "@inventory/ui/components/checkbox"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"

type HitboxSize = "default" | "sm" | "lg"

interface GetDataGridSelectColumnOptions<TData extends RowData> extends Omit<
  Partial<ColumnDef<DataGridFeatures, TData>>,
  "id" | "header" | "cell"
> {
  enableRowMarkers?: boolean
  readOnly?: boolean
  hitboxSize?: HitboxSize
  debug?: boolean
}

/**
 * Build the grid column used to select individual rows.
 *
 * @category constructors
 */
export function getDataGridSelectColumn<TData extends RowData>({
  size = 40,
  hitboxSize = "default",
  enableHiding = false,
  enableResizing = false,
  enableSorting = false,
  enableRowMarkers = false,
  readOnly = false,
  debug = false,
  ...props
}: GetDataGridSelectColumnOptions<TData> = {}): ColumnDef<DataGridFeatures, TData> {
  return {
    id: "select",
    header: ({ table }) => (
      <DataGridSelectHeader table={table} hitboxSize={hitboxSize} readOnly={readOnly} debug={debug} />
    ),
    cell: ({ row, column, table }) => (
      <DataGridSelectCell
        table={table}
        column={column}
        row={row}
        hitboxSize={hitboxSize}
        enableRowMarkers={enableRowMarkers}
        readOnly={readOnly}
        debug={debug}
      />
    ),
    size,
    enableHiding,
    enableResizing,
    enableSorting,
    ...props
  }
}

interface DataGridSelectHeaderProps<TData extends RowData> extends Pick<
  HeaderContext<DataGridFeatures, TData>,
  "table"
> {
  hitboxSize?: HitboxSize
  readOnly?: boolean
  debug?: boolean
}

function DataGridSelectHeader<TData extends RowData>({
  table,
  hitboxSize,
  readOnly,
  debug
}: DataGridSelectHeaderProps<TData>) {
  function onCheckedChange(value: boolean) {
    table.toggleAllPageRowsSelected(value)
  }

  if (readOnly === true) {
    return <div className="flex translate-y-0.5 items-center ps-1 text-sm text-muted-foreground">#</div>
  }

  return (
    <Subscribe source={table.store} selector={selectSelectAllState}>
      {({ rowSelection }) => (
        <DataGridSelectCheckbox
          aria-label="Select all"
          checked={
            getHasKeys(rowSelection) &&
            (table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && "indeterminate"))
          }
          hitboxSize={hitboxSize}
          debug={debug}
          onCheckedChange={onCheckedChange}
        />
      )}
    </Subscribe>
  )
}

function selectSelectAllState(state: TableState<DataGridFeatures>) {
  return {
    rowSelection: state.rowSelection,
    columnFilters: state.columnFilters
  }
}

interface DataGridSelectCheckboxProps extends Omit<React.ComponentProps<typeof Checkbox>, "id"> {
  rowNumber?: number | undefined
  hitboxSize?: HitboxSize | undefined
  debug?: boolean | undefined
}

function DataGridSelectCheckbox({
  checked,
  rowNumber,
  hitboxSize,
  debug,
  className,
  ...props
}: DataGridSelectCheckboxProps) {
  const id = React.useId()

  if (rowNumber !== undefined) {
    return (
      <DataGridSelectHitbox htmlFor={id} size={hitboxSize} debug={debug}>
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-s-3 top-1.5 flex size-4 translate-y-[3.5px] items-center justify-center text-xs text-muted-foreground tabular-nums group-hover:opacity-0 group-has-focus-visible:opacity-0",
            checked && "opacity-0"
          )}
        >
          {rowNumber}
        </div>
        <Checkbox
          id={id}
          tabIndex={-1}
          className={cn(
            "relative translate-y-[3.5px] transition-none hover:border-primary/40",
            "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=checked]:opacity-100",
            className
          )}
          checked={checked}
          {...props}
        />
      </DataGridSelectHitbox>
    )
  }

  return (
    <DataGridSelectHitbox htmlFor={id} size={hitboxSize} debug={debug}>
      <Checkbox
        id={id}
        tabIndex={-1}
        className={cn("relative translate-y-[3.5px] transition-none hover:border-primary/40", className)}
        checked={checked}
        {...props}
      />
    </DataGridSelectHitbox>
  )
}

interface DataGridSelectHitboxProps {
  htmlFor: string
  size?: HitboxSize | undefined
  debug?: boolean | undefined
  children: React.ReactNode
}

function DataGridSelectHitbox({ htmlFor, size, debug, children }: DataGridSelectHitboxProps) {
  return (
    <div
      className={cn(
        "group relative -mt-1.75 -mb-2 h-[calc(100%+0.9375rem)] pt-1.75 pb-2",
        size === "default" && "-ms-3 -me-2 ps-3 pe-2",
        size === "sm" && "-ms-3 -me-1.5 ps-3 pe-1.5",
        size === "lg" && "-mx-3 px-3"
      )}
    >
      {children}
      <label
        htmlFor={htmlFor}
        className={cn(
          "absolute inset-0 cursor-pointer",
          debug && "border border-dashed border-destructive bg-destructive/20"
        )}
      />
    </div>
  )
}

function getHasKeys(object: object) {
  for (const _ in object) return true
  return false
}

interface DataGridSelectCellProps<TData extends RowData> extends Pick<
  CellContext<DataGridFeatures, TData>,
  "row" | "column" | "table"
> {
  hitboxSize?: HitboxSize
  enableRowMarkers?: boolean
  readOnly?: boolean
  debug?: boolean
}

function DataGridSelectCell<TData extends RowData>({
  table,
  column,
  row,
  hitboxSize,
  enableRowMarkers,
  readOnly,
  debug
}: DataGridSelectCellProps<TData>) {
  const onToggle: {
    (shiftKey: boolean): (checked: boolean) => void
    (checked: boolean, shiftKey: boolean): void
  } = dual(2, (checked: boolean, shiftKey: boolean): void => {
    table.setFocusedCell(row.id, column.id)
    row.getToggleSelectedHandler()({ target: { checked }, shiftKey })
  })

  function onCheckedChange(value: boolean) {
    onToggle(value, false)
  }

  function onClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (!event.shiftKey) return
    event.preventDefault()
    onToggle(!row.getIsSelected(), true)
  }

  // `row` is stable, so selection and numbering come from a subscription.
  return (
    <Subscribe
      source={table.store}
      selector={() => ({
        isSelected: row.getIsSelected(),
        rowNumber: enableRowMarkers === true ? row.getDisplayIndex() + 1 : undefined
      })}
    >
      {({ isSelected, rowNumber }) =>
        readOnly === true ? (
          <div className="flex items-center ps-1 text-xs text-muted-foreground tabular-nums">
            {rowNumber ?? row.index + 1}
          </div>
        ) : (
          <DataGridSelectCheckbox
            aria-label={rowNumber !== undefined && rowNumber !== 0 ? `Select row ${rowNumber}` : "Select row"}
            checked={isSelected}
            rowNumber={rowNumber}
            hitboxSize={hitboxSize}
            debug={debug}
            onCheckedChange={onCheckedChange}
            onClick={onClick}
          />
        )
      }
    </Subscribe>
  )
}
