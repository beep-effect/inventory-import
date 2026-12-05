"use client"

import { cn } from "cn"

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b", className)} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

// Local patch: data-sticky="end" on a TableHead and its TableCells keeps a row-actions column in reach when the
// table scrolls sideways (a collapsed table border does not stick, so the edge is an inset shadow).
function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-9 border-l px-2 text-left align-middle font-normal whitespace-nowrap text-muted-foreground first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "border-l p-2 align-middle whitespace-nowrap first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption data-slot="table-caption" className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
  )
}

export {
  /**
   * Read tabular data in a container that scrolls horizontally when needed.
   *
   * @category constructors
   */
  Table,
  /**
   * Find the headings that identify the table columns.
   *
   * @category constructors
   */
  TableHeader,
  /**
   * Read the table’s data rows together.
   *
   * @category constructors
   */
  TableBody,
  /**
   * Find totals or other summary rows after the table body.
   *
   * @category constructors
   */
  TableFooter,
  /**
   * Identify the meaning of cells beneath a column heading.
   *
   * @category constructors
   */
  TableHead,
  /**
   * Read the related cells for one record across the table.
   *
   * @category constructors
   */
  TableRow,
  /**
   * Read one data value at its row and column intersection.
   *
   * @category constructors
   */
  TableCell,
  /**
   * Identify the table from its caption.
   *
   * @category constructors
   */
  TableCaption
}
