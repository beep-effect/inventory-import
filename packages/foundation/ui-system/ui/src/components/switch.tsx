import { Switch as SwitchPart, SwitchThumb as SwitchThumbPart } from "@ui-sdk/react/switch"
import { cn } from "cn"
import type * as React from "react"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { styledPart } from "@inventory/ui/StyledPart.rules"
import { controlParts } from "@inventory/ui/components/ControlParts.data"

// ui-sdk's Switch: a button with the `switch` role and a hidden native checkbox for the form. The switch and its thumb
// write `data-checked`/`data-unchecked` and their own `data-slot` (`switch`, `switch-thumb`); `data-size` is ours.

const SwitchThumb = styledPart(SwitchThumbPart)(controlParts.SwitchThumb)

function Switch({
  className,
  size = kitChoices.switchSize.initial,
  ...props
}: Omit<React.ComponentProps<typeof SwitchPart>, "className" | "children"> & {
  readonly className?: string
  readonly size?: "sm" | "default"
}) {
  return (
    <SwitchPart data-size={size} className={cn(controlParts.Switch.className, className)} {...props}>
      <SwitchThumb />
    </SwitchPart>
  )
}

export {
  /**
   * Toggle a setting and see the thumb move with its checked state.
   *
   * @category constructors
   */
  Switch,
  /**
   * See the thumb that slides as the switch turns on or off; `Switch` already draws one.
   *
   * @category constructors
   */
  SwitchThumb
}
