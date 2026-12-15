import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import { cn } from "cn"

import { layoutParts } from "@inventory/ui/components/LayoutParts.data"

// One `div` holding its width-to-height ratio with CSS `aspect-ratio` (ui-sdk has no aspect-ratio part). It is
// `relative`, so a child laid out with `absolute inset-0` fills it as it did inside Radix's padding box.
function AspectRatio({
  ratio = 1,
  className,
  style,
  render,
  ...props
}: React.ComponentProps<"div"> & {
  readonly ratio?: number
  readonly render?: RenderProp
}) {
  return renderElement(
    "div",
    {
      "data-slot": "aspect-ratio",
      className: cn(layoutParts.AspectRatio.className, className),
      style: { aspectRatio: ratio, ...style },
      ...props
    },
    render
  )
}

export {
  /**
   * View content in a frame that keeps the specified width-to-height ratio as the page resizes.
   *
   * @category constructors
   */
  AspectRatio
}
