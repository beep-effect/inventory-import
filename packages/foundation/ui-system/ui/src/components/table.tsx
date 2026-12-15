"use client"

import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  )
}

// Local addition: `held` is a heading held at the top of a scrolling region (the caller places it): over the
// background, its hairline drawn inside each heading so it stays as the rows scroll under it.
const tableHeaderVariants = cva("[&_tr]:border-b", {
  variants: {
    variant: kitChoices.tableHeaderVariant.bind({
      default: "",
      held: "bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0"
    })
  },
  defaultVariants: { variant: kitChoices.tableHeaderVariant.initial }
})

function TableHeader({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"thead"> & VariantProps<typeof tableHeaderVariants>) {
  return <thead data-slot="table-header" className={cn(tableHeaderVariants({ variant }), className)} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />
}

// Local addition: `held` is a totals row held at the foot of a scrolling region (the caller places it): no colour of
// its own, its hairline drawn inside each cell so it stays as the rows scroll over it.
const tableFooterVariants = cva("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", {
  variants: {
    variant: kitChoices.tableFooterVariant.bind({
      default: "",
      held: "border-t-0 bg-background font-normal [&_td]:shadow-[inset_0_1px_0_var(--border)] [&>tr]:border-b-0"
    })
  },
  defaultVariants: { variant: kitChoices.tableFooterVariant.initial }
})

function TableFooter({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"tfoot"> & VariantProps<typeof tableFooterVariants>) {
  return <tfoot data-slot="table-footer" className={cn(tableFooterVariants({ variant }), className)} {...props} />
}

// Local addition: `still` is a row that is not a record, so hovering it draws nothing (a second heading row, a totals
// row); `spacer` is one that stands for rows not drawn, with no line either.
const tableRowVariants = cva(
  "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-selected:bg-muted",
  {
    variants: {
      variant: kitChoices.tableRowVariant.bind({
        default: "",
        still: "hover:bg-transparent",
        spacer: "border-0 hover:bg-transparent"
      })
    },
    defaultVariants: { variant: kitChoices.tableRowVariant.initial }
  }
)

function TableRow({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"tr"> & VariantProps<typeof tableRowVariants>) {
  return <tr data-slot="table-row" className={cn(tableRowVariants({ variant }), className)} {...props} />
}

// Local additions, for a cell of @inventory/data-table's grid, on a heading and a cell alike: `place="held"` is a cell
// held at an edge as the table scrolls sideways (the caller makes it sticky), which keeps its row's colour under it,
// the hover tint mixed in, so what scrolls beneath never shows; `focus="grid"` draws the focus ring inside a cell the
// arrow keys move to. A heading's `size="menu"` lets a menu fill it, `size="sub"` is a second heading row's small line.
const tableCellPlaces = {
  default: "",
  held: "bg-background transition-colors group-hover/row:bg-muted-solid group-has-aria-expanded/row:bg-muted-solid group-data-selected/row:bg-muted"
}

const tableCellFocus = {
  default: "",
  grid: "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
}

// Local patch: data-sticky="end" on a TableHead and its TableCells keeps a row-actions column in reach when the
// table scrolls sideways (a collapsed table border does not stick, so the edge is an inset shadow).
const tableHeadVariants = cva(
  "h-9 border-l px-2 text-left align-middle font-normal whitespace-nowrap text-muted-foreground first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]",
  {
    variants: {
      place: kitChoices.tableHeadPlace.bind(tableCellPlaces),
      focus: kitChoices.tableHeadFocus.bind(tableCellFocus),
      size: kitChoices.tableHeadSize.bind({
        default: "",
        menu: "has-[>[data-slot=menu-trigger]]:p-0",
        sub: "h-6 py-0 text-xs tabular-nums"
      })
    },
    defaultVariants: {
      place: kitChoices.tableHeadPlace.initial,
      focus: kitChoices.tableHeadFocus.initial,
      size: kitChoices.tableHeadSize.initial
    }
  }
)

function TableHead({
  className,
  place = "default",
  focus = "default",
  size = "default",
  ...props
}: React.ComponentProps<"th"> & VariantProps<typeof tableHeadVariants>) {
  return <th data-slot="table-head" className={cn(tableHeadVariants({ place, focus, size }), className)} {...props} />
}

// Local additions, besides `place` and `focus` (above): `tone="refused"` tints a cell whose value cannot be taken,
// `tone="group"` a group's row of subtotals; `size="menu"` lets a menu fill the cell, `size="spacer"` is a cell that
// stands for rows not drawn, `size="group"` a group's row, a little lower than a record's.
const tableCellVariants = cva(
  "border-l p-2 align-middle whitespace-nowrap first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]",
  {
    variants: {
      place: kitChoices.tableCellPlace.bind(tableCellPlaces),
      focus: kitChoices.tableCellFocus.bind(tableCellFocus),
      tone: kitChoices.tableCellTone.bind({
        default: "",
        refused: "bg-danger text-danger-foreground",
        group: "bg-muted-solid tabular-nums"
      }),
      size: kitChoices.tableCellSize.bind({
        default: "",
        menu: "has-[>[data-slot=menu-trigger]]:p-0",
        spacer: "border-0 p-0",
        group: "py-1"
      })
    },
    defaultVariants: {
      place: kitChoices.tableCellPlace.initial,
      focus: kitChoices.tableCellFocus.initial,
      tone: kitChoices.tableCellTone.initial,
      size: kitChoices.tableCellSize.initial
    }
  }
)

function TableCell({
  className,
  place = "default",
  focus = "default",
  tone = "default",
  size = "default",
  ...props
}: React.ComponentProps<"td"> & VariantProps<typeof tableCellVariants>) {
  return (
    <td data-slot="table-cell" className={cn(tableCellVariants({ place, focus, tone, size }), className)} {...props} />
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
