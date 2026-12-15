import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { styledPart } from "@inventory/ui/StyledPart.rules"
import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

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

const AlertTitle = styledPart("div")({ ...feedbackParts.AlertTitle, attributes: { "data-slot": "alert-title" } })

const AlertDescription = styledPart("div")({
  ...feedbackParts.AlertDescription,
  attributes: { "data-slot": "alert-description" }
})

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
