import * as A from "effect/Array"

import { cn } from "cn"

import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

/** The indexes 0 to count - 1, none for a count below one, as `Array.from({ length: count })` gave them. */
const indexesBelow = (count: number): ReadonlyArray<number> => (count >= 1 ? A.makeBy(count, (index) => index) : [])

interface DataTableSkeletonProps extends React.ComponentProps<"div"> {
  columnCount: number
  rowCount?: number
  filterCount?: number
  cellWidths?: string[]
  withViewOptions?: boolean
  withPagination?: boolean
  shrinkZero?: boolean
}

/**
 * See placeholders for the table while its data loads.
 *
 * @category constructors
 */
export function DataTableSkeleton({
  columnCount,
  rowCount = 10,
  filterCount = 0,
  cellWidths = ["auto"],
  withViewOptions = true,
  withPagination = true,
  shrinkZero = false,
  className,
  ...props
}: DataTableSkeletonProps) {
  const cozyCellWidths = A.map(indexesBelow(columnCount), (index) => cellWidths[index % cellWidths.length] ?? "auto")

  return (
    <div
      data-slot="data-table-skeleton"
      role="status"
      className={cn(tableParts.DataTableSkeleton.className, className)}
      {...props}
    >
      <span className="sr-only">Loading table…</span>
      <div aria-hidden="true" className="flex w-full items-center justify-between gap-2 overflow-auto p-1">
        <div className="flex flex-1 items-center gap-2">
          {A.map(indexesBelow(filterCount), (_, i) => (
            <Skeleton key={i} className="h-8 w-18 rounded-lg" />
          ))}
        </div>
        {withViewOptions ? <Skeleton className="ms-auto hidden h-8 w-18 rounded-lg lg:flex" /> : null}
      </div>
      <div aria-hidden="true" className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {A.map(indexesBelow(columnCount), (_, j) => (
                <TableHead
                  key={j}
                  style={{
                    width: cozyCellWidths[j],
                    minWidth: shrinkZero ? cozyCellWidths[j] : "auto"
                  }}
                >
                  <Skeleton className="h-6 w-full" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {A.map(indexesBelow(rowCount), (_, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                {A.map(indexesBelow(columnCount), (_, j) => (
                  <TableCell
                    key={j}
                    style={{
                      width: cozyCellWidths[j],
                      minWidth: shrinkZero ? cozyCellWidths[j] : "auto"
                    }}
                  >
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {withPagination ? (
        <div aria-hidden="true" className="flex w-full items-center justify-between gap-4 overflow-auto p-1 sm:gap-8">
          <Skeleton className="h-8 w-40 shrink-0 rounded-lg" />
          <div className="flex items-center gap-4 sm:gap-6 lg:gap-8">
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-18 rounded-lg" />
            </div>
            <div className="flex items-center justify-center text-sm font-medium">
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="hidden size-8 rounded-lg lg:block" />
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="hidden size-8 rounded-lg lg:block" />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
