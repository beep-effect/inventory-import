import { Input as InputPart } from "@ui-sdk/react/input"
import { cn } from "cn"

import { controlParts } from "@inventory/ui/components/ControlParts.data"

type InputProps = Omit<React.ComponentProps<typeof InputPart>, "className"> & {
  readonly className?: string | undefined
}

// ui-sdk's Input: a native `input` wired to the Field it sits in (name, `aria-invalid`, label and description), with
// change reasons on `onValueChange`; native `onChange` still fires. `value` is a string. `data-slot="input"` is the
// part's own.
function Input({ className, ...props }: InputProps) {
  return <InputPart className={cn(controlParts.Input.className, className)} {...props} />
}

export {
  /**
   * Enter a value into a single-line form control.
   *
   * @category constructors
   */
  Input
}
