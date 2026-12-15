/**
 * Theme bindings for the kit's navigation parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { decorativePart, kitPart, namedPart } from "@inventory/ui/KitPart.rules"

/**
 * The navigation parts and their treatments in the current theme.
 *
 * @category constants
 */
export const navigationParts = {
  TabsListSurface: kitPart("TabsListSurface")({
    Base: "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-[orientation=horizontal]/tabs:h-9 group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col data-[variant=line]:rounded-none"
  }),
  SidebarMenuButtonSurface: kitPart("SidebarMenuButtonSurface")({
    Base: "peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm ring-sidebar-ring outline-hidden transition-[width,height,padding] group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0"
  }),
  ActionBar: kitPart("ActionBar")({
    Base: "fixed z-50 max-w-[calc(100vw-1rem)] rounded-lg border bg-card outline-none transition-[opacity,translate] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] starting:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  ActionBarClose: kitPart("ActionBarClose")({
    Base: "opacity-70",
    Hover: "hover:opacity-100",
    Icon: "[&_svg:not([class*='size-'])]:size-3.5"
  }),
  ActionBarGroup: kitPart("ActionBarGroup")({ Base: "flex gap-2 outline-none" }),
  ActionBarSelection: kitPart("ActionBarSelection")({
    Base: "flex items-center gap-1 rounded-sm border px-2 py-1 text-sm font-medium tabular-nums"
  }),
  ActionBarSeparator: kitPart("ActionBarSeparator")({
    Base: "bg-border in-data-[slot=action-bar-selection]:ms-0.5 in-data-[slot=action-bar-selection]:h-4 in-data-[slot=action-bar-selection]:w-px"
  }),
  BreadcrumbEllipsis: decorativePart("BreadcrumbEllipsis")({ Base: "flex size-9 items-center justify-center" }),
  BreadcrumbItem: kitPart("BreadcrumbItem")({ Base: "inline-flex items-center gap-1.5" }),
  BreadcrumbList: kitPart("BreadcrumbList")({
    Base: "flex flex-wrap items-center gap-1.5 text-sm break-words text-muted-foreground sm:gap-2.5"
  }),
  BreadcrumbPage: kitPart("BreadcrumbPage")({ Base: "font-normal text-foreground" }),
  BreadcrumbSeparator: decorativePart("BreadcrumbSeparator")({ Base: "[&>svg]:size-3.5" }),
  Carousel: kitPart("Carousel")({ Base: "group/carousel relative" }),
  CarouselContent: kitPart("CarouselContent")({ Base: "overflow-hidden" }),
  CarouselItem: kitPart("CarouselItem")({ Base: "min-w-0 shrink-0 grow-0 basis-full" }),
  CarouselNext: kitPart("CarouselNext")({ Base: "absolute top-1/2 -right-12 size-8 -translate-y-1/2 rounded-full" }),
  CarouselPrevious: kitPart("CarouselPrevious")({
    Base: "absolute top-1/2 -left-12 size-8 -translate-y-1/2 rounded-full"
  }),
  NavigationMenu: kitPart("NavigationMenu")({
    Base: "group/navigation-menu relative flex max-w-max flex-1 items-center justify-center"
  }),
  NavigationMenuContent: kitPart("NavigationMenuContent")({
    Base: "w-full p-2 pr-2.5 transition-[opacity,translate] duration-200 data-[motion=from-end]:data-starting-style:translate-x-12 data-[motion=from-start]:data-starting-style:-translate-x-12 data-[motion=to-end]:data-ending-style:translate-x-12 data-[motion=to-start]:data-ending-style:-translate-x-12 data-[motion^=from-]:data-starting-style:opacity-0 data-[motion^=to-]:data-ending-style:opacity-0 motion-reduce:transition-none rtl:data-[motion=from-end]:data-starting-style:-translate-x-12 rtl:data-[motion=from-start]:data-starting-style:translate-x-12 rtl:data-[motion=to-end]:data-ending-style:-translate-x-12 rtl:data-[motion=to-start]:data-ending-style:translate-x-12 **:data-[slot=navigation-menu-link]:focus:ring-0 **:data-[slot=navigation-menu-link]:focus:outline-none md:w-auto"
  }),
  NavigationMenuIndicator: kitPart("NavigationMenuIndicator")({
    Base: "absolute top-[calc(var(--active-item-top)+var(--active-item-height))] left-(--active-item-left) z-[1] flex h-1.5 w-(--active-item-width) items-end justify-center overflow-hidden transition-[opacity,left,width] duration-200",
    NotDataVisible: "not-data-visible:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  NavigationMenuItem: kitPart("NavigationMenuItem")({ Base: "relative" }),
  NavigationMenuLink: kitPart("NavigationMenuLink")({
    Base: "flex flex-col gap-1 rounded-sm p-2 text-sm transition-all outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 data-current:bg-accent/50 data-current:text-accent-foreground data-current:hover:bg-accent data-current:focus:bg-accent [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground"
  }),
  NavigationMenuLinkIcon: kitPart("NavigationMenuLinkIcon")({ Base: "flex shrink-0 items-center" }),
  NavigationMenuList: kitPart("NavigationMenuList")({
    Base: "group flex flex-1 list-none items-center justify-center gap-1"
  }),
  NavigationMenuTrigger: kitPart("NavigationMenuTrigger")({ Base: "group" }),
  NavigationMenuViewport: kitPart("NavigationMenuViewport")({
    Base: "h-(--viewport-height) w-(--viewport-width) origin-(--transform-origin) overflow-hidden rounded-md border bg-popover p-0 text-popover-foreground shadow transition-[width,height,left,top,opacity,scale] duration-200 [--panel-height:var(--available-height)]",
    EndingStyle: "data-ending-style:scale-95 data-ending-style:opacity-0",
    StartingStyle: "data-starting-style:scale-90 data-starting-style:opacity-0",
    MotionReduce: "motion-reduce:transition-none"
  }),
  Pagination: namedPart("Pagination")("Pagination")({ Base: "mx-auto flex w-full justify-center" }),
  PaginationEllipsis: kitPart("PaginationEllipsis")({ Base: "flex size-9 items-center justify-center" }),
  PaginationList: kitPart("PaginationList")({ Base: "flex flex-row items-center gap-1" }),
  PaginationNext: namedPart("PaginationNext")("Go to next page")({ Base: "gap-1 px-2.5 sm:pr-2.5" }),
  PaginationPrevious: namedPart("PaginationPrevious")("Go to previous page")({ Base: "gap-1 px-2.5 sm:pl-2.5" }),
  Sidebar: kitPart("Sidebar")({ Base: "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground" }),
  SidebarContent: kitPart("SidebarContent")({
    Base: "flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-hidden"
  }),
  SidebarFooter: kitPart("SidebarFooter")({ Base: "flex flex-col gap-2 p-2" }),
  SidebarGroup: kitPart("SidebarGroup")({ Base: "relative flex w-full min-w-0 flex-col p-2" }),
  SidebarGroupContent: kitPart("SidebarGroupContent")({ Base: "w-full text-sm" }),
  SidebarHeader: kitPart("SidebarHeader")({ Base: "flex flex-col gap-2 p-2" }),
  SidebarInput: kitPart("SidebarInput")({ Base: "h-8 w-full bg-background shadow-none" }),
  SidebarInset: kitPart("SidebarInset")({ Base: "relative flex w-full flex-1 flex-col bg-background" }),
  SidebarMenu: kitPart("SidebarMenu")({ Base: "flex w-full min-w-0 flex-col gap-1" }),
  SidebarMenuBadge: kitPart("SidebarMenuBadge")({
    Base: "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium text-sidebar-foreground tabular-nums select-none"
  }),
  SidebarMenuItem: kitPart("SidebarMenuItem")({ Base: "group/menu-item relative" }),
  SidebarMenuSkeleton: kitPart("SidebarMenuSkeleton")({ Base: "flex h-8 items-center gap-2 rounded-md px-2" }),
  SidebarMenuSub: kitPart("SidebarMenuSub")({
    Base: "mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5"
  }),
  SidebarMenuSubItem: kitPart("SidebarMenuSubItem")({ Base: "group/menu-sub-item relative" }),
  SidebarProvider: kitPart("SidebarProvider")({
    Base: "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar"
  }),
  SidebarRail: namedPart("SidebarRail")("Toggle Sidebar")({
    Base: "absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-[[data-side=left]]:-right-4 group-[[data-side=right]]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex"
  }),
  SidebarSeparator: kitPart("SidebarSeparator")({ Base: "mx-2 w-auto bg-sidebar-border" }),
  SidebarTrigger: kitPart("SidebarTrigger")({ Base: "size-7" }),
  Stepper: kitPart("Stepper")({ Base: "flex gap-6" }),
  StepperContent: kitPart("StepperContent")({ Base: "flex-1 outline-none" }),
  StepperDescription: kitPart("StepperDescription")({ Base: "text-xs text-muted-foreground" }),
  StepperIndicator: kitPart("StepperIndicator")({
    Base: "flex size-7 shrink-0 items-center justify-center rounded-full border border-input bg-background text-sm font-medium text-muted-foreground tabular-nums transition-colors data-[status=active]:border-primary data-[status=active]:bg-primary data-[status=active]:text-primary-foreground data-[status=completed]:border-foreground/40 data-[status=completed]:bg-transparent data-[status=completed]:text-foreground"
  }),
  StepperItem: kitPart("StepperItem")({ Base: "relative flex items-center not-last:flex-1" }),
  StepperList: kitPart("StepperList")({ Base: "flex outline-none" }),
  StepperSeparator: decorativePart("StepperSeparator")({
    Base: "bg-border transition-colors data-[status=active]:bg-primary data-[status=completed]:bg-primary"
  }),
  StepperTitle: kitPart("StepperTitle")({ Base: "text-sm font-medium" }),
  StepperTrigger: kitPart("StepperTrigger")({
    Base: "inline-flex items-center justify-center gap-3 rounded-md text-left transition-all outline-none not-has-data-[slot=description]:rounded-full not-has-data-[slot=title]:rounded-full",
    FocusVisible: "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
    Disabled:
      "disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
    AriaInvalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
    Dark: "dark:aria-invalid:ring-destructive/40",
    Icon: "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  }),
  Tabs: kitPart("Tabs")({ Base: "group/tabs flex gap-2 data-[orientation=horizontal]:flex-col" }),
  TabsPanel: kitPart("TabsPanel")({ Base: "flex-1 outline-none" }),
  TabsTab: kitPart("TabsTab")({
    Base: "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 group-data-[variant=default]/tabs-list:data-selected:shadow-sm group-data-[variant=line]/tabs-list:data-selected:shadow-none dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
  })
} as const
