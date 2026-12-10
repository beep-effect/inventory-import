"use client"

import {
  NavigationMenuContent as NavigationMenuContentPart,
  NavigationMenuIndicator as NavigationMenuIndicatorPart,
  NavigationMenuItem as NavigationMenuItemPart,
  NavigationMenuLinkIcon as NavigationMenuLinkIconPart,
  NavigationMenuLink as NavigationMenuLinkPart,
  NavigationMenuList as NavigationMenuListPart,
  NavigationMenu as NavigationMenuPart,
  NavigationMenuTrigger as NavigationMenuTriggerPart,
  NavigationMenuViewport as NavigationMenuViewportPart
} from "@ui-sdk/react/navigation-menu"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

// ui-sdk's Navigation Menu: a `nav` of triggers that open panels of ordinary links (the disclosure navigation pattern).
// With `viewport` (our default) every open panel renders into one popup, the viewport, sized by `--viewport-width` and
// `--viewport-height` and placed under the open trigger in the top layer; without it each panel is its own popup. Our
// root writes `data-viewport` so a panel styles itself for either case. The open item's `value` is `null` while every
// panel is closed. Give the menu an `aria-label`.

function NavigationMenu({
  className,
  children,
  viewport = true,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly viewport?: boolean
}) {
  return (
    <NavigationMenuPart
      data-viewport={viewport ? "true" : "false"}
      className={cn("group/navigation-menu relative flex max-w-max flex-1 items-center justify-center", className)}
      {...props}
    >
      {children}
      {viewport && <NavigationMenuViewport />}
    </NavigationMenuPart>
  )
}

function NavigationMenuList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuListPart>, "className"> & { readonly className?: string }) {
  return (
    <NavigationMenuListPart
      className={cn("group flex flex-1 list-none items-center justify-center gap-1", className)}
      {...props}
    />
  )
}

function NavigationMenuItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuItemPart>, "className"> & { readonly className?: string }) {
  return <NavigationMenuItemPart className={cn("relative", className)} {...props} />
}

const navigationMenuTriggerStyle = cva(
  "group inline-flex h-9 w-max items-center justify-center rounded-md bg-background px-4 py-2 text-sm font-medium transition-[color,box-shadow] outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 data-open:bg-accent/50 data-open:text-accent-foreground data-open:hover:bg-accent data-open:focus:bg-accent"
)

function NavigationMenuTrigger({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuTriggerPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <NavigationMenuTriggerPart className={cn(navigationMenuTriggerStyle(), "group", className)} {...props}>
      {children}{" "}
      <ChevronDownIcon
        className="relative top-[1px] ml-1 size-3 transition duration-300 group-data-open:rotate-180 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </NavigationMenuTriggerPart>
  )
}

