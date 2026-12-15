import { Button as ButtonPart } from "@ui-sdk/react/button"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"

// Local change: `aria-disabled` looks like `disabled` but keeps the button in the tab order and under the pointer, so
// a toolbar's Undo with nothing to undo can still say so in its tooltip.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: kitChoices.buttonVariant.bind({
        default: "bg-brand text-brand-foreground hover:bg-brand/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          // `aria-current` draws the page a link points at as selected: a link cannot carry `aria-pressed`.
          "hover:bg-accent hover:text-accent-foreground aria-pressed:bg-muted aria-[current=page]:bg-muted dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
        // The second choice beside a recommended one ("Leave out"): present, never louder than the data.
        quiet:
          "font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-pressed:bg-muted aria-pressed:text-foreground",
        // A few words that open an explanation ("Why?", "row 56").
        hint: "font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline",
        // A fact that needs the person before the import can go ahead ("1 column to match").
        attention: "rounded-full bg-warning font-medium text-warning-foreground hover:bg-warning/80"
      }),
      size: kitChoices.buttonSize.bind({
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
        // Local additions: 44px targets for a phone.
        touch: "h-11 px-4 has-[>svg]:px-3",
        "icon-touch": "size-11",
        // Local addition: a button in a table row (a group's toggle in @inventory/data-table), 28px tall, tight at its
        // start: `sm` with its padding taken in.
        row: "h-7 gap-1.5 rounded-md px-1 has-[>svg]:px-2.5"
      }),
      // Local addition, laid over the variant: `placeholder` is a field that shows what to pick, not a value yet
      // ("Pick a date"); `field` is an outline button that opens a list of choices and keeps its background while open;
      // `handle` is a drag handle shown only while its row (`group/reorder`) is hovered, it is focused or dragged.
      look: kitChoices.buttonLook.bind({
        default: "",
        placeholder: "text-muted-foreground",
        field: "hover:bg-muted/50 aria-expanded:bg-background dark:aria-expanded:bg-input/30",
        handle: "opacity-0 group-hover/reorder:opacity-100 focus-visible:opacity-100 data-dragging:opacity-100"
      })
    },
    defaultVariants: {
      variant: kitChoices.buttonVariant.initial,
      size: kitChoices.buttonSize.initial,
      look: kitChoices.buttonLook.initial
    }
  }
)

// `type` and `disabled` take an explicit `undefined` (callers forward optional props under
// `exactOptionalPropertyTypes`), and `onClick` takes the event alone, so a wrapper may call it with the event it was
// given. The event's element is `HTMLElement`, since `render` may make the button a link.
type ButtonProps = Omit<React.ComponentProps<typeof ButtonPart>, "className" | "disabled" | "type" | "onClick"> &
  VariantProps<typeof buttonVariants> & {
    readonly className?: string
    readonly disabled?: boolean | undefined
    readonly type?: "button" | "reset" | "submit" | undefined
    readonly onClick?: (event: React.MouseEvent<HTMLElement>) => unknown
  }

// ui-sdk's Button: a native `button`, or the element `render` gives (a link), that stays pending while a returned
// Promise runs. `data-slot="button"` is the part's own; `data-variant` and `data-size` are ours.
function Button({
  className,
  variant = "default",
  size = "default",
  look = "default",
  disabled = false,
  type,
  ...props
}: ButtonProps) {
  return (
    <ButtonPart
      disabled={disabled}
      type={type ?? "button"}
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, look, className }))}
      {...props}
    />
  )
}

export {
  /**
   * Invoke an action with a styled button, or give a link or another element its look and behaviour through `render`.
   *
   * @category constructors
   */
  Button,
  /**
   * Choose CSS classes for the size and visual treatment of a button.
   *
   * @category converting
   */
  buttonVariants
}
