import {
  TooltipArrow as TooltipArrowPart,
  TooltipContent as TooltipContentPart,
  Tooltip as TooltipPart,
  TooltipTrigger as TooltipTriggerPart
} from "@ui-sdk/react/tooltip"
import { cn } from "cn"

import { nativeParts } from "@inventory/ui/NativeParts.data"
import { popupParts } from "@inventory/ui/PopupParts.data"

const TooltipHost = nativeParts.Tooltip.bind({ Tooltip: TooltipPart })
const TooltipTriggerHost = nativeParts.TooltipTrigger.bind({ TooltipTrigger: TooltipTriggerPart })

// ui-sdk's Tooltip: no provider. Tooltips group on their own (the next one within 400 ms opens at once, with
// `data-instant`, and skips its animation), and the delay is set here once: 0 ms, as the sidebar's provider gave every
// workspace screen. A tooltip that wants a delay passes `delay`. The content is in the page from the start, hidden,
// so it names or describes its trigger before focus reaches it; the trigger gets no state attributes.

function Tooltip({ delay = 0, ...props }: React.ComponentProps<typeof TooltipPart>) {
  return <TooltipHost delay={delay} {...props} />
}

function TooltipTrigger({ ...props }: React.ComponentProps<typeof TooltipTriggerPart>) {
  return <TooltipTriggerHost {...props} />
}

function TooltipArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TooltipArrowPart>, "className"> & { readonly className?: string }) {
  return <TooltipArrowPart className={cn(popupParts.TooltipArrow.className, className)} {...props} />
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
      className={cn(popupParts.TooltipContent.className, className)}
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
