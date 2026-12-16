/**
 * Theme bindings for the kit's popup parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { kitPart, namedPart } from "@inventory/ui/KitPart.rules"

/**
 * The popup parts and their treatments in the current theme.
 *
 * @category constants
 */
export const popupParts = {
  PopoverContentSurface: kitPart("PopoverContentSurface")({
    Base: "w-72 origin-(--transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden transition-[opacity,scale] duration-150",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  CommandGroupSurface: kitPart("CommandGroupSurface")({ Base: "overflow-hidden p-1 text-foreground" }),
  CommandSurface: kitPart("CommandSurface")({
    Base: "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground"
  }),
  AlertDialogBackdrop: kitPart("AlertDialogBackdrop")({
    Base: "fixed inset-0 bg-black/50 transition-opacity duration-200",
    EndingStyle: "data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  AlertDialogContent: kitPart("AlertDialogContent")({
    Base: "group/alert-dialog-content inset-0 m-auto grid h-fit max-h-[calc(100%-2rem)] w-full max-w-[calc(100%-2rem)] overflow-y-auto gap-4 rounded-lg border bg-background p-6 text-foreground shadow-lg outline-none transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 data-[size=sm]:max-w-xs motion-reduce:transition-none data-[size=default]:sm:max-w-lg"
  }),
  AlertDialogDescription: kitPart("AlertDialogDescription")({ Base: "text-sm text-muted-foreground" }),
  AlertDialogFooter: kitPart("AlertDialogFooter")({
    Base: "flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end"
  }),
  AlertDialogHeader: kitPart("AlertDialogHeader")({
    Base: "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-6 sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left sm:group-data-[size=default]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]"
  }),
  AlertDialogMedia: kitPart("AlertDialogMedia")({
    Base: "mb-2 inline-flex size-16 items-center justify-center rounded-md bg-muted sm:group-data-[size=default]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-8"
  }),
  AlertDialogTitle: kitPart("AlertDialogTitle")({
    Base: "text-lg font-semibold sm:group-data-[size=default]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2"
  }),
  CommandDialog: kitPart("CommandDialog")({ Base: "overflow-hidden p-0" }),
  CommandEmpty: kitPart("CommandEmpty")({ Base: "py-6 text-center text-sm" }),
  CommandGroupLabel: kitPart("CommandGroupLabel")({ Base: "px-2 py-1.5 text-xs font-medium text-muted-foreground" }),
  CommandInput: kitPart("CommandInput")({ Base: "flex h-9 items-center gap-2 border-b px-3" }),
  CommandItem: kitPart("CommandItem")({
    Base: "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground data-pending:opacity-70 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground"
  }),
  CommandItemIcon: kitPart("CommandItemIcon")({ Base: "flex shrink-0 items-center justify-center" }),
  CommandItemText: kitPart("CommandItemText")({
    Base: "truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-current"
  }),
  CommandList: kitPart("CommandList")({ Base: "max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto" }),
  CommandSeparator: kitPart("CommandSeparator")({ Base: "-mx-1 h-px bg-border" }),
  CommandShortcut: kitPart("CommandShortcut")({ Base: "ml-auto text-xs tracking-widest text-muted-foreground" }),
  CommandStatus: kitPart("CommandStatus")({ Base: "py-6 text-center text-sm text-muted-foreground" }),
  DialogBackdrop: kitPart("DialogBackdrop")({
    Base: "fixed inset-0 bg-black/50 transition-opacity duration-200",
    EndingStyle: "data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  DialogContent: kitPart("DialogContent")({
    Base: "inset-0 m-auto grid h-fit max-h-[calc(100%-2rem)] w-full max-w-[calc(100%-2rem)] overflow-y-auto gap-4 rounded-lg border bg-popover p-6 text-popover-foreground shadow-lg outline-none transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none sm:max-w-lg"
  }),
  DialogDescription: kitPart("DialogDescription")({ Base: "text-sm text-muted-foreground" }),
  DialogFooter: kitPart("DialogFooter")({ Base: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" }),
  DialogHeader: kitPart("DialogHeader")({ Base: "flex flex-col gap-2 text-center sm:text-left" }),
  DialogTitle: kitPart("DialogTitle")({ Base: "text-lg leading-none font-semibold" }),
  DrawerBackdrop: kitPart("DrawerBackdrop")({ Base: "fixed inset-0 bg-black/50" }),
  DrawerContent: kitPart("DrawerContent")({
    Base: "group/drawer-content relative flex flex-col gap-4 bg-background text-foreground shadow-lg outline-none"
  }),
  DrawerDescription: kitPart("DrawerDescription")({ Base: "text-sm text-muted-foreground" }),
  DrawerFooter: kitPart("DrawerFooter")({ Base: "mt-auto flex flex-col gap-2 p-4" }),
  DrawerHandle: kitPart("DrawerHandle")({
    Base: "mx-auto mt-4 h-2 w-[100px] shrink-0 rounded-full bg-muted outline-none",
    FocusVisible: "focus-visible:ring-[3px] focus-visible:ring-ring/50"
  }),
  DrawerHeader: kitPart("DrawerHeader")({
    Base: "flex flex-col gap-1.5 p-4 group-[[data-side=bottom]]/drawer-content:gap-0.5 group-[[data-side=bottom]]/drawer-content:text-center group-[[data-side=top]]/drawer-content:gap-0.5 group-[[data-side=top]]/drawer-content:text-center md:text-left"
  }),
  DrawerTitle: kitPart("DrawerTitle")({ Base: "font-semibold text-foreground" }),
  HoverCardArrow: kitPart("HoverCardArrow")({
    Base: "size-2.5 rotate-45 border-border bg-popover",
    SideBottom: "side-bottom:border-t side-bottom:border-l",
    SideLeft: "side-left:border-t side-left:border-r",
    SideRight: "side-right:border-b side-right:border-l",
    SideTop: "side-top:border-r side-top:border-b"
  }),
  HoverCardContent: kitPart("HoverCardContent")({
    Base: "w-64 origin-(--transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden transition-[opacity,scale] duration-150",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  Menubar: kitPart("Menubar")({
    Base: "flex h-9 items-center gap-1 rounded-md border bg-background p-1 shadow-xs *:data-[slot=menu-trigger]:flex *:data-[slot=menu-trigger]:items-center *:data-[slot=menu-trigger]:rounded-sm *:data-[slot=menu-trigger]:px-2 *:data-[slot=menu-trigger]:py-1 *:data-[slot=menu-trigger]:text-sm *:data-[slot=menu-trigger]:font-medium *:data-[slot=menu-trigger]:outline-hidden *:data-[slot=menu-trigger]:select-none *:data-[slot=menu-trigger]:focus:bg-accent *:data-[slot=menu-trigger]:focus:text-accent-foreground *:data-[slot=menu-trigger]:data-open:bg-accent *:data-[slot=menu-trigger]:data-open:text-accent-foreground data-[orientation=vertical]:h-auto data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch"
  }),
  MenuCheckboxItem: kitPart("MenuCheckboxItem")({ Base: "pr-8" }),
  MenuContent: kitPart("MenuContent")({ Base: "max-h-(--available-height) shadow-md" }),
  MenuGroupLabel: kitPart("MenuGroupLabel")({ Base: "px-2 py-1.5 text-sm font-medium", Inset: "data-inset:pl-8" }),
  MenuItem: kitPart("MenuItem")({
    Base: "data-inset:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:data-highlighted:bg-destructive/10 data-[variant=destructive]:data-highlighted:text-destructive dark:data-[variant=destructive]:data-highlighted:bg-destructive/20 [&_svg:not([class*='text-'])]:text-muted-foreground data-[variant=destructive]:*:[svg]:text-destructive!"
  }),
  MenuItemIcon: kitPart("MenuItemIcon")({ Base: "flex shrink-0 items-center justify-center" }),
  MenuItemIndicator: kitPart("MenuItemIndicator")({ Base: "flex items-center justify-center" }),
  MenuRadioItem: kitPart("MenuRadioItem")({ Base: "pr-8" }),
  MenuSeparator: kitPart("MenuSeparator")({ Base: "-mx-1 my-1 h-px bg-border" }),
  MenuShortcut: kitPart("MenuShortcut")({ Base: "ml-auto text-xs tracking-widest text-muted-foreground" }),
  MenuSubContent: kitPart("MenuSubContent")({ Base: "shadow-lg" }),
  MenuSubTrigger: kitPart("MenuSubTrigger")({
    Base: "data-inset:pl-8",
    Open: "data-open:bg-accent data-open:text-accent-foreground",
    Icon: "[&_svg:not([class*='text-'])]:text-muted-foreground"
  }),
  PopoverArrow: kitPart("PopoverArrow")({
    Base: "size-2.5 rotate-45 border-border bg-popover",
    SideBottom: "side-bottom:border-t side-bottom:border-l",
    SideLeft: "side-left:border-t side-left:border-r",
    SideRight: "side-right:border-b side-right:border-l",
    SideTop: "side-top:border-r side-top:border-b"
  }),
  PopoverDescription: kitPart("PopoverDescription")({ Base: "text-muted-foreground" }),
  PopoverHeader: kitPart("PopoverHeader")({ Base: "flex flex-col gap-1 text-sm" }),
  PopoverTitle: kitPart("PopoverTitle")({ Base: "font-medium" }),
  StepOnTour: kitPart("StepOnTour")({
    Base: "flex w-80 origin-(--transform-origin) flex-col gap-4 rounded-lg border bg-popover p-4 text-popover-foreground shadow-md outline-none transition-[opacity,scale] duration-150",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  Toaster: kitPart("Toaster")({
    Base: "top-16 h-(--toast-front-height) w-[min(356px,calc(100vw-2rem))] transition-[height]",
    Expanded: "data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*12px)]"
  }),
  TooltipArrow: kitPart("TooltipArrow")({ Base: "size-2.5 rotate-45 rounded-[2px] bg-foreground" }),
  TooltipContent: kitPart("TooltipContent")({
    Base: "w-fit origin-(--transform-origin) rounded-md bg-foreground px-3 py-1.5 text-xs text-balance text-background transition-[opacity,scale] duration-150",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    Instant: "data-instant:transition-none",
    StartingStyle: "data-starting-style:scale-95 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  TourArrow: kitPart("TourArrow")({
    Base: "size-2.5 rotate-45 border-border bg-popover",
    SideBottom: "side-bottom:border-t side-bottom:border-l",
    SideLeft: "side-left:border-t side-left:border-r",
    SideRight: "side-right:border-b side-right:border-l",
    SideTop: "side-top:border-r side-top:border-b"
  }),
  TourClose: namedPart("TourClose")("Close tour")({
    Base: "absolute end-4 top-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  }),
  TourDescription: kitPart("TourDescription")({ Base: "text-sm text-muted-foreground" }),
  TourFooter: kitPart("TourFooter")({ Base: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" }),
  TourHeader: kitPart("TourHeader")({ Base: "flex flex-col gap-1.5 pe-6 text-start" }),
  TourSpotlight: kitPart("TourSpotlight")({
    Base: "fixed inset-0 z-50 bg-black/80 transition-opacity starting:opacity-0",
    Closed: "data-closed:pointer-events-none data-closed:opacity-0"
  }),
  TourSpotlightRing: kitPart("TourSpotlightRing")({
    Base: "pointer-events-none fixed z-50 border-ring ring-[3px] ring-ring/50 transition-opacity starting:opacity-0",
    Closed: "data-closed:opacity-0"
  }),
  TourStepCounter: kitPart("TourStepCounter")({ Base: "text-sm text-muted-foreground" }),
  TourTitle: kitPart("TourTitle")({ Base: "text-base leading-snug font-semibold tracking-tight" })
} as const
