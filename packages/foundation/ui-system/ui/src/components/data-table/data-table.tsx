"use client"

import * as A from "effect/Array"
import * as P from "effect/Predicate"

import type { Cell, ColumnPinningPosition, Header, ReactTable, Row, RowData, TableState } from "@tanstack/react-table"
import { FlexRender, Subscribe } from "@tanstack/react-table"
import { cn } from "cn"
import * as React from "react"

import { tableParts } from "@inventory/ui/components/TableParts.data"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"
import {
  getAriaSort,
  getColumnPinningStyle,
  getColumnSizingStyle,
  getVisibleSelectedRows
} from "@inventory/ui/components/data-table/data-table-utils"
import { useDirection } from "@inventory/ui/components/direction"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

interface DataTableProps<TData extends RowData> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  actionBar?: React.ReactNode
  onEscapeKeyDown?: (event: KeyboardEvent) => void
  stickyHeader?: boolean
  // Local change: what the body says when there are no rows (upstream: "No results."), and whether the paging bar
  // shows, so a list that fits one page has no bar that can do nothing.
  empty?: React.ReactNode
  withPagination?: boolean
}

/**
 * Browse rows with their column headings, sorting and selection state.
 *
 * @category constructors
 */
export function DataTable<TData extends RowData>({
  table,
  actionBar,
  onEscapeKeyDown,
  stickyHeader = false,
  empty = "No results.",
  withPagination = true,
  children,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: DataTableProps<TData>) {
  const dir = useDirection()

  function onTableKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const nativeEvent = event.nativeEvent
    if (event.key !== "Escape" || nativeEvent.defaultPrevented) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) {
      return
    }

    const selectedRowIds = A.map(getVisibleSelectedRows(table), (row) => row.id)
    if (A.isReadonlyArrayEmpty(selectedRowIds)) return

    onEscapeKeyDown?.(nativeEvent)
    if (nativeEvent.defaultPrevented) return

    event.preventDefault()
    table.setRowSelection((prev) => {
      const next = { ...prev }
      for (const rowId of selectedRowIds) delete next[rowId]
      return next
    })
  }

  return (
    <div data-slot="data-table" dir={dir} className={cn(tableParts.DataTable.className, className)} {...props}>
      {children}
      <div
        className={cn(
          "isolate rounded-md border",
          stickyHeader
            ? "min-h-0 scroll-pt-10 overflow-auto [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&>[data-slot=table-container]]:overflow-visible"
            : "overflow-hidden"
        )}
        onKeyDown={onTableKeyDown}
      >
        <DataTableLayout table={table} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy}>
          <DataTableHeader table={table} stickyHeader={stickyHeader} />
          <DataTableBody table={table} empty={empty} />
        </DataTableLayout>
      </div>
      <div className="flex flex-col gap-2.5">
        {withPagination ? <DataTablePagination table={table} /> : null}
        {P.isTruthy(actionBar) ? <DataTableActionBar table={table} actionBar={actionBar} /> : null}
      </div>
    </div>
  )
}

interface DataTableLayoutProps<TData extends RowData> extends Pick<
  React.ComponentProps<"table">,
  "aria-label" | "aria-labelledby"
> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  children: React.ReactNode
}

function DataTableLayout<TData extends RowData>({ table, children, ...props }: DataTableLayoutProps<TData>) {
  return (
    <table.Subscribe selector={selectLayoutState}>
      {() => (
        <Table className={tableParts.DataTableLayout.className} style={getColumnSizingStyle(table)} {...props}>
          {children}
        </Table>
      )}
    </table.Subscribe>
  )
}

interface DataTableHeaderProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  stickyHeader: boolean
}

function DataTableHeader<TData extends RowData>({ table, stickyHeader }: DataTableHeaderProps<TData>) {
  return (
    <table.Subscribe selector={selectHeaderState}>
      {() => (
        <TableHeader
          className={cn(
            stickyHeader &&
              "sticky top-0 z-30 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0"
          )}
        >
          {A.map(table.getHeaderGroups(), (headerGroup) => (
            <TableRow key={headerGroup.id} className={tableParts.DataTableHeader.className}>
              {A.map(headerGroup.headers, (header) => (
                <DataTableHeadCell key={header.id} header={header} pinned={header.column.getIsPinned()} />
              ))}
            </TableRow>
          ))}
        </TableHeader>
      )}
    </table.Subscribe>
  )
}

