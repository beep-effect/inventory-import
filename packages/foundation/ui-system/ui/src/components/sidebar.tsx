/**
 * Sidebar controls share their provider’s open state and respond to the phone-width breakpoint.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { PanelLeftIcon } from "lucide-react"
import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { Button } from "@inventory/ui/components/button"
import type { Keep } from "@inventory/ui/components/data-grid/data-grid-state"
import { keepOne } from "@inventory/ui/components/data-grid/data-grid-state"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@inventory/ui/components/drawer"
import { Input } from "@inventory/ui/components/input"
import { Separator } from "@inventory/ui/components/separator"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"
import { phoneWidth, useIsMobile } from "@inventory/ui/hooks/use-mobile"

const SIDEBAR_COOKIE_NAME = "sidebar_state"
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_WIDTH = "16rem"
const SIDEBAR_WIDTH_MOBILE = "18rem"
const SIDEBAR_WIDTH_ICON = "3rem"
const SIDEBAR_KEYBOARD_SHORTCUT = "b"

type SidebarContextProps = {
  state: "expanded" | "collapsed"
  open: boolean
  setOpen: (open: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
}

const SidebarContext = React.createContext<SidebarContextProps | null>(null)

function useSidebar() {
  // The parts read what the provider was drawn with (its `open` prop and handler);
  // an atom would need them written during the draw or after it, in an effect.
  // oxlint-disable-next-line no-restricted-properties
  const context = React.useContext(SidebarContext)
  if (context === null) {
    throw new Error("useSidebar must be used within a SidebarProvider.")
  }

  return context
}

/** What one sidebar's provider was last drawn with: what its handlers read when they run. */
interface SidebarDraw {
  readonly open: boolean | undefined
  readonly onOpenChange: ((open: boolean) => void) | undefined
  readonly defaultOpen: boolean
}

/** The open state of one sidebar when its caller does not hold it (no `open` prop), made for each provider (its `useId`). */
const sidebarOwnOpen = Atom.family((_instance: string) => Atom.make<O.Option<boolean>>(O.none()))

/** Whether one sidebar's drawer is open on a phone, made for each provider (its `useId`). */
const sidebarOpenMobile = Atom.family((_instance: string) => Atom.make(false))

/** One sidebar on screen: what it was last drawn with, its handlers (made once, so the context keeps its identity), and its kept context value. */
interface SidebarInstance {
  readonly drawn: React.RefObject<SidebarDraw>
  readonly setOpen: (value: boolean | ((open: boolean) => boolean)) => void
  readonly setOpenMobile: (open: boolean) => void
  readonly toggleSidebar: () => void
  readonly keep: Keep<SidebarContextProps>
}

/**
 * One sidebar's instance, made for each provider (its `useId`). It outlives a second with nobody reading it, so the one
 * read in the draw is the one mounted after it.
 */
const sidebarInstance = Atom.family((instance: string) =>
  Atom.readable((get): SidebarInstance => {
    const registry = get.registry
    const drawn: React.RefObject<SidebarDraw> = {
      current: { open: undefined, onOpenChange: undefined, defaultOpen: true }
    }
    const currentOpen = () =>
      drawn.current.open ?? O.getOrElse(registry.get(sidebarOwnOpen(instance)), () => drawn.current.defaultOpen)
    const setOpen = (value: boolean | ((open: boolean) => boolean)) => {
      const openState = typeof value === "function" ? value(currentOpen()) : value
      const onOpenChange = drawn.current.onOpenChange
      if (onOpenChange !== undefined) {
        onOpenChange(openState)
      } else {
        registry.set(sidebarOwnOpen(instance), O.some(openState))
      }

      // This sets the cookie to keep the sidebar state.
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
    }
    const setOpenMobile = (open: boolean) => registry.set(sidebarOpenMobile(instance), open)
    // At phone widths, toggles the mobile sheet. At wider widths, toggles the desktop sidebar and writes its new state to the sidebar cookie.
    const toggleSidebar = () =>
      registry.get(phoneWidth) ? setOpenMobile(!registry.get(sidebarOpenMobile(instance))) : setOpen((open) => !open)
    return { drawn, setOpen, setOpenMobile, toggleSidebar, keep: keepOne() }
  }).pipe(Atom.setIdleTTL("1 second"))
)

