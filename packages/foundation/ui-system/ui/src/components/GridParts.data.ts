/**
 * Theme bindings for the kit's grid parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { decorativePart, kitPart, namedPart } from "@inventory/ui/KitPart.rules"

/**
 * The grid parts and their treatments in the current theme.
 *
 * @category constants
 */
export const gridParts = {
  BooleanCell: kitPart("BooleanCell")({ Base: "flex size-full justify-center" }),
  ContextMenu: kitPart("ContextMenu")({ Base: "w-48" }),
  DataGrid: kitPart("DataGrid")({ Base: "relative flex w-full flex-col" }),
  DataGridCell: kitPart("DataGridCell")({
    Base: "h-full px-2 pt-1.75 pb-2 text-start text-sm outline-none has-data-[slot=checkbox]:pt-2.5 has-data-[slot=switch]:pt-2.5 **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:w-fit **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:max-w-full **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:wrap-anywhere"
  }),
  DataGridCellPreview: kitPart("DataGridCellPreview")({
    Base: "h-full cursor-default px-2 pt-1.75 pb-2 text-start text-sm"
  }),
  DataGridColumnHeaderContent: kitPart("DataGridColumnHeaderContent")({
    Base: "flex size-full items-center justify-between gap-2 p-2 text-sm font-normal text-muted-foreground outline-none hover:bg-accent/40 hover:[&>svg:last-child]:opacity-100 data-open:[&>svg:last-child]:opacity-100 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset data-open:bg-accent/40 [&_svg]:size-4"
  }),
  DataGridColumnMenuItems: kitPart("DataGridColumnMenuItems")({
    Base: "relative ltr:pr-8 ltr:pl-2 rtl:pr-2 rtl:pl-8 [&_svg]:text-muted-foreground [&>[data-slot=menu-item-indicator]]:ltr:right-2 [&>[data-slot=menu-item-indicator]]:ltr:left-auto [&>[data-slot=menu-item-indicator]]:rtl:right-auto [&>[data-slot=menu-item-indicator]]:rtl:left-2"
  }),
  DataGridColumnResizer: kitPart("DataGridColumnResizer")({
    Base: "absolute top-0 h-full w-0.5 cursor-ew-resize touch-none bg-border transition-opacity select-none after:absolute after:inset-y-0 after:content-['']",
    Hover: "hover:bg-primary",
    Focus: "focus:bg-primary focus:outline-none"
  }),
  DataGridHeader: kitPart("DataGridHeader")({ Base: "sticky top-0 z-30 grid border-b bg-background" }),
  DataGridRowContent: kitPart("DataGridRowContent")({ Base: "absolute flex w-full border-b" }),
  DataGridSearchContent: kitPart("DataGridSearchContent")({
    Base: "absolute inset-e-4 top-4 z-50 flex flex-col gap-2 rounded-lg border bg-background p-2 shadow-lg transition-[opacity,translate] duration-150 starting:-translate-y-2 starting:opacity-0"
  }),
  DataGridSelectCell: kitPart("DataGridSelectCell")({
    Base: "flex items-center ps-1 text-xs text-muted-foreground tabular-nums"
  }),
  DataGridSelectDecoration: decorativePart("DataGridSelectDecoration")({
    Base: "pointer-events-none absolute inset-s-3 top-1.5 flex size-4 translate-y-[3.5px] items-center justify-center text-xs text-muted-foreground tabular-nums group-hover:opacity-0 group-has-focus-visible:opacity-0"
  }),
  DataGridSelectHeader: kitPart("DataGridSelectHeader")({
    Base: "flex translate-y-0.5 items-center ps-1 text-sm text-muted-foreground"
  }),
  DataGridSelectHitbox: kitPart("DataGridSelectHitbox")({
    Base: "group relative -mt-1.75 -mb-2 h-[calc(100%+0.9375rem)] pt-1.75 pb-2"
  }),
  DataGridUtilityCell: kitPart("DataGridUtilityCell")({ Base: "h-full px-3 pt-1.75 pb-2 outline-none" }),
  DataGridViewport: namedPart("DataGridViewport")("Data grid")({
    Base: "relative isolate grid overflow-auto overscroll-x-contain rounded-md border tabular-nums select-none",
    Focus: "focus:outline-none"
  }),
  DateCell: kitPart("DateCell")({ Base: "w-auto" }),
  EditableText: kitPart("EditableText")({ Base: "size-full overflow-hidden outline-none" }),
  FileCell: kitPart("FileCell")({ Base: "w-100" }),
  LongTextCell: kitPart("LongTextCell")({ Base: "w-100" }),
  MultiSelectCell: kitPart("MultiSelectCell")({ Base: "w-75 min-w-(--anchor-width)" }),
  NumberCell: kitPart("NumberCell")({ Base: "text-end" }),
  OverflowBadge: kitPart("OverflowBadge")({ Base: "text-muted-foreground" }),
  PasteDialog: kitPart("PasteDialog")({ Base: "flex flex-col gap-3 py-1" }),
  RadioItem: kitPart("RadioItem")({
    Base: "relative size-4 shrink-0 appearance-none rounded-full border border-input bg-background shadow-xs transition-[color,box-shadow] outline-none"
  }),
  SelectCell: kitPart("SelectCell")({ Base: "w-(--anchor-width) min-w-36" }),
  UrlCell: kitPart("UrlCell")({ Base: "size-full overflow-hidden" })
} as const
