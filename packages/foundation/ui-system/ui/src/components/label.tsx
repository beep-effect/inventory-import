import { Label as LabelPart } from "@ui-sdk/react/label"
import { cn } from "cn"

import { controlParts } from "@inventory/ui/ControlParts.data"

// ui-sdk's Label: a native `label` that also names and reaches controls a native label cannot (a radio group, a
// slider). It writes `data-slot="label"` itself and keeps a double click from selecting its text.
function Label({
  className,
  ...props
}: Omit<React.ComponentProps<typeof LabelPart>, "className"> & { readonly className?: string }) {
  return <LabelPart className={cn(controlParts.Label.className, className)} {...props} />
}

export {
  /**
   * Identify a form control by its label and focus the associated control when the label is clicked.
   *
   * @category constructors
   */
  Label
}