/**
 * The keyboard shortcut (Ctrl or Cmd + B) toggles one sidebar: the listener is on the window while the provider is on
 * screen (it mounts this atom), and goes with the atom.
 */
const sidebarShortcut = Atom.family((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        registry.get(sidebarInstance(instance)).toggleSidebar()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", handleKeyDown))
  })
)

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  readonly defaultOpen?: boolean
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
}) {
  const id = React.useId()
  const isMobile = useIsMobile()
  const openMobile = useAtomValue(sidebarOpenMobile(id))
  const sidebar = useAtomValue(sidebarInstance(id))
  useAtomMount(sidebarShortcut(id))

  // This is the internal state of the sidebar.
  // We use openProp and setOpenProp for control from outside the component.
  const ownOpen = useAtomValue(sidebarOwnOpen(id))
  sidebar.drawn.current = { open: openProp, onOpenChange: setOpenProp, defaultOpen }
  const open = openProp ?? O.getOrElse(ownOpen, () => defaultOpen)

  // The desktop sidebar writes it as `data-expanded` or `data-collapsed`, for Tailwind classes to read.
  const state = open ? "expanded" : "collapsed"

  const contextValue = sidebar.keep([state, open, isMobile, openMobile], () => ({
    state,
    open,
    setOpen: sidebar.setOpen,
    isMobile,
    openMobile,
    setOpenMobile: sidebar.setOpenMobile,
    toggleSidebar: sidebar.toggleSidebar
  }))

  // No tooltip provider: every `Tooltip` opens at once by default, as this provider's 0 ms delay gave the workspace.
  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        style={
          {
            "--sidebar-width": SIDEBAR_WIDTH,
            "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
            ...style
          } as React.CSSProperties
        }
        className={cn("group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar", className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  readonly side?: "left" | "right"
  readonly variant?: "sidebar" | "floating" | "inset"
  readonly collapsible?: "offcanvas" | "icon" | "none"
}) {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar()

  if (collapsible === "none") {
    return (
      <div
        data-slot="sidebar"
        className={cn("flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground", className)}
        {...props}
      >
        {children}
      </div>
    )
  }

  // On a phone the sidebar is a drawer along its edge, swiped or tapped away. The drawer's content keeps its own
  // `data-slot="drawer-content"`, so the sidebar's mark on it is `data-name`.
  if (isMobile) {
    return (
      <Drawer open={openMobile} onOpenChange={setOpenMobile} side={side}>
        <DrawerContent
          data-sidebar="sidebar"
          data-name="sidebar"
          data-mobile="true"
          showCloseButton={false}
          className="bg-sidebar p-0 text-sidebar-foreground side-left:w-(--sidebar-width) side-right:w-(--sidebar-width)"
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH_MOBILE
            } as React.CSSProperties
          }
        >
          <DrawerHeader className="sr-only">
            <DrawerTitle>Sidebar</DrawerTitle>
            <DrawerDescription>Displays the mobile sidebar.</DrawerDescription>
          </DrawerHeader>
          <div className="flex h-full w-full flex-col">{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-expanded={state === "expanded" ? "" : undefined}
      data-collapsed={state === "collapsed" ? "" : undefined}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-variant={variant}
      data-side={side}
      data-slot="sidebar"
    >
      {/* This is what handles the sidebar gap on desktop */}
      <div
        data-slot="sidebar-gap"
        className={cn(
          "relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear",
          "group-data-[collapsible=offcanvas]:w-0",
          "group-[[data-side=right]]:rotate-180",
          variant === "floating" || variant === "inset"
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)"
        )}
      />
      <div
        data-slot="sidebar-container"
        className={cn(
          "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear md:flex",
          side === "left"
            ? "left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]"
            : "right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]",
          // Adjust the padding for floating and inset variants.
          variant === "floating" || variant === "inset"
            ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-[[data-side=left]]:border-r group-[[data-side=right]]:border-l",
          className
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex h-full w-full flex-col bg-sidebar group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border group-data-[variant=floating]:border-sidebar-border group-data-[variant=floating]:shadow-sm"
        >
          {children}
        </div>
      </div>
    </div>
  )
}

function SidebarTrigger({ className, onClick, ...props }: React.ComponentProps<typeof Button>) {
  const { toggleSidebar } = useSidebar()

  return (
    <Button
      data-sidebar="trigger"
      data-name="sidebar-trigger"
      variant="ghost"
      size="icon"
      className={cn("size-7", className)}
      onClick={(event) => {
        onClick?.(event)
        toggleSidebar()
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">Toggle Sidebar</span>
    </Button>
  )
}

function SidebarRail({ className, ...props }: React.ComponentProps<"button">) {
  const { toggleSidebar } = useSidebar()

  return (
    <button
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label="Toggle Sidebar"
      tabIndex={-1}
      onClick={toggleSidebar}
      title="Toggle Sidebar"
      className={cn(
        "absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-[[data-side=left]]:-right-4 group-[[data-side=right]]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex",
        "group-[[data-side=left]]:cursor-w-resize group-[[data-side=right]]:cursor-e-resize",
        "[[data-side=left][data-collapsed]_&]:cursor-e-resize [[data-side=right][data-collapsed]_&]:cursor-w-resize",
        "group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-sidebar",
        "[[data-side=left][data-collapsible=offcanvas]_&]:-right-2",
        "[[data-side=right][data-collapsible=offcanvas]_&]:-left-2",
        className
      )}
      {...props}
    />
  )
}

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        "relative flex w-full flex-1 flex-col bg-background",
        "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-collapsed:ml-2",
        className
      )}
      {...props}
    />
  )
}

function SidebarInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-name="sidebar-input"
      data-sidebar="input"
      className={cn("h-8 w-full bg-background shadow-none", className)}
      {...props}
    />
  )
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  )
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  )
}

function SidebarSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-name="sidebar-separator"
      data-sidebar="separator"
      className={cn("mx-2 w-auto bg-sidebar-border", className)}
      {...props}
    />
  )
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-hidden",
        className
      )}
      {...props}
    />
  )
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  )
}

// A `div`, or the element `render` gives, with the label's look.
function SidebarGroupLabel({
  className,
  render,
  ...props
}: React.ComponentProps<"div"> & { readonly render?: RenderProp }) {
  return renderElement(
    "div",
    {
      "data-slot": "sidebar-group-label",
      "data-sidebar": "group-label",
      className: cn(
        "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 ring-sidebar-ring outline-hidden transition-[margin,opacity] duration-200 ease-linear focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        "group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0",
        className
      ),
      ...props
    },
    render
  )
}

// A `button`, or the element `render` gives, beside a section's label.
function SidebarGroupAction({
  className,
  render,
  ...props
}: React.ComponentProps<"button"> & { readonly render?: RenderProp }) {
  return renderElement(
    "button",
    {
      "data-slot": "sidebar-group-action",
      "data-sidebar": "group-action",
      className: cn(
        "absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        // Increases the hit area of the button on mobile.
        "after:absolute after:-inset-2 md:after:hidden",
        "group-data-[collapsible=icon]:hidden",
        className
      ),
      ...props
    },
    render
  )
}

function SidebarGroupContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn("w-full text-sm", className)}
      {...props}
    />
  )
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn("flex w-full min-w-0 flex-col gap-1", className)}
      {...props}
    />
  )
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  )
}

const sidebarMenuButtonVariants = cva(
  "peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm ring-sidebar-ring outline-hidden transition-[width,height,padding] group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: kitChoices.sidebarMenuButtonVariant.bind({
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        outline:
          "bg-background shadow-[0_0_0_1px_var(--sidebar-border)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:shadow-[0_0_0_1px_var(--sidebar-accent)]"
      }),
      size: kitChoices.sidebarMenuButtonSize.bind({
        default: "h-8 text-sm",
        sm: "h-7 text-xs",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!"
      })
    },
    defaultVariants: {
      variant: kitChoices.sidebarMenuButtonVariant.initial,
      size: kitChoices.sidebarMenuButtonSize.initial
    }
  }
)

