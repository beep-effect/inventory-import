"use client"

import {
  Resizable as ResizablePart,
  ResizableHandle as ResizableHandlePart,
  ResizablePanel as ResizablePanelPart
} from "@ui-sdk/react/resizable"
import { cn } from "cn"
import { GripVerticalIcon } from "lucide-react"

// ui-sdk's Resizable: the group lays its panels out along `orientation` and writes it as `data-orientation` on every
// part. A handle's own `aria-orientation` is the cross axis (a horizontal group's handle is a vertical line), so the
// handle's look keys on that. The layout is reported by `onLayoutChange` while it moves and `onLayoutCommit` once it
// settles; `autoSaveId` keeps it between visits.

function Resizable({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ResizablePart>, "className"> & { readonly className?: string }) {
  return (
    <ResizablePart className={cn("flex h-full w-full data-[orientation=vertical]:flex-col", className)} {...props} />
  )
}

function ResizablePanel({ ...props }: React.ComponentProps<typeof ResizablePanelPart>) {
  return <ResizablePanelPart {...props} />
}

// A handle needs a name ("Resize sidebar"); without one it is called "Resize".
function ResizableHandle({
  withHandle,
  className,
  "aria-label": label = "Resize",
  ...props
}: Omit<React.ComponentProps<typeof ResizableHandlePart>, "className" | "children"> & {
  readonly className?: string
  readonly withHandle?: boolean
}) {
  return (
    <ResizableHandlePart
      aria-label={label}
      className={cn(
        "relative flex w-px items-center justify-center bg-border after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 [&[aria-orientation=horizontal]>div]:rotate-90",
        className
      )}
      {...props}
    >
      {withHandle === true && (
        <div className="z-10 flex h-4 w-3 items-center justify-center rounded-xs border bg-border">
          <GripVerticalIcon className="size-2.5" />
        </div>
      )}
    </ResizableHandlePart>
  )
}

export {
  /**
   * Resize neighboring panels along their shared axis.
   *
   * @category constructors
   */
  Resizable,
  /**
   * Drag or use the keyboard to move the divider between adjacent panels.
   *
   * @category constructors
   */
  ResizableHandle,
  /**
   * View content in a panel whose share of the available space can change.
   *
   * @category constructors
   */
  ResizablePanel
}
