import {
  ProgressIndicator as ProgressIndicatorPart,
  Progress as ProgressPart,
  ProgressTrack as ProgressTrackPart
} from "@ui-sdk/react/progress"
import { cn } from "cn"

import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

// ui-sdk's Progress: the root is the progressbar, the track carries the bar's look, and the indicator sets its own
// width inline as a percentage of the track. `value={null}` is indeterminate: the indicator then has no width, so a
// third of the bar slides across (`--animate-progress-slide`) rather than reading as 0 %.
function Progress({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ProgressPart>, "className" | "children"> & { readonly className?: string }) {
  return (
    <ProgressPart className={cn(feedbackParts.Progress.className, className)} {...props}>
      <ProgressTrackPart className="relative size-full overflow-hidden rounded-full bg-primary/20">
        <ProgressIndicatorPart className="h-full bg-primary transition-[width] motion-reduce:transition-none data-indeterminate:w-1/3 data-indeterminate:animate-progress-slide motion-reduce:data-indeterminate:animate-none" />
      </ProgressTrackPart>
    </ProgressPart>
  )
}

export {
  /**
   * See how much of a task has finished as the filled portion advances from zero to one hundred percent.
   *
   * @category constructors
   */
  Progress
}
