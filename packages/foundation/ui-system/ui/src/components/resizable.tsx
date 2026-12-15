"use client"

import {
  ResizableHandle as ResizableHandlePart,
  ResizablePanel as ResizablePanelPart,
  Resizable as ResizablePart
} from "@ui-sdk/react/resizable"
import { cn } from "cn"
import { GripVerticalIcon } from "lucide-react"

import { layoutParts } from "@inventory/ui/LayoutParts.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"

const ResizablePanelHost = nativeParts.ResizablePanel.bind({ ResizablePanel: ResizablePanelPart })

// ui-sdk's Resizable: the group lays its panels out along `orientation` and writes it as `data-orientation` on every
// part. A handle's own `aria-orientation` is the cross axis (a horizontal group's handle is a vertical line), so the
// handle's look keys on that. The layout is reported by `onLayoutChange` while it moves and `onLayoutCommit` once it
// settles; `autoSaveId` keeps it between visits.

function Resizable({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ResizablePart>, "className"> & { readonly className?: string }) {
  return <ResizablePart className={cn(layoutParts.Resizable.className, className)} {...props} />
}

function ResizablePanel({ ...props }: React.ComponentProps<typeof ResizablePanelPart>) {
  return <ResizablePanelHost {...props} />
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
    <ResizableHandlePart aria-label={label} className={cn(layoutParts.ResizableHandle.className, className)} {...props}>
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
