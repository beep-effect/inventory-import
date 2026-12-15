/**
 * Theme bindings for the kit's control parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { decorativePart, kitPart } from "@inventory/ui/KitPart.rules"

/**
 * The control parts and their treatments in the current theme.
 *
 * @category constants
 */
export const controlParts = {
  SelectOption: kitPart("SelectOption")({
    Base: "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground"
  }),
  CalendarSelect: kitPart("CalendarSelect")({
    Base: "h-8 rounded-md border border-input bg-transparent px-2 text-sm font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-disabled:opacity-50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground"
  }),
  BadgeSurface: kitPart("BadgeSurface")({
    Base: "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow]",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    AriaInvalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Dark: "dark:aria-invalid:ring-destructive/40",
    Icon: "[&>svg]:pointer-events-none [&>svg]:size-3"
  }),
  ToggleSurface: kitPart("ToggleSurface")({
    Base: "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,box-shadow] outline-none hover:bg-muted hover:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 data-pressed:bg-accent data-pressed:text-accent-foreground dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  }),
  InputGroupInputSurface: kitPart("InputGroupInputSurface")({
    Base: "flex-1 rounded-none border-0 bg-transparent shadow-none",
    FocusVisible: "focus-visible:ring-0",
    Dark: "dark:bg-transparent"
  }),
  InputGroupButtonSurface: kitPart("InputGroupButtonSurface")({ Base: "flex items-center gap-2 text-sm shadow-none" }),
  InputGroupAddonSurface: kitPart("InputGroupAddonSurface")({
    Base: "flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium text-muted-foreground select-none group-data-disabled/input-group:opacity-50 [&>kbd]:rounded-[calc(var(--radius)-5px)] [&>svg:not([class*='size-'])]:size-4"
  }),
  FieldSurface: kitPart("FieldSurface")({
    Base: "group/field flex w-full gap-3",
    Invalid: "data-invalid:text-destructive"
  }),
  ButtonSurface: kitPart("ButtonSurface")({
    Base: "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Disabled: "disabled:pointer-events-none disabled:opacity-50",
    AriaDisabled: "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    AriaInvalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Dark: "dark:aria-invalid:ring-destructive/40",
    Icon: "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  }),
  ButtonGroupSurface: kitPart("ButtonGroupSurface")({
    Base: "flex w-fit items-stretch has-[>[data-slot=button-group]]:gap-2 [&>*]:focus-visible:relative [&>*]:focus-visible:z-10 has-[select[aria-hidden=true]:last-child]:[&>[data-slot=select-trigger]:last-of-type]:rounded-r-md [&>[data-slot=select-trigger]:not([class*='w-'])]:w-fit [&>input]:flex-1"
  }),
  AccordionButton: kitPart("AccordionButton")({
    Base: "flex flex-1 items-start justify-between gap-4 rounded-md py-4 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 [&[data-open]>svg]:rotate-180"
  }),
  AccordionItem: kitPart("AccordionItem")({ Base: "border-b last:border-b-0" }),
  AccordionPanel: kitPart("AccordionPanel")({
    Base: "h-(--accordion-panel-height) overflow-hidden text-sm transition-[height] duration-200 ease-out",
    EndingStyle: "data-ending-style:h-0",
    StartingStyle: "data-starting-style:h-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  AccordionTrigger: kitPart("AccordionTrigger")({ Base: "flex" }),
  ButtonGroupSeparator: kitPart("ButtonGroupSeparator")({
    Base: "relative m-0! self-stretch bg-input data-[orientation=vertical]:h-auto"
  }),
  Calendar: kitPart("Calendar")({
    Base: "group/calendar flex w-fit flex-col gap-4 bg-background p-3 [--cell-size:--spacing(8)] [[data-slot=card-content]_&]:bg-transparent [[data-slot=popover-content]_&]:bg-transparent"
  }),
  CalendarDay: kitPart("CalendarDay")({
    Base: "relative flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 leading-none font-normal select-none",
    FocusVisible: "focus-visible:z-10",
    Disabled: "data-disabled:text-muted-foreground data-disabled:opacity-50",
    OutsideNotDataSelected: "data-outside:not-data-selected:text-muted-foreground",
    PreviewNotDataRangeStartNotDataRangeEnd:
      "data-preview:not-data-range-start:not-data-range-end:rounded-none data-preview:not-data-range-start:not-data-range-end:bg-accent",
    RangeEnd: "data-range-end:rounded-l-none data-range-end:bg-primary data-range-end:text-primary-foreground",
    RangeMiddle: "data-range-middle:rounded-none data-range-middle:bg-accent data-range-middle:text-accent-foreground",
    RangeStart: "data-range-start:rounded-r-none data-range-start:bg-primary data-range-start:text-primary-foreground",
    RangeStartRangeEnd: "data-range-start:data-range-end:rounded-md",
    SelectedNotDataRangeMiddle:
      "data-selected:not-data-range-middle:bg-primary data-selected:not-data-range-middle:text-primary-foreground",
    TodayNotDataSelected: "data-today:not-data-selected:bg-accent data-today:not-data-selected:text-accent-foreground",
    Unavailable: "data-unavailable:text-muted-foreground data-unavailable:line-through",
    DarkHover: "dark:hover:text-accent-foreground"
  }),
  CalendarGrid: kitPart("CalendarGrid")({ Base: "w-full border-collapse" }),
  CalendarHeading: kitPart("CalendarHeading")({ Base: "text-sm font-medium select-none" }),
  CalendarNext: kitPart("CalendarNext")({
    Base: "size-(--cell-size) p-0 select-none data-disabled:opacity-50 rtl:[&>svg]:rotate-180"
  }),
  CalendarPrevious: kitPart("CalendarPrevious")({
    Base: "size-(--cell-size) p-0 select-none data-disabled:opacity-50 rtl:[&>svg]:rotate-180"
  }),
  CalendarWeekday: kitPart("CalendarWeekday")({
    Base: "flex-1 rounded-md text-[0.8rem] font-normal text-muted-foreground select-none"
  }),
  CalendarWeekdays: kitPart("CalendarWeekdays")({ Base: "[&>tr]:flex" }),
  CalendarWeeks: kitPart("CalendarWeeks")({
    Base: "[&>tr]:mt-2 [&>tr]:flex [&>tr]:w-full [&>tr>td]:flex-1 [&>tr>td]:p-0"
  }),
  Checkbox: kitPart("Checkbox")({
    Base: "peer size-4 shrink-0 rounded-[4px] border border-input shadow-xs transition-shadow outline-none",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Invalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Checked: "data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground",
    Disabled: "data-disabled:cursor-not-allowed data-disabled:opacity-50",
    Indeterminate:
      "data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground",
    Dark: "dark:bg-input/30",
    DarkInvalid: "dark:aria-invalid:ring-destructive/40",
    DarkChecked: "dark:data-checked:bg-primary",
    DarkIndeterminate: "dark:data-indeterminate:bg-primary"
  }),
  CheckboxGroup: kitPart("CheckboxGroup")({ Base: "grid gap-3" }),
  CheckboxIndicator: kitPart("CheckboxIndicator")({ Base: "grid place-content-center text-current transition-none" }),
  ComboboxArrow: kitPart("ComboboxArrow")({
    Base: "absolute size-2.5 rotate-45 bg-popover",
    SideBottom: "side-bottom:-top-1.25 side-bottom:left-(--arrow-offset) side-bottom:-translate-x-1/2",
    SideLeft: "side-left:-right-1.25 side-left:top-(--arrow-offset) side-left:-translate-y-1/2",
    SideRight: "side-right:-left-1.25 side-right:top-(--arrow-offset) side-right:-translate-y-1/2",
    SideTop: "side-top:-bottom-1.25 side-top:left-(--arrow-offset) side-top:-translate-x-1/2"
  }),
  ComboboxChip: kitPart("ComboboxChip")({
    Base: "flex h-[calc(--spacing(5.5))] w-fit items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground has-data-[slot=combobox-chip-remove]:pr-0",
    Disabled: "data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50"
  }),
  ComboboxChipRemove: kitPart("ComboboxChipRemove")({ Base: "-ml-1 opacity-50", Hover: "hover:opacity-100" }),
  ComboboxChips: kitPart("ComboboxChips")({
    Base: "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent bg-clip-padding px-2.5 py-1.5 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-[3px] has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1.5",
    Disabled: "data-disabled:opacity-50",
    Dark: "dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40"
  }),
  ComboboxChipsOverflow: kitPart("ComboboxChipsOverflow")({
    Base: "text-xs font-medium whitespace-nowrap text-muted-foreground"
  }),
  ComboboxClearIcon: decorativePart("ComboboxClearIcon")({ Base: "pointer-events-none" }),
  ComboboxContent: kitPart("ComboboxContent")({
    Base: "group/combobox-content relative max-h-96 w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] origin-(--transform-origin) overflow-hidden rounded-md border-0 bg-popover p-0 text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[opacity,scale] duration-100 [--list-height:var(--available-height)] *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:border-input/30 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:shadow-none",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  ComboboxEmpty: kitPart("ComboboxEmpty")({
    Base: "hidden w-full justify-center py-2 text-center text-sm text-muted-foreground",
    Empty: "data-empty:flex"
  }),
  ComboboxGroupLabel: kitPart("ComboboxGroupLabel")({
    Base: "px-2 py-1.5 text-xs text-muted-foreground pointer-coarse:px-3 pointer-coarse:py-2 pointer-coarse:text-sm"
  }),
  ComboboxInput: kitPart("ComboboxInput")({ Base: "w-auto in-data-[slot=combobox-chips]:contents" }),
  ComboboxItem: kitPart("ComboboxItem")({
    Base: "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50",
    Highlighted: "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
    Icon: "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  }),
  ComboboxItemIcon: kitPart("ComboboxItemIcon")({ Base: "flex shrink-0 items-center justify-center" }),
  ComboboxItemIndicator: kitPart("ComboboxItemIndicator")({ Base: "flex items-center justify-center" }),
  ComboboxItemText: kitPart("ComboboxItemText")({
    Base: "truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-current"
  }),
  ComboboxLabel: kitPart("ComboboxLabel")({
    Base: "flex items-center gap-2 text-sm leading-none font-medium select-none",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50"
  }),
  ComboboxList: kitPart("ComboboxList")({
    Base: "max-h-[min(calc(--spacing(96)---spacing(9)),calc(var(--list-height)---spacing(9)))] scroll-py-1 overflow-y-auto p-1",
    Empty: "data-empty:p-0"
  }),
  ComboboxSeparator: kitPart("ComboboxSeparator")({ Base: "-mx-1 my-1 h-px bg-border" }),
  ComboboxStatus: kitPart("ComboboxStatus")({
    Base: "w-full py-2 text-center text-sm text-muted-foreground empty:hidden"
  }),
  ComboboxTrigger: kitPart("ComboboxTrigger")({ Base: "[&_svg:not([class*='size-'])]:size-4" }),
  ComboboxValueIcon: kitPart("ComboboxValueIcon")({ Base: "flex shrink-0 items-center" }),
  FacetedBadgeList: kitPart("FacetedBadgeList")({ Base: "flex w-max max-w-full flex-wrap items-center gap-1" }),
  FacetedClear: kitPart("FacetedClear")({
    Base: "relative mt-1 flex w-full cursor-default items-center justify-center rounded-md px-1.5 py-1 text-center text-sm outline-hidden select-none before:absolute before:inset-x-0 before:-top-0.5 before:h-px before:bg-border",
    Hover: "hover:bg-muted",
    FocusVisible: "focus-visible:bg-muted",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50"
  }),
  FacetedContent: kitPart("FacetedContent")({
    Base: "flex max-h-(--available-height) w-50 origin-(--transform-origin) flex-col overflow-hidden rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md outline-hidden transition-[opacity,scale] duration-150 [--list-height:var(--available-height)]",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  FacetedEmpty: kitPart("FacetedEmpty")({ Base: "py-6 text-center text-sm" }),
  FacetedGroup: kitPart("FacetedGroup")({ Base: "overflow-hidden p-1 text-foreground" }),
  FacetedInput: kitPart("FacetedInput")({ Base: "flex h-9 shrink-0 items-center gap-2 border-b" }),
  FacetedItem: kitPart("FacetedItem")({
    Base: "group/faceted-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-highlighted:*:[svg]:text-foreground"
  }),
  FacetedItemIndicator: kitPart("FacetedItemIndicator")({
    Base: "ml-auto font-mono text-xs group-data-selected/faceted-item:hidden"
  }),
  FacetedList: kitPart("FacetedList")({
    Base: "max-h-[min(300px,var(--list-height))] scroll-py-1 overflow-x-hidden overflow-y-auto"
  }),
  FacetedLoading: kitPart("FacetedLoading")({ Base: "py-6 text-center text-sm text-muted-foreground" }),
  FacetedSeparator: kitPart("FacetedSeparator")({ Base: "mx-0 my-0.5 h-px w-full bg-border" }),
  FacetedTrigger: kitPart("FacetedTrigger")({
    Base: "justify-between text-left has-[>[data-slot=select-value]]:transition-[color,background-color,border-color,box-shadow] has-[>[data-slot=select-value]>[data-slot=faceted-badge-list]]:pl-1"
  }),
  FacetedValue: kitPart("FacetedValue")({
    Base: "flex w-full min-w-0 items-center gap-1",
    Placeholder: "data-placeholder:text-muted-foreground"
  }),
  FieldContent: kitPart("FieldContent")({ Base: "group/field-content flex flex-1 flex-col gap-1.5 leading-snug" }),
  FieldDescription: kitPart("FieldDescription")({
    Base: "text-sm leading-normal font-normal text-muted-foreground group-has-[[data-orientation=horizontal]]/field:text-balance"
  }),
  FieldError: kitPart("FieldError")({ Base: "ml-4 flex list-disc flex-col gap-1" }),
  FieldGroup: kitPart("FieldGroup")({
    Base: "group/field-group @container/field-group flex w-full flex-col gap-7 data-[slot=checkbox-group]:gap-3 [&>[data-slot=field-group]]:gap-4"
  }),
  FieldLabel: kitPart("FieldLabel")({
    Base: "group/field-label peer/field-label flex w-fit items-center gap-2 text-sm leading-snug font-medium select-none group-data-disabled/field:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
  }),
  FieldLegend: kitPart("FieldLegend")({ Base: "mb-3 font-medium" }),
  FieldSeparator: kitPart("FieldSeparator")({
    Base: "relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2"
  }),
  FieldSet: kitPart("FieldSet")({ Base: "flex flex-col gap-6" }),
  FieldTitle: kitPart("FieldTitle")({
    Base: "flex w-fit items-center gap-2 text-sm leading-snug font-medium group-data-disabled/field:opacity-50"
  }),
  FileUpload: kitPart("FileUpload")({ Base: "relative flex flex-col gap-2" }),
  FileUploadDropzone: kitPart("FileUploadDropzone")({
    Base: "relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 transition-colors outline-none select-none",
    Hover: "hover:bg-accent/30",
    Dragging: "data-dragging:border-primary/30 data-dragging:bg-accent/30",
    DragReject: "data-drag-reject:border-destructive",
    Invalid: "data-invalid:border-destructive data-invalid:ring-destructive/20",
    Disabled: "data-disabled:pointer-events-none"
  }),
  FileUploadItem: kitPart("FileUploadItem")({ Base: "relative flex items-center gap-2.5 rounded-md border p-3" }),
  FileUploadItemMetadata: kitPart("FileUploadItemMetadata")({ Base: "flex min-w-0 flex-1 flex-col" }),
  FileUploadItemPreview: kitPart("FileUploadItemPreview")({ Base: "size-full object-cover" }),
  FileUploadItemProgress: kitPart("FileUploadItemProgress")({
    Base: "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
  }),
  FileUploadList: kitPart("FileUploadList")({
    Base: "flex flex-col gap-2 transition-opacity empty:hidden",
    EndingStyle: "data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:opacity-0"
  }),
  Input: kitPart("Input")({
    Base: "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
    Dark: "dark:bg-input/30",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Invalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    DarkInvalid: "dark:aria-invalid:ring-destructive/40"
  }),
  InputGroup: kitPart("InputGroup")({
    Base: "group/input-group relative flex w-full items-center rounded-md border border-input shadow-xs transition-[color,box-shadow] outline-none",
    Dark: "dark:bg-input/30"
  }),
  InputGroupText: kitPart("InputGroupText")({
    Base: "flex items-center gap-2 text-sm text-muted-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
  }),
  InputGroupTextarea: kitPart("InputGroupTextarea")({
    Base: "flex-1 resize-none rounded-none border-0 bg-transparent py-3 shadow-none",
    FocusVisible: "focus-visible:ring-0",
    Dark: "dark:bg-transparent"
  }),
  Label: kitPart("Label")({
    Base: "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
  }),
  OTPInput: kitPart("OTPInput")({
    Base: "flex items-center gap-2 data-disabled:cursor-not-allowed data-disabled:opacity-50 [&:has([aria-invalid=true])_[data-slot=otp-input-slot]]:border-destructive [&:has([aria-invalid=true])_[data-slot=otp-input-slot][data-active]]:ring-destructive/20 dark:[&:has([aria-invalid=true])_[data-slot=otp-input-slot][data-active]]:ring-destructive/40"
  }),
  OTPInputGroup: kitPart("OTPInputGroup")({ Base: "flex items-center" }),
  OTPInputSlot: kitPart("OTPInputSlot")({
    Base: "relative flex h-9 w-9 items-center justify-center border-y border-r border-input text-sm shadow-xs transition-all outline-none first:rounded-l-md first:border-l data-active:z-10 data-active:border-ring data-active:ring-[3px] data-active:ring-ring/50 data-fake-caret:after:h-4 data-fake-caret:after:w-px data-fake-caret:after:animate-caret-blink data-fake-caret:after:bg-foreground data-fake-caret:after:duration-1000 last:rounded-r-md",
    Dark: "dark:bg-input/30"
  }),
  Radio: kitPart("Radio")({
    Base: "aspect-square size-4 shrink-0 rounded-full border border-input text-primary shadow-xs transition-[color,box-shadow] outline-none",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Invalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Disabled: "data-disabled:cursor-not-allowed data-disabled:opacity-50",
    Dark: "dark:bg-input/30",
    DarkInvalid: "dark:aria-invalid:ring-destructive/40"
  }),
  RadioGroup: kitPart("RadioGroup")({ Base: "grid gap-3" }),
  RadioIndicator: kitPart("RadioIndicator")({ Base: "relative flex items-center justify-center" }),
  SelectClear: kitPart("SelectClear")({
    Base: "inline-flex size-4 shrink-0 items-center justify-center rounded-xs text-muted-foreground opacity-70 transition-opacity outline-none",
    Hover: "hover:opacity-100",
    FocusVisible: "focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50",
    Icon: "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5"
  }),
  SelectContent: kitPart("SelectContent")({
    Base: "relative max-h-(--available-height) min-w-[8rem] origin-(--transform-origin) scroll-my-1 overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md transition-[opacity,scale] duration-150",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  SelectEmpty: kitPart("SelectEmpty")({ Base: "py-6 text-center text-sm text-muted-foreground" }),
  SelectGroupLabel: kitPart("SelectGroupLabel")({ Base: "px-2 py-1.5 text-xs text-muted-foreground" }),
  SelectInput: kitPart("SelectInput")({
    Base: "flex h-8 w-full min-w-0 rounded-sm bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground",
    Disabled: "disabled:cursor-not-allowed disabled:opacity-50"
  }),
  SelectItem: kitPart("SelectItem")({ Base: "*:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2" }),
  SelectItemIndicator: kitPart("SelectItemIndicator")({
    Base: "absolute right-2 flex size-3.5 items-center justify-center"
  }),
  SelectItemText: kitPart("SelectItemText")({ Base: "[&_mark]:bg-transparent [&_mark]:font-semibold" }),
  SelectLabel: kitPart("SelectLabel")({
    Base: "flex items-center gap-2 text-sm leading-none font-medium select-none",
    Disabled: "data-disabled:opacity-50"
  }),
  SelectList: kitPart("SelectList")({ Base: "scroll-my-1" }),
  SelectScrollDownArrow: kitPart("SelectScrollDownArrow")({
    Base: "flex cursor-default items-center justify-center py-1"
  }),
  SelectScrollUpArrow: kitPart("SelectScrollUpArrow")({ Base: "flex cursor-default items-center justify-center py-1" }),
  SelectSeparator: kitPart("SelectSeparator")({ Base: "pointer-events-none -mx-1 my-1 h-px bg-border" }),
  SelectStatus: kitPart("SelectStatus")({ Base: "px-2 py-1.5 text-xs text-muted-foreground empty:hidden" }),
  SelectTrigger: kitPart("SelectTrigger")({
    Base: "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-placeholder:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground"
  }),
  Slider: kitPart("Slider")({
    Base: "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col"
  }),
  SliderControl: kitPart("SliderControl")({
    Base: "relative flex w-full touch-none items-center select-none data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col"
  }),
  SliderIndicator: kitPart("SliderIndicator")({
    Base: "rounded-full bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
  }),
  SliderThumb: kitPart("SliderThumb")({
    Base: "block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 has-[:focus-visible]:ring-4",
    Disabled: "data-disabled:pointer-events-none data-disabled:opacity-50"
  }),
  SliderTrack: kitPart("SliderTrack")({
    Base: "relative grow rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
  }),
  SliderValue: kitPart("SliderValue")({ Base: "text-sm text-muted-foreground tabular-nums" }),
  Switch: kitPart("Switch")({
    Base: "peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent shadow-xs transition-all outline-none",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Checked: "data-checked:bg-primary",
    Disabled: "data-disabled:cursor-not-allowed data-disabled:opacity-50",
    DefaultSize: "data-[size=default]:h-[1.15rem] data-[size=default]:w-8",
    SmSize: "data-[size=sm]:h-3.5 data-[size=sm]:w-6",
    Unchecked: "data-unchecked:bg-input",
    DarkUnchecked: "dark:data-unchecked:bg-input/80"
  }),
  SwitchThumb: kitPart("SwitchThumb")({
    Base: "pointer-events-none block rounded-full bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3",
    Checked: "data-checked:translate-x-[calc(100%-2px)]",
    Unchecked: "data-unchecked:translate-x-0",
    DarkChecked: "dark:data-checked:bg-primary-foreground",
    DarkUnchecked: "dark:data-unchecked:bg-foreground"
  }),
  Textarea: kitPart("Textarea")({
    Base: "flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none",
    Placeholder: "placeholder:text-muted-foreground",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
    Disabled: "disabled:cursor-not-allowed disabled:opacity-50",
    AriaInvalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Md: "md:text-sm",
    Dark: "dark:bg-input/30",
    DarkInvalid: "dark:aria-invalid:ring-destructive/40"
  }),
  Toggle: kitPart("Toggle")({
    Base: "w-auto min-w-0 shrink-0 px-3",
    Focus: "focus:z-10",
    FocusVisible: "focus-visible:z-10"
  }),
  ToggleGroup: kitPart("ToggleGroup")({
    Base: "group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-md data-[spacing=default]:data-[variant=outline]:shadow-xs"
  })
} as const