// A `button`, or the element `render` gives (a link). With `tooltip`, the label shows beside it while the sidebar is
// collapsed to icons; the tooltip is off otherwise, and on a phone. The tooltip's trigger renders this element, and
// its own `data-slot` (`tooltip-trigger`) wins over ours; `data-sidebar="menu-button"` stays.
function SidebarMenuButton({
  render,
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  readonly render?: RenderProp
  readonly isActive?: boolean
  readonly tooltip?: string | React.ComponentProps<typeof TooltipContent>
} & VariantProps<typeof sidebarMenuButtonVariants>) {
  const { isMobile, state } = useSidebar()

  const button = renderElement(
    "button",
    {
      "data-slot": "sidebar-menu-button",
      "data-sidebar": "menu-button",
      "data-size": size,
      "data-active": isActive,
      className: cn(sidebarMenuButtonVariants({ variant, size }), className),
      ...props
    },
    render
  )

  if (tooltip === undefined || (typeof tooltip === "string" && Str.isEmpty(tooltip))) {
    return button
  }

  const content = typeof tooltip === "string" ? { children: tooltip } : tooltip

  return (
    <Tooltip delay={0} disabled={state !== "collapsed" || isMobile}>
      <TooltipTrigger render={button} />
      <TooltipContent side="right" align="center" {...content} />
    </Tooltip>
  )
}

// A `button`, or the element `render` gives, at the end of a menu entry.
function SidebarMenuAction({
  className,
  render,
  showOnHover = false,
  ...props
}: React.ComponentProps<"button"> & {
  readonly render?: RenderProp
  readonly showOnHover?: boolean
}) {
  return renderElement(
    "button",
    {
      "data-slot": "sidebar-menu-action",
      "data-sidebar": "menu-action",
      className: cn(
        "absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform peer-hover/menu-button:text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        // Increases the hit area of the button on mobile.
        "after:absolute after:-inset-2 md:after:hidden",
        "peer-data-[size=sm]/menu-button:top-1",
        "peer-data-[size=default]/menu-button:top-1.5",
        "peer-data-[size=lg]/menu-button:top-2.5",
        "group-data-[collapsible=icon]:hidden",
        showOnHover &&
          "group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 peer-data-[active=true]/menu-button:text-sidebar-accent-foreground data-open:opacity-100 md:opacity-0",
        className
      ),
      ...props
    },
    render
  )
}

