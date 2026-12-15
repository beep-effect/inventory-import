import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { feedbackParts } from "@inventory/ui/FeedbackParts.data"
import { kitChoices } from "@inventory/ui/KitChoices.data"

const markerVariants = cva(feedbackParts.MarkerSurface.className, {
  variants: {
    variant: kitChoices.markerVariant.bind({
      default: "",
      separator:
        "before:mr-1 before:h-px before:min-w-0 before:flex-1 before:bg-border after:ml-1 after:h-px after:min-w-0 after:flex-1 after:bg-border",
      border: "border-b border-border pb-2"
    })
  }
})

function Marker({
  className,
  variant = kitChoices.markerVariant.initial,
  render,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof markerVariants> & {
    readonly render?: RenderProp
  }) {
  return renderElement(
    "div",
    { "data-slot": "marker", "data-variant": variant, className: cn(markerVariants({ variant, className })), ...props },
    render
  )
}

function MarkerIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="marker-icon"
      aria-hidden={feedbackParts.MarkerIcon.hidden}
      className={cn(feedbackParts.MarkerIcon.className, className)}
      {...props}
    />
  )
}

function MarkerContent({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="marker-content" className={cn(feedbackParts.MarkerContent.className, className)} {...props} />
}

export {
  /**
   * Identify a point or boundary in a sequence by its icon and text.
   *
   * @category constructors
   */
  Marker,
  /**
   * See the symbol identifying a marker.
   *
   * @category constructors
   */
  MarkerIcon,
  /**
   * Read the label accompanying a marker symbol.
   *
   * @category constructors
   */
  MarkerContent,
  /**
   * Choose CSS classes for a plain, bordered or separator-style marker.
   *
   * @category converting
   */
  markerVariants
}
