"use client"

import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"

import type { ReactTable, RowData } from "@tanstack/react-table"
import { cn } from "cn"
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"
import * as React from "react"

import { kitActions } from "@inventory/ui/KitActions.data"
import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Button } from "@inventory/ui/components/button"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DEFAULT_PAGE_SIZE_OPTIONS, getVisibleSelectedRows } from "@inventory/ui/components/data-table/data-table-utils"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@inventory/ui/components/select"

interface DataTablePaginationProps<TData extends RowData> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>
}

/**
 * Move between result pages or change how many rows a page shows.
 *
 * @category constructors
 */
export function DataTablePagination<TData extends RowData>({
  table,
  className,
  ...props
}: DataTablePaginationProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        pageIndex: state.pagination.pageIndex,
        pageSize: state.pagination.pageSize,
        selectedRowCount: table.getSelectedRowIds().length,
        visibleSelectedRowCount: getVisibleSelectedRows(table).length
      })}
    >
      {({ pageIndex, pageSize, selectedRowCount, visibleSelectedRowCount }) => (
        <DataTablePaginationContent
          table={table}
          pageIndex={pageIndex}
          pageSize={pageSize}
          selectedRowCount={selectedRowCount}
          visibleSelectedRowCount={visibleSelectedRowCount}
          pageSizeOptions={table.options.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS}
          className={className}
          {...props}
        />
      )}
    </table.Subscribe>
  )
}

interface DataTablePaginationContentProps<TData extends RowData> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  pageIndex: number
  pageSize: number
  selectedRowCount: number
  visibleSelectedRowCount: number
  pageSizeOptions: readonly number[]
}

function DataTablePaginationContent<TData extends RowData>({
  table,
  pageIndex,
  pageSize,
  selectedRowCount,
  visibleSelectedRowCount,
  pageSizeOptions,
  className,
  ...props
}: DataTablePaginationContentProps<TData>) {
  const pageSizeLabelId = React.useId()
  const sizeOptions = A.contains(pageSizeOptions, pageSize)
    ? pageSizeOptions
    : A.sort([...pageSizeOptions, pageSize], Order.Number)
  const pageCount = table.getPageCount()
  const canPreviousPage = table.getCanPreviousPage()
  const canNextPage = table.getCanNextPage()

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(tableParts.DataTablePaginationContent.className, className)}
      {...props}
    >
      {/* Local change: a table whose rows cannot be selected does not say "0 rows selected". */}
      {table.options.enableRowSelection === false ? (
        <div className="flex-1" />
      ) : (
        <div role="status" className="flex-1 text-sm whitespace-nowrap text-muted-foreground">
          {selectedRowCount.toLocaleString()} {selectedRowCount === 1 ? "row" : "rows"} selected
          {selectedRowCount > visibleSelectedRowCount
            ? ` (${(selectedRowCount - visibleSelectedRowCount).toLocaleString()} not shown)`
            : ""}
          .
        </div>
      )}
      {/* Local change: one row on a phone too (upstream stacks three), with the page size's label kept for a
          screen reader only there, so the list above keeps the height. */}
      <div className="flex flex-1 items-center justify-between gap-4 sm:flex-none sm:justify-start sm:gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p id={pageSizeLabelId} className="text-sm font-medium whitespace-nowrap max-sm:sr-only">
            Rows per page
          </p>
          <Select
            value={`${pageSize}`}
            // The sizes as data, so the trigger shows the size before the list first opens.
            items={A.map(sizeOptions, String)}
            onValueChange={(value) => {
              if (P.isString(value)) table.setPageSize(Number(value))
            }}
          >
            <SelectTrigger aria-labelledby={pageSizeLabelId} className="w-18">
              <SelectValue placeholder={String(pageSize)} />
            </SelectTrigger>
            <SelectContent side="top">
              <SelectGroup>
                {A.map(sizeOptions, (size) => (
                  <SelectItem key={size} value={`${size}`}>
                    {size}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div role="status" className="flex items-center justify-center text-sm font-medium">
          {/* Local change: a list with nothing in it is one empty page, not "Page 1 of 0". */}
          Page {pageIndex + 1} of {Math.max(1, pageCount)}
        </div>
        <div className="flex items-center gap-2">
          <Button
            aria-label={kitActions.GoToFirstPage.label}
            variant="outline"
            size="icon"
            className="hidden lg:flex"
            onClick={() => table.setPageIndex(0)}
            disabled={!canPreviousPage}
          >
            <ChevronsLeft className="rtl:rotate-180" />
          </Button>
          <Button
            aria-label={kitActions.GoToPreviousPage.label}
            variant="outline"
            size="icon"
            onClick={() => table.previousPage()}
            disabled={!canPreviousPage}
          >
            <ChevronLeft className="rtl:rotate-180" />
          </Button>
          <Button
            aria-label={kitActions.GoToNextPage.label}
            variant="outline"
            size="icon"
            onClick={() => table.nextPage()}
            disabled={!canNextPage}
          >
            <ChevronRight className="rtl:rotate-180" />
          </Button>
          <Button
            aria-label={kitActions.GoToLastPage.label}
            variant="outline"
            size="icon"
            className="hidden lg:flex"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!canNextPage}
          >
            <ChevronsRight className="rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </div>
  )
}
