import { Switch as SwitchPart, SwitchThumb as SwitchThumbPart } from "@ui-sdk/react/switch"
import { cn } from "cn"
import type * as React from "react"

// ui-sdk's Switch: a button with the `switch` role and a hidden native checkbox for the form. The switch and its thumb
// write `data-checked`/`data-unchecked` and their own `data-slot` (`switch`, `switch-thumb`); `data-size` is ours.

function SwitchThumb({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SwitchThumbPart>, "className"> & { readonly className?: string }) {
  return (
    <SwitchThumbPart
      className={cn(
        "pointer-events-none block rounded-full bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-checked:translate-x-[calc(100%-2px)] data-unchecked:translate-x-0 dark:data-checked:bg-primary-foreground dark:data-unchecked:bg-foreground",
        className
      )}
      {...props}
    />
  )
}

function Switch({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof SwitchPart>, "className" | "children"> & {
  readonly className?: string
  readonly size?: "sm" | "default"
}) {
  return (
    <SwitchPart
      data-size={size}
      className={cn(
        "peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent shadow-xs transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 data-[size=default]:h-[1.15rem] data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-unchecked:bg-input dark:data-unchecked:bg-input/80",
        className
      )}
      {...props}
    >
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
