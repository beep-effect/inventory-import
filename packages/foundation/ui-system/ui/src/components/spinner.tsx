import { cn } from "cn"
import { Loader2Icon } from "lucide-react"

import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon
      role="status"
      aria-label={feedbackParts.Spinner.label}
      className={cn(feedbackParts.Spinner.className, className)}
      {...props}
    />
  )
}

export {
  /**
   * Recognize work in progress from the animated loading status.
   *
   * @category constructors
   */
  Spinner
}
