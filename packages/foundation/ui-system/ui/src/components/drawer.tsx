"use client"

import {
  Drawer as DrawerPart,
  DrawerBackdrop as DrawerBackdropPart,
  DrawerClose as DrawerClosePart,
  DrawerContent as DrawerContentPart,
  DrawerDescription as DrawerDescriptionPart,
  DrawerHandle as DrawerHandlePart,
  DrawerTitle as DrawerTitlePart,
  DrawerTrigger as DrawerTriggerPart
} from "@ui-sdk/react/drawer"
import { cn } from "cn"
import { XIcon } from "lucide-react"

// ui-sdk's Drawer, which also holds what was the sheet: a panel along one edge of the screen that can be swiped back
// to that edge. The edge is `side` on the root (ours defaults to the right, where the sheets were; ui-sdk's to the
// bottom), and the content writes it back as `data-side`, so the edge look keys on the `side-*` variants. The drawer
// places the content inside a full-screen viewport and owns its `translate` and the backdrop's opacity: the classes
// here give it a size, a surface and borders only.

function Drawer({ side = "right", ...props }: React.ComponentProps<typeof DrawerPart>) {
  return <DrawerPart side={side} {...props} />
}

function DrawerTrigger({ ...props }: React.ComponentProps<typeof DrawerTriggerPart>) {
  return <DrawerTriggerPart {...props} />
}

function DrawerClose({ ...props }: React.ComponentProps<typeof DrawerClosePart>) {
  return <DrawerClosePart {...props} />
}

// A colour only: the drawer sets the backdrop's opacity from `--drawer-dim` as the sheet moves.
function DrawerBackdrop({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DrawerBackdropPart>, "className"> & { readonly className?: string }) {
  return <DrawerBackdropPart className={cn("fixed inset-0 bg-black/50", className)} {...props} />
}

function DrawerContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = "Close",
  ...props
}: Omit<React.ComponentProps<typeof DrawerContentPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly showCloseButton?: boolean
  readonly closeLabel?: string
}) {
  return (
    <>
      <DrawerBackdrop />
      <DrawerContentPart
        className={cn(
          "group/drawer-content relative flex flex-col gap-4 bg-background text-foreground shadow-lg outline-none",
          "side-top:max-h-[80vh] side-top:w-full side-top:rounded-b-lg side-top:border-b",
          "side-bottom:max-h-[80vh] side-bottom:w-full side-bottom:rounded-t-lg side-bottom:border-t",
          "side-right:h-full side-right:w-3/4 side-right:border-l side-right:sm:max-w-sm",
          "side-left:h-full side-left:w-3/4 side-left:border-r side-left:sm:max-w-sm",
          className
        )}
        {...props}
      >
        {/* A grip that shows a bottom sheet can be dragged; `DrawerHandle` is the control for a drawer with snap points. */}
        <div
          aria-hidden="true"
          className="mx-auto mt-4 hidden h-2 w-[100px] shrink-0 rounded-full bg-muted group-[[data-side=bottom]]/drawer-content:block"
        />
        {children}
        {showCloseButton && (
          <DrawerClosePart
            aria-label={closeLabel}
            className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon aria-hidden="true" />
          </DrawerClosePart>
        )}
      </DrawerContentPart>
    </>
  )
}

// Resizes a drawer with `snapPoints`: a press moves to the next one, arrow keys, Home and End choose one.
function DrawerHandle({
  className,
  "aria-label": label = "Resize",
  ...props
}: Omit<React.ComponentProps<typeof DrawerHandlePart>, "className"> & { readonly className?: string }) {
  return (
    <DrawerHandlePart
      aria-label={label}
      className={cn(
        "mx-auto mt-4 h-2 w-[100px] shrink-0 rounded-full bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className
      )}
      {...props}
    />
  )
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex flex-col gap-1.5 p-4 group-[[data-side=bottom]]/drawer-content:gap-0.5 group-[[data-side=bottom]]/drawer-content:text-center group-[[data-side=top]]/drawer-content:gap-0.5 group-[[data-side=top]]/drawer-content:text-center md:text-left",
        className
      )}
      {...props}
    />
  )
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />
}

function DrawerTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DrawerTitlePart>, "className"> & { readonly className?: string }) {
  return <DrawerTitlePart className={cn("font-semibold text-foreground", className)} {...props} />
}

function DrawerDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DrawerDescriptionPart>, "className"> & { readonly className?: string }) {
  return <DrawerDescriptionPart className={cn("text-sm text-muted-foreground", className)} {...props} />
}

export {
  /**
   * Open a panel along an edge of the screen to inspect details or complete a task; `side` picks the edge.
   *
   * @category constructors
   */
  Drawer,
  /**
   * Dim the page behind the open drawer; `DrawerContent` already draws one.
   *
   * @category constructors
   */
  DrawerBackdrop,
  /**
   * Open the drawer using its associated control.
   *
   * @category constructors
   */
  DrawerTrigger,
  /**
   * Dismiss the drawer and return to the underlying page.
   *
   * @category constructors
   */
  DrawerClose,
  /**
   * Place the information and controls for the task inside the drawer.
   *
   * @category constructors
   */
  DrawerContent,
  /**
   * Resize a drawer that has snap points by pressing it or with the arrow keys.
   *
   * @category constructors
   */
  DrawerHandle,
  /**
   * Read the drawer heading and introductory text together.
   *
   * @category constructors
   */
  DrawerHeader,
  /**
   * Find the actions for finishing or dismissing the drawer beneath its content.
   *
   * @category constructors
   */
  DrawerFooter,
  /**
   * Identify the purpose of the drawer from its accessible title.
   *
   * @category constructors
   */
  DrawerTitle,
  /**
   * Read the additional instructions announced with the drawer title.
   *
   * @category constructors
   */
  DrawerDescription
}
