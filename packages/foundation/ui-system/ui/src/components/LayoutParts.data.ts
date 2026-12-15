/**
 * Theme bindings for the kit's layout parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { kitPart } from "@inventory/ui/KitPart.rules"

/**
 * The layout parts and their treatments in the current theme.
 *
 * @category constants
 */
export const layoutParts = {
  TableCellSurface: kitPart("TableCellSurface")({
    Base: "border-l p-2 align-middle whitespace-nowrap first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]"
  }),
  TableHeadSurface: kitPart("TableHeadSurface")({
    Base: "h-9 border-l px-2 text-left align-middle font-normal whitespace-nowrap text-muted-foreground first:border-l-0 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px] data-[sticky=end]:sticky data-[sticky=end]:right-0 data-[sticky=end]:bg-background data-[sticky=end]:shadow-[inset_1px_0_var(--color-border)]"
  }),
  TableRowSurface: kitPart("TableRowSurface")({
    Base: "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50",
    Selected: "data-selected:bg-muted"
  }),
  TableFooterSurface: kitPart("TableFooterSurface")({
    Base: "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0"
  }),
  TableHeaderSurface: kitPart("TableHeaderSurface")({ Base: "[&_tr]:border-b" }),
  AspectRatio: kitPart("AspectRatio")({ Base: "relative w-full" }),
  Card: kitPart("Card")({ Base: "flex flex-col gap-6 rounded-lg border bg-card py-6 text-card-foreground" }),
  CardAction: kitPart("CardAction")({ Base: "col-start-2 row-span-2 row-start-1 self-start justify-self-end" }),
  CardContent: kitPart("CardContent")({ Base: "px-6" }),
  CardDescription: kitPart("CardDescription")({ Base: "text-sm text-muted-foreground" }),
  CardFooter: kitPart("CardFooter")({ Base: "flex items-center px-6 [.border-t]:pt-6" }),
  CardHeader: kitPart("CardHeader")({
    Base: "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6"
  }),
  CardTitle: kitPart("CardTitle")({ Base: "leading-none font-semibold" }),
  ChartContainer: kitPart("ChartContainer")({
    Base: "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden"
  }),
  ChartLegendContent: kitPart("ChartLegendContent")({ Base: "flex items-center justify-center gap-4" }),
  ChartTooltipContent: kitPart("ChartTooltipContent")({ Base: "font-medium" }),
  Kbd: kitPart("Kbd")({
    Base: "pointer-events-none inline-flex h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm bg-muted px-1 font-sans text-xs font-medium text-muted-foreground select-none"
  }),
  KbdGroup: kitPart("KbdGroup")({ Base: "inline-flex items-center gap-1" }),
  Resizable: kitPart("Resizable")({ Base: "flex h-full w-full data-[orientation=vertical]:flex-col" }),
  ResizableHandle: kitPart("ResizableHandle")({
    Base: "relative flex w-px items-center justify-center bg-border after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 [&[aria-orientation=horizontal]>div]:rotate-90"
  }),
  ScrollArea: kitPart("ScrollArea")({ Base: "relative" }),
  ScrollAreaScrollbar: kitPart("ScrollAreaScrollbar")({
    Base: "flex touch-none p-px opacity-0 transition-[opacity,color] select-none",
    Visible: "data-visible:opacity-100",
    MotionReduce: "motion-reduce:transition-none"
  }),
  Separator: kitPart("Separator")({
    Base: "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px"
  }),
  Skeleton: kitPart("Skeleton")({ Base: "animate-pulse rounded-md bg-accent" }),
  SortableItem: kitPart("SortableItem")({
    Base: "",
    FocusVisible:
      "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden",
    Dragging: "data-dragging:opacity-50",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50"
  }),
  SortableItemHandle: kitPart("SortableItemHandle")({
    Base: "cursor-grab select-none",
    Disabled: "disabled:pointer-events-none disabled:opacity-50",
    Dragging: "data-dragging:cursor-grabbing"
  }),
  StickyTable: kitPart("StickyTable")({ Base: "table-fixed border-separate border-spacing-0 text-table" }),
  StickyTableBand: kitPart("StickyTableBand")({ Base: "", Hover: "hover:bg-transparent" }),
  StickyTableColumn: kitPart("StickyTableColumn")({ Base: "sticky top-0 z-20 bg-background" }),
  StickyTableFill: kitPart("StickyTableFill")({ Base: "", Hover: "hover:bg-transparent" }),
  StickyTableFrame: kitPart("StickyTableFrame")({
    Base: "@container relative min-h-0 flex-1 overflow-auto overscroll-contain outline-none [scrollbar-width:thin] focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset [&>[data-slot=table-container]]:overflow-visible"
  }),
  StickyTableRow: kitPart("StickyTableRow")({
    Base: "group/row hover:bg-transparent has-aria-expanded:bg-transparent"
  }),
  StickyTableRowHeader: kitPart("StickyTableRowHeader")({ Base: "font-semibold text-foreground" }),
  Table: kitPart("Table")({ Base: "relative w-full overflow-x-auto" }),
  TableBody: kitPart("TableBody")({ Base: "[&_tr:last-child]:border-0" }),
  TableCaption: kitPart("TableCaption")({ Base: "mt-4 text-sm text-muted-foreground" })
} as const
