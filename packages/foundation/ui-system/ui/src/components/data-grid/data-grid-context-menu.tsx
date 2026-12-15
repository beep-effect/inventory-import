/**
 * Offers clipboard and row actions for the current grid selection. Deleting a selection removes each row once,
 * even when several selected cells belong to it.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"

import type { ReactTable, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { CopyIcon, EraserIcon, ScissorsIcon, Trash2Icon } from "lucide-react"
import * as React from "react"

// Local change: clipboard actions use the page runtime at the menu event boundary.
import { pageRuntime } from "@beep/browser/PageRuntime"

import { gridParts } from "@inventory/ui/components/GridParts.data"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import type { ContextMenuState } from "@inventory/ui/components/data-grid/data-grid-types"
import { Menu, MenuContent, MenuItem, MenuSeparator } from "@inventory/ui/components/menu"
import { toast } from "@inventory/ui/components/toast"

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

  // Focus goes back to the grid's focused cell, which the grid focuses itself, or else to the grid.
  function finalFocus(): HTMLElement | null {
    const focusedCell = table.getFocusedCell()
    if (focusedCell !== undefined && table.options.onCellFocus !== undefined) {
      table.options.onCellFocus({
        rowId: focusedCell.row.id,
        columnId: focusedCell.column.id
      })
      return null
    }
    return dataGridRef.current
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
    // No trigger: the grid opens the menu itself, after it selects the cell, at the pointer or at the focused cell
    // (Shift+F10 and the menu key), so the content is anchored to that point in the viewport.
    <Menu open={contextMenu.open} onOpenChange={onOpenChange}>
      <MenuContent
        data-grid-popover=""
        anchor={{ x: contextMenu.x, y: contextMenu.y }}
        align="start"
        className={gridParts.ContextMenu.className}
        finalFocus={finalFocus}
      >
        <MenuItem onSelect={onCopy}>
          <CopyIcon />
          Copy
        </MenuItem>
        <MenuItem onSelect={onCut} disabled={readOnly}>
          <ScissorsIcon />
          Cut
        </MenuItem>
        <MenuItem onSelect={onClear} disabled={readOnly}>
          <EraserIcon />
          Clear
        </MenuItem>
        {canDeleteRows && (
          <>
            <MenuSeparator />
            <MenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete rows
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  )
}
