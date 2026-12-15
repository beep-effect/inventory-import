import {
  ScrollAreaContent as ScrollAreaContentPart,
  ScrollAreaCorner as ScrollAreaCornerPart,
  ScrollArea as ScrollAreaPart,
  ScrollAreaScrollbar as ScrollAreaScrollbarPart,
  ScrollAreaThumb as ScrollAreaThumbPart,
  ScrollAreaViewport as ScrollAreaViewportPart
} from "@ui-sdk/react/scroll-area"
import { cn } from "cn"

import { layoutParts } from "@inventory/ui/components/LayoutParts.data"

// ui-sdk's Scroll Area: the browser scrolls the viewport, and each scrollbar shows under `data-visible` (by `type`,
// "hover" by default). Children go inside the content part, never beside the scrollbars. A mounted horizontal
// scrollbar lets the content grow as wide as it needs instead of wrapping, so `scrollbars` chooses which are mounted.

function ScrollAreaScrollbar({
  className,
  orientation = "vertical",
  ...props
}: Omit<React.ComponentProps<typeof ScrollAreaScrollbarPart>, "className" | "children"> & {
  readonly className?: string
}) {
  return (
    <ScrollAreaScrollbarPart
      orientation={orientation}
      className={cn(
        layoutParts.ScrollAreaScrollbar.className,
        orientation === "vertical" && "h-full w-2.5 border-l border-l-transparent",
        orientation === "horizontal" && "h-2.5 flex-col border-t border-t-transparent",
        className
      )}
      {...props}
    >
      <ScrollAreaThumbPart className="relative flex-1 rounded-full bg-border" />
    </ScrollAreaScrollbarPart>
  )
}

function ScrollArea({
  className,
  children,
  scrollbars = "vertical",
  scrollbarClassName = "",
  ...props
}: Omit<React.ComponentProps<typeof ScrollAreaPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly scrollbars?: "vertical" | "horizontal" | "both"
  readonly scrollbarClassName?: string
}) {
  return (
    <ScrollAreaPart className={cn(layoutParts.ScrollArea.className, className)} {...props}>
      <ScrollAreaViewportPart className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1">
        <ScrollAreaContentPart>{children}</ScrollAreaContentPart>
      </ScrollAreaViewportPart>
      {scrollbars !== "horizontal" && <ScrollAreaScrollbar orientation="vertical" className={scrollbarClassName} />}
      {scrollbars !== "vertical" && <ScrollAreaScrollbar orientation="horizontal" className={scrollbarClassName} />}
      {scrollbars === "both" && <ScrollAreaCornerPart />}
    </ScrollAreaPart>
  )
}

export {
  /**
   * Scroll content within a bounded viewport.
   *
   * @category constructors
   */
  ScrollArea,
  /**
   * Drag the scroll thumb along the chosen axis of its viewport.
   *
   * @category constructors
   */
  ScrollAreaScrollbar
}
