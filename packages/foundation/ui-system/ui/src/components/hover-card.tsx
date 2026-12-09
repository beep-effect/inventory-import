import {
  HoverCard as HoverCardPart,
  HoverCardArrow as HoverCardArrowPart,
  HoverCardContent as HoverCardContentPart,
  HoverCardTrigger as HoverCardTriggerPart
} from "@ui-sdk/react/hover-card"
import { cn } from "cn"

// ui-sdk's Hover Card: a preview that opens when the pointer rests on its trigger or keyboard focus stays on it
// (`delay`, 600 ms by default; `closeDelay`, 300 ms). The trigger is a link (an `a`, so give it an `href`); anything
// else is given through `render`, and it must be focusable to open for keyboard users. The content opens in the
// browser's top layer in place (no portal), and the layer strips the browser's popover box, so these classes draw it.

function HoverCard({ ...props }: React.ComponentProps<typeof HoverCardPart>) {
  return <HoverCardPart {...props} />
}

function HoverCardTrigger({ ...props }: React.ComponentProps<typeof HoverCardTriggerPart>) {
  return <HoverCardTriggerPart {...props} />
}

function HoverCardContent({
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: Omit<React.ComponentProps<typeof HoverCardContentPart>, "className"> & { readonly className?: string }) {
  return (
    <HoverCardContentPart
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "w-64 origin-(--transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

// The card places the arrow on the edge that faces its trigger and writes that side on it; the square is turned so
// its two bordered edges face outward.
function HoverCardArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof HoverCardArrowPart>, "className"> & { readonly className?: string }) {
  return (
    <HoverCardArrowPart
      className={cn(
        "size-2.5 rotate-45 border-border bg-popover side-bottom:border-t side-bottom:border-l side-left:border-t side-left:border-r side-right:border-b side-right:border-l side-top:border-r side-top:border-b",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Preview additional information about an item without leaving the page.
   *
   * @category constructors
   */
  HoverCard,
  /**
   * See which item the preview belongs to.
   *
   * @category constructors
   */
  HoverCardArrow,
  /**
   * Reveal the preview by hovering over or focusing its trigger.
   *
   * @category constructors
   */
  HoverCardTrigger,
  /**
   * Read the preview positioned beside the item it describes.
   *
   * @category constructors
   */
  HoverCardContent
}
