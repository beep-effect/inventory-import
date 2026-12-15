import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { styledPart } from "@inventory/ui/StyledPart.rules"
import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

const Empty = styledPart("div")({ ...feedbackParts.Empty, attributes: { "data-slot": "empty" } })

const EmptyHeader = styledPart("div")({ ...feedbackParts.EmptyHeader, attributes: { "data-slot": "empty-header" } })

const emptyMediaVariants = cva(feedbackParts.EmptyMediaSurface.className, {
  variants: {
    variant: kitChoices.emptyMediaVariant.bind({
      default: "bg-transparent",
      icon: "flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground [&_svg:not([class*='size-'])]:size-6"
    })
  },
  defaultVariants: {
    variant: kitChoices.emptyMediaVariant.initial
  }
})

function EmptyMedia({
  className,
  variant = kitChoices.emptyMediaVariant.initial,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

const EmptyTitle = styledPart("div")({ ...feedbackParts.EmptyTitle, attributes: { "data-slot": "empty-title" } })

const EmptyDescription = styledPart("div")({
  ...feedbackParts.EmptyDescription,
  attributes: { "data-slot": "empty-description" }
})

const EmptyContent = styledPart("div")({ ...feedbackParts.EmptyContent, attributes: { "data-slot": "empty-content" } })

export {
  /**
   * Learn why a view is empty and find an action to take next.
   *
   * @category constructors
   */
  Empty,
  /**
   * Find the heading and explanation for an empty view.
   *
   * @category constructors
   */
  EmptyHeader,
  /**
   * Identify what is missing from the empty view.
   *
   * @category constructors
   */
  EmptyTitle,
  /**
   * Read why content is absent or how to add it.
   *
   * @category constructors
   */
  EmptyDescription,
  /**
   * Find actions or supporting content beneath the empty-state explanation.
   *
   * @category constructors
   */
  EmptyContent,
  /**
   * See an icon or illustration associated with the empty state.
   *
   * @category constructors
   */
  EmptyMedia
}
