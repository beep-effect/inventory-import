/**
 * The region's own part: an icon button of the table's toolbar.
 * `ReviewRegion.component.tsx` draws it; nothing here is exported from the package.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

/**
 * An icon button in the table's toolbar: the icon alone, its words in a tooltip and for a screen reader. `disabled`
 * keeps it in the tab order (`aria-disabled`) so its tooltip can still say why nothing happens.
 */
export function ToolButton({
  label,
  tip = label,
  narrow,
  disabled,
  variant = "ghost",
  onClick,
  children,
  ...rest
}: Omit<React.ComponentProps<typeof Button>, "variant" | "size"> & {
  readonly label: string
  /** The tooltip, when it says more than the label (a shortcut, the step it would undo). */
  readonly tip?: string
  readonly narrow: boolean
  readonly variant?: "ghost" | "attention"
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={variant}
          size={narrow ? "icon-touch" : "icon-sm"}
          aria-label={label}
          aria-disabled={disabled === true ? true : undefined}
          onClick={(event) => {
            if (disabled !== true) onClick?.(event)
          }}
          {...rest}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}
