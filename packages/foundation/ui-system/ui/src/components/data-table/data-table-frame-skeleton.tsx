"use client"

import * as A from "effect/Array"

import { cn } from "cn"

import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

/*
 * Local addition, beside upstream's `data-table-skeleton.tsx` (which also draws a toolbar and a paging bar): a data
 * table's frame while its rows are on their way, in the same boxes `DataTable` draws with `stickyHeader` (the
 * rounded border, the header row with the column names when the page knows them, rows of the table's height) and
 * with no code from the table itself, so a page whose code is still loading can show it. Nothing moves when the
 * rows arrive.
 */

/**
 * A column of the frame: its heading when the page knows it, its width as the table has it, and its side.
 *
 * @category models
 */
export type FrameColumn = { readonly label?: string; readonly width?: number; readonly align?: "right" }

/**
 * Vary a loading cell's width by row and column and align numeric cells to the right.
 *
 * @category constructors
 */
export function SkeletonBar(props: { readonly seed: number; readonly right?: boolean | undefined }) {
  const n = props.seed % 3
  const width = n === 0 ? "w-2/3" : n === 1 ? "w-1/2" : "w-4/5"
  return <Skeleton className={cn(tableParts.Bar.className, width, props.right === true && "ml-auto")} />
}

/**
 * See the table frame and column layout while records are loading.
 *
 * @category constructors
 */
export function DataTableFrameSkeleton(props: {
  caption: string
  columns: ReadonlyArray<FrameColumn>
  rows?: number
  className?: string
}) {
  const rows = props.rows ?? 24
  const minWidth = A.reduce(props.columns, 0, (total, column) => total + (column.width ?? 320))
  return (
    <div
      role="status"
      aria-label={`${props.caption}, loading`}
      aria-busy="true"
      className={cn(tableParts.DataTableFrameSkeleton.className, props.className)}
    >
      <div className="min-h-0 flex-1 overflow-hidden rounded-md border">
        <Table className="table-fixed" style={{ minWidth }}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {A.map(props.columns, (column, index) => (
                <TableHead
                  key={index}
                  style={column.width === undefined ? {} : { width: column.width }}
                  className={column.align === "right" ? "text-right" : undefined}
                >
                  {column.label ?? <SkeletonBar seed={index} right={column.align === "right"} />}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody aria-hidden>
            {rows >= 1
              ? A.makeBy(rows, (row) => (
                  <TableRow key={row} className="hover:bg-transparent">
                    {A.map(props.columns, (column, index) => (
                      <TableCell key={index} className="h-9">
                        <SkeletonBar seed={row + index} right={column.align === "right"} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : []}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
