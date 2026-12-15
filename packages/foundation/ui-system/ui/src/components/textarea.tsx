import { Textarea as TextareaPart } from "@ui-sdk/react/textarea"
import { cn } from "cn"

import { controlParts } from "@inventory/ui/components/ControlParts.data"

type TextareaProps = Omit<React.ComponentProps<typeof TextareaPart>, "className"> & {
  readonly className?: string | undefined
}

// ui-sdk's Textarea: a native `textarea` wired to its Field, with Input's change reasons. `onSubmit` is its
// submit-shortcut callback `(value, details)`, not the form event. `field-sizing-content` grows it, so `autoResize`
// stays unset. `data-slot="textarea"` is the part's own.
function Textarea({ className, ...props }: TextareaProps) {
  return <TextareaPart className={cn(controlParts.Textarea.className, className)} {...props} />
}

export {
  /**
   * Enter and edit text across multiple lines.
   *
   * @category constructors
   */
  Textarea
}
