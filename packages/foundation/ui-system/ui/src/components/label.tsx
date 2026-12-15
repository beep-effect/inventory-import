import { Label as LabelPart } from "@ui-sdk/react/label"
import { cn } from "cn"

// ui-sdk's Label: a native `label` that also names and reaches controls a native label cannot (a radio group, a
// slider). It writes `data-slot="label"` itself and keeps a double click from selecting its text.
function Label({
  className,
  ...props
}: Omit<React.ComponentProps<typeof LabelPart>, "className"> & { readonly className?: string }) {
  return (
    <LabelPart
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Identify a form control by its label and focus the associated control when the label is clicked.
   *
   * @category constructors
   */
  Label
}
