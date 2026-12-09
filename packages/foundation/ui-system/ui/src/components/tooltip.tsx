import {
  Tooltip as TooltipPart,
  TooltipArrow as TooltipArrowPart,
  TooltipContent as TooltipContentPart,
  TooltipTrigger as TooltipTriggerPart
} from "@ui-sdk/react/tooltip"
import { cn } from "cn"

// ui-sdk's Tooltip: no provider. Tooltips group on their own (the next one within 400 ms opens at once, with
// `data-instant`, and skips its animation), and the delay is set here once: 0 ms, as the sidebar's provider gave every
// workspace screen. A tooltip that wants a delay passes `delay`. The content is in the page from the start, hidden,
// so it names or describes its trigger before focus reaches it; the trigger gets no state attributes.

function Tooltip({ delay = 0, ...props }: React.ComponentProps<typeof TooltipPart>) {
  return <TooltipPart delay={delay} {...props} />
}

function TooltipTrigger({ ...props }: React.ComponentProps<typeof TooltipTriggerPart>) {
  return <TooltipTriggerPart {...props} />
}

function TooltipArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TooltipArrowPart>, "className"> & { readonly className?: string }) {
  return <TooltipArrowPart className={cn("size-2.5 rotate-45 rounded-[2px] bg-foreground", className)} {...props} />
}

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: Omit<React.ComponentProps<typeof TooltipContentPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <TooltipContentPart
      sideOffset={sideOffset}
      className={cn(
        "w-fit origin-(--transform-origin) rounded-md bg-foreground px-3 py-1.5 text-xs text-balance text-background transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {children}
      <TooltipArrow />
    </TooltipContentPart>
  )
}

export {
  /**
   * Associate a trigger with the short hint it opens; it opens at once unless `delay` says otherwise.
   *
   * @category constructors
   */
  Tooltip,
  /**
   * Reveal a hint by focusing or hovering over the trigger.
   *
   * @category constructors
   */
  TooltipTrigger,
  /**
   * Read the floating hint next to its trigger, outside the surrounding layout.
   *
   * @category constructors
   */
  TooltipContent,
  /**
   * See which control the hint belongs to; `TooltipContent` already draws one.
   *
   * @category constructors
   */
  TooltipArrow
}