interface DataTableHeadCellProps<TData extends RowData> {
  header: Header<DataTableFeatures, TData>
  pinned: ColumnPinningPosition
}

function DataTableHeadCell<TData extends RowData>({ header, pinned }: DataTableHeadCellProps<TData>) {
  return (
    <Subscribe
      source={header.column.table.atoms.sorting}
      selector={(sorting) => getAriaSort(sorting, header.column.id)}
    >
      {(ariaSort) => (
        <TableHead
          aria-sort={ariaSort}
          colSpan={header.colSpan}
          // Local change: a heading that is a sort menu fills its cell (the menu brings the padding), so its
          // label lines up with the values under it.
          className={cn(getCellClassName(pinned), tableParts.DataTableHeadCell.className)}
          style={getColumnPinningStyle(header.column, { isPinned: pinned })}
        >
          {header.isPlaceholder ? null : <FlexRender header={header} />}
        </TableHead>
      )}
    </Subscribe>
  )
}

function getCellClassName(pinned: ColumnPinningPosition) {
  return pinned !== false
    ? "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-data-selected/row:bg-muted"
    : "overflow-hidden"
}

interface DataTableBodyProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  empty: React.ReactNode
}

function DataTableBody<TData extends RowData>({ table, empty }: DataTableBodyProps<TData>) {
  const rows = table.getRowModel().rows

  if (A.isReadonlyArrayEmpty(rows)) {
    return (
      <Subscribe source={table.atoms.columnVisibility}>
        {() => (
          <TableBody>
            <TableRow>
              <TableCell
                colSpan={Math.max(table.getVisibleLeafColumns().length, 1)}
                className={tableParts.DataTableBody.className}
              >
                {empty}
              </TableCell>
            </TableRow>
          </TableBody>
        )}
      </Subscribe>
    )
  }

  return (
    <TableBody>
      {A.map(rows, (row) => (
        <DataTableRow key={row.id} row={row} />
      ))}
    </TableBody>
  )
}

interface DataTableActionBarProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  actionBar: React.ReactNode
}

function DataTableActionBar<TData extends RowData>({ table, actionBar }: DataTableActionBarProps<TData>) {
  return (
    <table.Subscribe selector={() => A.isReadonlyArrayNonEmpty(getVisibleSelectedRows(table))}>
      {(hasVisibleSelectedRows) => (hasVisibleSelectedRows ? actionBar : null)}
    </table.Subscribe>
  )
}

interface DataTableRowProps<TData extends RowData> {
  row: Row<DataTableFeatures, TData>
}

const DataTableRow = React.memo(DataTableRowImpl) as typeof DataTableRowImpl

function DataTableRowImpl<TData extends RowData>({ row }: DataTableRowProps<TData>) {
  return (
    <Subscribe
      source={row.table.store}
      selector={(state) => ({
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnVisibility: state.columnVisibility,
        isSelected: state.rowSelection[row.id] === true
      })}
    >
      {({ isSelected }) => (
        <TableRow data-selected={isSelected ? "" : undefined} className={tableParts.DataTableRow.className}>
          {A.map(row.getVisibleCells(), (cell) => (
            <DataTableCell key={cell.id} cell={cell} pinned={cell.column.getIsPinned()} />
          ))}
        </TableRow>
      )}
    </Subscribe>
  )
}

interface DataTableCellProps<TData extends RowData> {
  cell: Cell<DataTableFeatures, TData>
  pinned: ColumnPinningPosition
}

const DataTableCell = React.memo(DataTableCellImpl) as typeof DataTableCellImpl

function DataTableCellImpl<TData extends RowData>({ cell, pinned }: DataTableCellProps<TData>) {
  return (
    <TableCell className={getCellClassName(pinned)} style={getColumnPinningStyle(cell.column, { isPinned: pinned })}>
      <FlexRender cell={cell} />
    </TableCell>
  )
}

function selectLayoutState(state: TableState<DataTableFeatures>) {
  return {
    columnOrder: state.columnOrder,
    columnPinning: state.columnPinning,
    columnSizing: state.columnSizing,
    columnVisibility: state.columnVisibility
  }
}

function selectHeaderState(state: TableState<DataTableFeatures>) {
  return {
    columnOrder: state.columnOrder,
    columnPinning: state.columnPinning,
    columnVisibility: state.columnVisibility
  }
}
