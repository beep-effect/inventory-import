import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { feedbackParts } from "@inventory/ui/FeedbackParts.data"
import { kitChoices } from "@inventory/ui/KitChoices.data"

const alertVariants = cva(feedbackParts.AlertSurface.className, {
  variants: {
    variant: kitChoices.alertVariant.bind({
      default: "bg-card text-card-foreground",
      destructive: "bg-card text-destructive *:data-[slot=alert-description]:text-destructive/90 [&>svg]:text-current"
    })
  },
  defaultVariants: {
    variant: kitChoices.alertVariant.initial
  }
})

function Alert({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-title" className={cn(feedbackParts.AlertTitle.className, className)} {...props} />
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="alert-description" className={cn(feedbackParts.AlertDescription.className, className)} {...props} />
  )
}

export {
  /**
   * Read an important message announced by assistive technology when it appears.
   *
   * @category constructors
   */
  Alert,
  /**
   * Identify the alert from a short heading above its explanation.
   *
   * @category constructors
   */
  AlertTitle,
  /**
   * Read the explanation or next action underneath the alert title.
   *
   * @category constructors
   */
  AlertDescription
}
