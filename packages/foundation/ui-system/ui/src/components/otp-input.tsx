/**
 * Renders a one-time code as individual character slots over one real input. Each slot shows its character and
 * marks itself active, and the empty active slot draws a blinking caret, so the slots behave as one input.
 *
 * @packageDocumentation
 */

"use client"

import {
  OTPInputGroup as OTPInputGroupPart,
  OTPInput as OTPInputPart,
  OTPInputSeparator as OTPInputSeparatorPart,
  OTPInputSlot as OTPInputSlotPart
} from "@ui-sdk/react/otp-input"
import { cn } from "cn"
import { MinusIcon } from "lucide-react"
import type * as React from "react"

import { controlParts } from "@inventory/ui/ControlParts.data"

// ui-sdk's OTP Input: the root holds one native input (`id`, `autoFocus` and the field's `aria-*` go to it) and the
// slots show its characters. A slot writes `data-active` where typing goes and `data-fake-caret` while that slot is
// empty; `aria-invalid` sits on the input, so the root colours the slots from it. Each part writes its own
// `data-slot` (`otp-input`, `otp-input-group`, `otp-input-slot`, `otp-input-separator`).

function OTPInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof OTPInputPart>, "className"> & { readonly className?: string }) {
  return <OTPInputPart className={cn(controlParts.OTPInput.className, className)} {...props} />
}

function OTPInputGroup({
  className,
  ...props
}: Omit<React.ComponentProps<typeof OTPInputGroupPart>, "className"> & { readonly className?: string }) {
  return <OTPInputGroupPart className={cn(controlParts.OTPInputGroup.className, className)} {...props} />
}

function OTPInputSlot({
  className,
  ...props
}: Omit<React.ComponentProps<typeof OTPInputSlotPart>, "className"> & { readonly className?: string }) {
  return <OTPInputSlotPart className={cn(controlParts.OTPInputSlot.className, className)} {...props} />
}

function OTPInputSeparator({
  children,
  ...props
}: Omit<React.ComponentProps<typeof OTPInputSeparatorPart>, "children"> & { readonly children?: React.ReactNode }) {
  return <OTPInputSeparatorPart {...props}>{children ?? <MinusIcon aria-hidden="true" />}</OTPInputSeparatorPart>
}

export {
  /**
   * Enter a one-time code using a sequence of character slots; `onValueCommit` runs once every slot is filled.
   *
   * @category constructors
   */
  OTPInput,
  /**
   * Read adjacent code slots together as a group.
   *
   * @category constructors
   */
  OTPInputGroup,
  /**
   * Distinguish adjacent groups of code characters.
   *
   * @category constructors
   */
  OTPInputSeparator,
  /**
   * See the character and focus state at one position in the code.
   *
   * @category constructors
   */
  OTPInputSlot
}