function SidebarMenuBadge({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-menu-badge"
      data-sidebar="menu-badge"
      className={cn(
        "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium text-sidebar-foreground tabular-nums select-none",
        "peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[active=true]/menu-button:text-sidebar-accent-foreground",
        "peer-data-[size=sm]/menu-button:top-1",
        "peer-data-[size=default]/menu-button:top-1.5",
        "peer-data-[size=lg]/menu-button:top-2.5",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  )
}

/** One skeleton line's random width, made for each skeleton (its `useId`) and kept while it is on screen. */
const skeletonWidth = Atom.family((_instance: string) =>
  Atom.make(`${pageRuntime().runSync(Random.nextIntBetween(50, 89))}%`).pipe(Atom.setIdleTTL("1 second"))
)

function SidebarMenuSkeleton({
  className,
  showIcon = false,
  ...props
}: React.ComponentProps<"div"> & {
  readonly showIcon?: boolean
}) {
  // Random width between 50 to 90%.
  const width = useAtomValue(skeletonWidth(React.useId()))

  return (
    <div
      data-slot="sidebar-menu-skeleton"
      data-sidebar="menu-skeleton"
      className={cn("flex h-8 items-center gap-2 rounded-md px-2", className)}
      {...props}
    >
      {showIcon && <Skeleton className="size-4 rounded-md" data-sidebar="menu-skeleton-icon" />}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={
          {
            "--skeleton-width": width
          } as React.CSSProperties
        }
      />
    </div>
  )
}

function SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className={cn(
        "mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  )
}

function SidebarMenuSubItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      data-sidebar="menu-sub-item"
      className={cn("group/menu-sub-item relative", className)}
      {...props}
    />
  )
}

// A link, or the element `render` gives, under a menu entry.
function SidebarMenuSubButton({
  render,
  size = "md",
  isActive = false,
  className,
  ...props
}: React.ComponentProps<"a"> & {
  readonly render?: RenderProp
  readonly size?: "sm" | "md"
  readonly isActive?: boolean
}) {
  return renderElement(
    "a",
    {
      "data-slot": "sidebar-menu-sub-button",
      "data-sidebar": "menu-sub-button",
      "data-size": size,
      "data-active": isActive,
      className: cn(
        "flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 text-sidebar-foreground ring-sidebar-ring outline-hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-accent-foreground",
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
        size === "sm" && "text-xs",
        size === "md" && "text-sm",
        "group-data-[collapsible=icon]:hidden",
        className
      ),
      ...props
    },
    render
  )
}

export {
  /**
   * Navigate the application using an expanded, collapsed or mobile sidebar.
   *
   * @category constructors
   */
  Sidebar,
  /**
   * Browse the scrollable navigation between the sidebar header and footer.
   *
   * @category constructors
   */
  SidebarContent,
  /**
   * Reach persistent items at the bottom of the sidebar.
   *
   * @category constructors
   */
  SidebarFooter,
  /**
   * Browse related destinations under one sidebar section.
   *
   * @category constructors
   */
  SidebarGroup,
  /**
   * Invoke an action from a sidebar section’s heading.
   *
   * @category constructors
   */
  SidebarGroupAction,
  /**
   * Browse the entries belonging to a sidebar section.
   *
   * @category constructors
   */
  SidebarGroupContent,
  /**
   * Identify a section of sidebar navigation.
   *
   * @category constructors
   */
  SidebarGroupLabel,
  /**
   * Find the controls at the top of the sidebar.
   *
   * @category constructors
   */
  SidebarHeader,
  /**
   * Type into a field styled for use inside the sidebar.
   *
   * @category constructors
   */
  SidebarInput,
  /**
   * View the main page beside the sidebar in an inset layout.
   *
   * @category constructors
   */
  SidebarInset,
  /**
   * Browse a list of sidebar navigation entries.
   *
   * @category constructors
   */
  SidebarMenu,
  /**
   * Invoke a secondary action alongside a menu entry.
   *
   * @category constructors
   */
  SidebarMenuAction,
  /**
   * Read a count or status beside a sidebar menu entry.
   *
   * @category constructors
   */
  SidebarMenuBadge,
  /**
   * Activate a sidebar entry and recognize the currently active destination.
   *
   * @category constructors
   */
  SidebarMenuButton,
  /**
   * Keep one navigation control with its optional badge and secondary action.
   *
   * @category constructors
   */
  SidebarMenuItem,
  /**
   * See a placeholder for a navigation entry while it loads.
   *
   * @category constructors
   */
  SidebarMenuSkeleton,
  /**
   * Browse child destinations within a sidebar entry.
   *
   * @category constructors
   */
  SidebarMenuSub,
  /**
   * Follow a nested sidebar destination.
   *
   * @category constructors
   */
  SidebarMenuSubButton,
  /**
   * Identify one child entry in a nested navigation list.
   *
   * @category constructors
   */
  SidebarMenuSubItem,
  /**
   * Share the open and collapsed state between the sidebar and its controls.
   *
   * @category constructors
   */
  SidebarProvider,
  /**
   * Toggle the sidebar from the narrow control along its edge.
   *
   * @category constructors
   */
  SidebarRail,
  /**
   * Distinguish adjacent sections of the sidebar.
   *
   * @category constructors
   */
  SidebarSeparator,
  /**
   * Open or collapse the sidebar using its toggle button.
   *
   * @category constructors
   */
  SidebarTrigger,
  /**
   * Read and change sidebar state from a descendant of its provider.
   *
   * @category getters
   */
  useSidebar
}
