/**
 * Renders an icon button in the review table toolbar.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

/**
 * What a toolbar button is given: a button's own props, its label and tooltip, and whether the page is narrow.
 *
 * @category models
 */
export type ToolButtonProps = Omit<React.ComponentProps<typeof Button>, "variant" | "size" | "children"> & {
  readonly label: string
  /** The icon. */
  readonly children?: React.ReactNode
  /** The tooltip, when it says more than the label (a shortcut, the step it would undo). */
  readonly tip?: string
  readonly narrow: boolean
  // literal-case: the installed button's own variant words
  readonly variant?: "ghost" | "attention"
}

/**
 * An icon button in the table's toolbar: the icon alone, its words in a tooltip and for a screen reader. `disabled`
 * keeps it in the tab order (`aria-disabled`) so its tooltip can still say why nothing happens.
 *
 * @category constructors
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
}: ToolButtonProps) {
  return (
    // A tip that repeats the button's name names it; one that says more describes it.
    <Tooltip type={tip === label ? "label" : "description"}>
      <TooltipTrigger
        render={
          <Button
            variant={variant}
            size={narrow ? "icon-touch" : "icon-sm"}
            aria-label={label}
            aria-disabled={disabled === true ? true : undefined}
            onClick={(event) => {
              if (disabled !== true) onClick?.(event)
            }}
            {...rest}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}
