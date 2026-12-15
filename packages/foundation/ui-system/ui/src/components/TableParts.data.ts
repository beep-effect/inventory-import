/**
 * Theme bindings for the kit's table parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { contentPart, kitPart } from "@inventory/ui/KitPart.rules"

/**
 * The table parts and their treatments in the current theme.
 *
 * @category constants
 */
export const tableParts = {
  Bar: kitPart("Bar")({ Base: "h-3.5" }),
  BooleanFilterValue: kitPart("BooleanFilterValue")({ Base: "w-full" }),
  DataTable: kitPart("DataTable")({ Base: "flex w-full flex-col gap-2.5 overflow-auto" }),
  DataTableBody: kitPart("DataTableBody")({ Base: "h-24 text-center whitespace-normal" }),
  DataTableCards: kitPart("DataTableCards")({ Base: "relative min-h-0 flex-1 overflow-y-auto border-y" }),
  DataTableColumnHeader: kitPart("DataTableColumnHeader")({ Base: "truncate" }),
  DataTableColumnHeaderMenu: kitPart("DataTableColumnHeaderMenu")({
    Base: "flex h-full min-h-9 w-full min-w-0 items-center justify-between gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-open:bg-accent rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
  }),
  DataTableDateFilterContent: kitPart("DataTableDateFilterContent")({ Base: "flex min-w-0 items-center gap-2" }),
  DataTableFacetedFilterContent: kitPart("DataTableFacetedFilterContent")({ Base: "max-w-full shrink" }),
  DataTableFilterItem: kitPart("DataTableFilterItem")({
    Base: "col-span-full grid grid-cols-subgrid items-center gap-y-2"
  }),
  DataTableFilterMenuContent: kitPart("DataTableFilterMenuContent")({ Base: "text-muted-foreground" }),
  DataTableFrameSkeleton: kitPart("DataTableFrameSkeleton")({ Base: "flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9" }),
  DataTableHeadCell: kitPart("DataTableHeadCell")({ Base: "has-[>[data-slot=menu-trigger]]:p-0" }),
  DataTableHeader: kitPart("DataTableHeader")({ Base: "group/row" }),
  DataTableLayout: kitPart("DataTableLayout")({ Base: "table-fixed" }),
  DataTablePaginationContent: kitPart("DataTablePaginationContent")({
    Base: "flex w-full flex-col-reverse items-center justify-between gap-4 overflow-auto p-1 sm:flex-row sm:gap-8"
  }),
  DataTableRangeFilter: kitPart("DataTableRangeFilter")({ Base: "flex w-full items-center gap-2" }),
  DataTableRow: kitPart("DataTableRow")({ Base: "group/row" }),
  DataTableSkeleton: kitPart("DataTableSkeleton")({ Base: "flex w-full flex-col gap-2.5 overflow-auto" }),
  DataTableSliderFilterContent: kitPart("DataTableSliderFilterContent")({ Base: "max-w-full shrink" }),
  DataTableSortItem: kitPart("DataTableSortItem")({ Base: "flex items-center gap-2" }),
  DataTableSortMenuContent: kitPart("DataTableSortMenuContent")({ Base: "text-muted-foreground" }),
  DataTableToolbar: kitPart("DataTableToolbar")({
    Base: "flex w-full flex-wrap items-start justify-between gap-2 p-1"
  }),
  DataTableToolbarFilter: kitPart("DataTableToolbarFilter")({ Base: "w-40 grow text-ellipsis sm:grow-0 lg:w-56" }),
  DataTableViewOptions: kitPart("DataTableViewOptions")({ Base: "ms-auto" }),
  DateFilterValue: kitPart("DateFilterValue")({ Base: "w-full justify-start text-start" }),
  FilterFieldSelector: kitPart("FilterFieldSelector")({ Base: "w-full max-w-48 min-w-32 max-md:min-w-0" }),
  FilterJoinOperator: contentPart("FilterJoinOperator")("Where")({ Base: "text-sm text-muted-foreground" }),
  FilterOperatorSelector: kitPart("FilterOperatorSelector")({
    Base: "w-32 lowercase max-md:col-span-3 max-md:col-start-2 max-md:row-start-2 max-md:w-full"
  }),
  FilterStandIn: kitPart("FilterStandIn")({ Base: "max-w-full shrink" }),
  FilterValueInput: kitPart("FilterValueInput")({
    Base: "h-8 w-full rounded-lg border border-dashed border-input bg-transparent",
    Dark: "dark:bg-input/30"
  }),
  RecordsTable: kitPart("RecordsTable")({ Base: "flex min-h-0 flex-1 flex-col" }),
  SelectFilterValue: kitPart("SelectFilterValue")({
    Base: "w-full",
    Hover: "hover:bg-muted/50",
    Expanded: "aria-expanded:bg-background",
    DarkExpanded: "dark:aria-expanded:bg-input/30"
  })
} as const
