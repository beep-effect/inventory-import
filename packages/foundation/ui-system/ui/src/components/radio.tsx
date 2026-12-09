import {
  Radio as RadioPart,
  RadioGroup as RadioGroupPart,
  RadioIndicator as RadioIndicatorPart
} from "@ui-sdk/react/radio"
import { cn } from "cn"
import { CircleIcon } from "lucide-react"
import type * as React from "react"

// ui-sdk's Radio: one tab stop for the group, arrow keys between radios, and a hidden native radio for the form. The
// group's value is `null` while nothing is checked. Each part writes its own `data-slot` (`radio-group`, `radio`,
// `radio-indicator`) and `data-checked`/`data-unchecked`.

function RadioGroup<T extends string = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof RadioGroupPart<T>>, "className"> & { readonly className?: string }) {
  return <RadioGroupPart<T> className={cn("grid gap-3", className)} {...props} />
}

function RadioIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof RadioIndicatorPart>, "className"> & { readonly className?: string }) {
  return <RadioIndicatorPart className={cn("relative flex items-center justify-center", className)} {...props} />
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
    <RadioPart
      className={cn(
        "aspect-square size-4 shrink-0 rounded-full border border-input text-primary shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    >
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
