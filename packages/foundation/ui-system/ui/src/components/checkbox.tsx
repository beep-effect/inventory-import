"use client"

import {
  Checkbox as CheckboxPart,
  CheckboxGroup as CheckboxGroupPart,
  CheckboxIndicator as CheckboxIndicatorPart
} from "@ui-sdk/react/checkbox"
import { cn } from "cn"
import { CheckIcon, MinusIcon } from "lucide-react"
import type * as React from "react"

// ui-sdk's Checkbox: a button with the `checkbox` role and a hidden native checkbox for the form. The parts write
// `data-checked`, `data-unchecked` and `data-indeterminate` themselves, and their own `data-slot`.

function CheckboxIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CheckboxIndicatorPart>, "className"> & { readonly className?: string }) {
  return (
    <CheckboxIndicatorPart
      className={cn("grid place-content-center text-current transition-none", className)}
      {...props}
    />
  )
}

function Checkbox({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof CheckboxPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <CheckboxPart
      className={cn(
        "peer size-4 shrink-0 rounded-[4px] border border-input shadow-xs transition-shadow outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50 data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:bg-input/30 dark:aria-invalid:ring-destructive/40 dark:data-checked:bg-primary dark:data-indeterminate:bg-primary",
        className
      )}
      {...props}
    >
      {children ?? (
        <CheckboxIndicator>
          {(state) =>
            state.indeterminate ? (
              <MinusIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <CheckIcon className="size-3.5" aria-hidden="true" />
            )
          }
        </CheckboxIndicator>
      )}
    </CheckboxPart>
  )
}

function CheckboxGroup<T extends string = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CheckboxGroupPart<T>>, "className"> & { readonly className?: string }) {
  return <CheckboxGroupPart<T> className={cn("grid gap-3", className)} {...props} />
}

export {
  /**
   * Check or clear an option and see its selected state; a partly checked one shows a dash.
   *
   * @category constructors
   */
  Checkbox,
  /**
   * Check several options that share one list of values.
   *
   * @category constructors
   */
  CheckboxGroup,
  /**
   * See the check inside a checkbox while it is checked or partly checked.
   *
   * @category constructors
   */
  CheckboxIndicator
}
