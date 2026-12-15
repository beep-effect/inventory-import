import {
  RadioGroup as RadioGroupPart,
  RadioIndicator as RadioIndicatorPart,
  Radio as RadioPart
} from "@ui-sdk/react/radio"
import { cn } from "cn"
import { CircleIcon } from "lucide-react"
import type * as React from "react"

import { controlParts } from "@inventory/ui/ControlParts.data"

// ui-sdk's Radio: one tab stop for the group, arrow keys between radios, and a hidden native radio for the form. The
// group's value is `null` while nothing is checked. Each part writes its own `data-slot` (`radio-group`, `radio`,
// `radio-indicator`) and `data-checked`/`data-unchecked`.

function RadioGroup<T extends string = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof RadioGroupPart<T>>, "className"> & { readonly className?: string }) {
  return <RadioGroupPart<T> className={cn(controlParts.RadioGroup.className, className)} {...props} />
}

function RadioIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof RadioIndicatorPart>, "className"> & { readonly className?: string }) {
  return <RadioIndicatorPart className={cn(controlParts.RadioIndicator.className, className)} {...props} />
}

function Radio({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof RadioPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <RadioPart className={cn(controlParts.Radio.className, className)} {...props}>
      {children ?? (
        <RadioIndicator>
          <CircleIcon
            className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 fill-primary"
            aria-hidden="true"
          />
        </RadioIndicator>
      )}
    </RadioPart>
  )
}

export {
  /**
   * Choose a value and see the indicator for the checked option; it sits inside a `RadioGroup`.
   *
   * @category constructors
   */
  Radio,
  /**
   * Select one value from a set of mutually exclusive choices; `null` while none is checked.
   *
   * @category constructors
   */
  RadioGroup,
  /**
   * See the dot inside the checked radio.
   *
   * @category constructors
   */
  RadioIndicator
}
