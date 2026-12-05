/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * Its native Set moved to Effect's collections (collections:check, 2026-11-29): the rows Delete removes are a list
 * without repeats (`A.dedupe`).
 * The menu's handlers were `useCallback`s that nothing compares by identity (they go to Radix's menu items), so they
 * are plain functions; the trigger's style was a memo, and is a plain object.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"

import type { ReactTable, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { CopyIcon, EraserIcon, ScissorsIcon, Trash2Icon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

// Local change: clipboard actions use the page runtime at the menu event boundary.
// Local change: the page's one runtime is @beep/browser's (goals/ui-grammar, step 7), no longer the kit's own.
import { pageRuntime } from "@beep/browser/PageRuntime"

import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import type { ContextMenuState } from "@inventory/ui/components/data-grid/data-grid-types"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

interface DataGridContextMenuProps<TData extends RowData> {
  table: ReactTable<DataGridFeatures, TData, unknown>
  dataGridRef: React.RefObject<HTMLDivElement | null>
}

/**
 * Choose an action for the grid selection from its context menu.
 *
 * @category constructors
 */
export function DataGridContextMenu<TData extends RowData>(props: DataGridContextMenuProps<TData>) {
  return (
    <Subscribe source={props.table.atoms.contextMenu}>
      {(contextMenu) => (contextMenu.open ? <ContextMenu {...props} contextMenu={contextMenu} /> : null)}
    </Subscribe>
  )
}

interface ContextMenuProps<TData extends RowData> extends DataGridContextMenuProps<TData> {
  contextMenu: ContextMenuState
}

const ContextMenu = React.memo(ContextMenuImpl, (prev, next) => {
  if (prev.contextMenu.open !== next.contextMenu.open) return false
  if (!next.contextMenu.open) return true
  return prev.contextMenu.x === next.contextMenu.x && prev.contextMenu.y === next.contextMenu.y
}) as typeof ContextMenuImpl

function ContextMenuImpl<TData extends RowData>({ table, dataGridRef, contextMenu }: ContextMenuProps<TData>) {
  const readOnly = table.getIsReadOnly()
  const canDeleteRows = !readOnly && table.options.enableRowDeletion === true

  const triggerStyle: React.CSSProperties = {
    position: "fixed",
    left: `${contextMenu.x}px`,
    top: `${contextMenu.y}px`,
    width: "1px",
    height: "1px",
    padding: 0,
    margin: 0,
    border: "none",
    background: "transparent",
    pointerEvents: "none",
    opacity: 0
  }

  function onCloseAutoFocus(event: Event) {
    event.preventDefault()
    const focusedCell = table.getFocusedCell()
    if (focusedCell !== undefined && table.options.onCellFocus !== undefined) {
      table.options.onCellFocus({
        rowId: focusedCell.row.id,
        columnId: focusedCell.column.id
      })
      return
    }
    dataGridRef.current?.focus()
  }

  function onOpenChange(open: boolean) {
    if (!open) table.closeContextMenu()
  }

  function onCopy() {
    pageRuntime().runFork(table.copySelectedCells())
  }

  function onCut() {
    pageRuntime().runFork(table.cutSelectedCells())
  }

  function onClear() {
    const cells = table.getSelectedCells()
    if (A.isReadonlyArrayEmpty(cells)) return

    table.clearCells(cells)

    toast.success(`${cells.length} cell${cells.length !== 1 ? "s" : ""} cleared`)
  }

  function onDelete() {
    const rowIds = A.dedupe(A.map(table.getSelectedCells(), (cell) => cell.rowId))
    if (A.isReadonlyArrayEmpty(rowIds)) return

    table.deleteRows(rowIds)

    toast.success(`${rowIds.length} row${rowIds.length !== 1 ? "s" : ""} deleted`)
  }

  return (
    <DropdownMenu open={contextMenu.open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger style={triggerStyle} />
      <DropdownMenuContent data-grid-popover="" align="start" className="w-48" onCloseAutoFocus={onCloseAutoFocus}>
        <DropdownMenuItem onSelect={onCopy}>
          <CopyIcon />
          Copy
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onCut} disabled={readOnly}>
          <ScissorsIcon />
          Cut
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onClear} disabled={readOnly}>
          <EraserIcon />
          Clear
        </DropdownMenuItem>
        {canDeleteRows && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete rows
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
