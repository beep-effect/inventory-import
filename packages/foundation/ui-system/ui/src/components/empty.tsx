import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { feedbackParts } from "@inventory/ui/FeedbackParts.data"
import { kitChoices } from "@inventory/ui/KitChoices.data"

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty" className={cn(feedbackParts.Empty.className, className)} {...props} />
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-header" className={cn(feedbackParts.EmptyHeader.className, className)} {...props} />
}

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

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-title" className={cn(feedbackParts.EmptyTitle.className, className)} {...props} />
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="empty-description" className={cn(feedbackParts.EmptyDescription.className, className)} {...props} />
  )
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-content" className={cn(feedbackParts.EmptyContent.className, className)} {...props} />
}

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
