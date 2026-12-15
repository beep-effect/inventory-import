"use client"

import {
  CheckboxGroup as CheckboxGroupPart,
  CheckboxIndicator as CheckboxIndicatorPart,
  Checkbox as CheckboxPart
} from "@ui-sdk/react/checkbox"
import { cn } from "cn"
import { CheckIcon, MinusIcon } from "lucide-react"
import type * as React from "react"

import { controlParts } from "@inventory/ui/ControlParts.data"

// ui-sdk's Checkbox: a button with the `checkbox` role and a hidden native checkbox for the form. The parts write
// `data-checked`, `data-unchecked` and `data-indeterminate` themselves, and their own `data-slot`.

function CheckboxIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CheckboxIndicatorPart>, "className"> & { readonly className?: string }) {
  return <CheckboxIndicatorPart className={cn(controlParts.CheckboxIndicator.className, className)} {...props} />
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
    <CheckboxPart className={cn(controlParts.Checkbox.className, className)} {...props}>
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
  return <CheckboxGroupPart<T> className={cn(controlParts.CheckboxGroup.className, className)} {...props} />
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