// Inside the viewport a panel sits at its corner with its own width, so the viewport takes the panel's size, and it
// slides in from the side the person moved toward (`data-motion`, logical, so mirrored in right-to-left text). Without
// a viewport the panel is a popup of its own and draws the popup's box.
function NavigationMenuContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuContentPart>, "className"> & { readonly className?: string }) {
  return (
    <NavigationMenuContentPart
      className={cn(
        "w-full p-2 pr-2.5 transition-[opacity,translate] duration-200 data-[motion=from-end]:data-starting-style:translate-x-12 data-[motion=from-start]:data-starting-style:-translate-x-12 data-[motion=to-end]:data-ending-style:translate-x-12 data-[motion=to-start]:data-ending-style:-translate-x-12 data-[motion^=from-]:data-starting-style:opacity-0 data-[motion^=to-]:data-ending-style:opacity-0 motion-reduce:transition-none rtl:data-[motion=from-end]:data-starting-style:-translate-x-12 rtl:data-[motion=from-start]:data-starting-style:translate-x-12 rtl:data-[motion=to-end]:data-ending-style:-translate-x-12 rtl:data-[motion=to-start]:data-ending-style:translate-x-12 **:data-[slot=navigation-menu-link]:focus:ring-0 **:data-[slot=navigation-menu-link]:focus:outline-none md:w-auto",
        "group-data-[viewport=true]/navigation-menu:absolute group-data-[viewport=true]/navigation-menu:start-0 group-data-[viewport=true]/navigation-menu:top-0 group-data-[viewport=true]/navigation-menu:max-h-(--panel-height) group-data-[viewport=true]/navigation-menu:overflow-y-auto",
        "group-data-[viewport=false]/navigation-menu:max-h-(--available-height) group-data-[viewport=false]/navigation-menu:origin-(--transform-origin) group-data-[viewport=false]/navigation-menu:overflow-hidden group-data-[viewport=false]/navigation-menu:rounded-md group-data-[viewport=false]/navigation-menu:border group-data-[viewport=false]/navigation-menu:bg-popover group-data-[viewport=false]/navigation-menu:text-popover-foreground group-data-[viewport=false]/navigation-menu:shadow group-data-[viewport=false]/navigation-menu:transition-[opacity,scale] group-data-[viewport=false]/navigation-menu:not-data-motion:data-ending-style:scale-95 group-data-[viewport=false]/navigation-menu:not-data-motion:data-ending-style:opacity-0 group-data-[viewport=false]/navigation-menu:not-data-motion:data-starting-style:scale-95 group-data-[viewport=false]/navigation-menu:not-data-motion:data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

// The one popup the panels render into, 6px under the open trigger. It follows the open panel's size and place, and
// copies `--available-height` to `--panel-height`, which inherits, so a long panel scrolls inside the window.
function NavigationMenuViewport({
  className,
  sideOffset = 6,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuViewportPart>, "className"> & { readonly className?: string }) {
  return (
    <NavigationMenuViewportPart
      sideOffset={sideOffset}
      className={cn(
        "h-(--viewport-height) w-(--viewport-width) origin-(--transform-origin) overflow-hidden rounded-md border bg-popover p-0 text-popover-foreground shadow transition-[width,height,left,top,opacity,scale] duration-200 [--panel-height:var(--available-height)] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-90 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

function NavigationMenuLink({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuLinkPart>, "className"> & { readonly className?: string }) {
  return (
    <NavigationMenuLinkPart
      className={cn(
        "flex flex-col gap-1 rounded-sm p-2 text-sm transition-all outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 data-current:bg-accent/50 data-current:text-accent-foreground data-current:hover:bg-accent data-current:focus:bg-accent [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function NavigationMenuLinkIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuLinkIconPart>, "className"> & { readonly className?: string }) {
  return <NavigationMenuLinkIconPart className={cn("flex shrink-0 items-center", className)} {...props} />
}

// Sits under the open trigger, or under the current page's link while every panel is closed, placed from the
// `--active-item-*` variables against the menu's own box.
function NavigationMenuIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NavigationMenuIndicatorPart>, "className" | "children"> & {
  readonly className?: string
}) {
  return (
    <NavigationMenuIndicatorPart
      className={cn(
        "absolute top-[calc(var(--active-item-top)+var(--active-item-height))] left-(--active-item-left) z-[1] flex h-1.5 w-(--active-item-width) items-end justify-center overflow-hidden transition-[opacity,left,width] duration-200 not-data-visible:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      <div className="relative top-[60%] h-2 w-2 rotate-45 rounded-tl-sm bg-border shadow-md" />
    </NavigationMenuIndicatorPart>
  )
}

export {
  /**
   * Explore destinations through top-level links and expandable navigation panels.
   *
   * @category constructors
   */
  NavigationMenu,
  /**
   * Browse top-level navigation entries in order.
   *
   * @category constructors
   */
  NavigationMenuList,
  /**
   * Group a destination or a panel trigger with its navigation content.
   *
   * @category constructors
   */
  NavigationMenuItem,
  /**
   * Explore the destinations exposed by an open navigation item.
   *
   * @category constructors
   */
  NavigationMenuContent,
  /**
   * Open the panel for a top-level navigation item.
   *
   * @category constructors
   */
  NavigationMenuTrigger,
  /**
   * Follow a destination within the navigation menu.
   *
   * @category constructors
   */
  NavigationMenuLink,
  /**
   * Recognize a navigation destination by its icon, which screen readers skip.
   *
   * @category constructors
   */
  NavigationMenuLinkIcon,
  /**
   * See which navigation entry owns the open panel.
   *
   * @category constructors
   */
  NavigationMenuIndicator,
  /**
   * View the active panel in a shared area beneath the menu.
   *
   * @category constructors
   */
  NavigationMenuViewport,
  /**
   * Get the CSS classes used by a top-level navigation trigger.
   *
   * @category converting
   */
  navigationMenuTriggerStyle
}
