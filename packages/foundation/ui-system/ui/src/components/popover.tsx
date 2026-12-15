import {
  PopoverArrow as PopoverArrowPart,
  PopoverClose as PopoverClosePart,
  PopoverContent as PopoverContentPart,
  PopoverDescription as PopoverDescriptionPart,
  Popover as PopoverPart,
  PopoverTitle as PopoverTitlePart,
  PopoverTrigger as PopoverTriggerPart
} from "@ui-sdk/react/popover"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"

// ui-sdk's Popover: the content opens in the browser's top layer, in place in the tree (no portal), placed against
// its trigger or against `anchor` (an element, a selector, a point). The layer strips the browser's popover box, so
// the border, padding and background come from these classes. The content grows from `--transform-origin`.

function Popover({ ...props }: React.ComponentProps<typeof PopoverPart>) {
  return <PopoverPart {...props} />
}

function PopoverTrigger({ ...props }: React.ComponentProps<typeof PopoverTriggerPart>) {
  return <PopoverTriggerPart {...props} />
}

// Local additions. `variant`: `cell` is square, laid over a table cell it edits; `note` is a few words of text;
// `alert` says what is wrong in red. `size`: `flush` holds a calendar or a list edge to edge; `tight` is a small note;
// `tight-stack` a small note of several parts; `stack` a filter's parts; `menu` the table's Filter, Sort and Group
// panels, a little closer than `stack`.
const popoverContentVariants = cva(
  "w-72 origin-(--transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
  {
    variants: {
      variant: kitChoices.popoverContentVariant.bind({
        default: "",
        cell: "rounded-none",
        note: "text-sm",
        alert: "text-sm text-destructive"
      }),
      size: kitChoices.popoverContentSize.bind({
        default: "",
        flush: "p-0",
        tight: "p-2",
        "tight-stack": "gap-2 p-2",
        stack: "gap-4",
        menu: "gap-3.5"
      })
    },
    defaultVariants: { variant: kitChoices.popoverContentVariant.initial, size: kitChoices.popoverContentSize.initial }
  }
)

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  variant = "default",
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof PopoverContentPart>, "className"> &
  VariantProps<typeof popoverContentVariants> & { readonly className?: string }) {
  return (
    <PopoverContentPart
      align={align}
      sideOffset={sideOffset}
      className={cn(popoverContentVariants({ variant, size }), className)}
      {...props}
    />
  )
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="popover-header" className={cn("flex flex-col gap-1 text-sm", className)} {...props} />
}

function PopoverTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverTitlePart>, "className"> & { readonly className?: string }) {
  return <PopoverTitlePart className={cn("font-medium", className)} {...props} />
}

function PopoverDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverDescriptionPart>, "className"> & { readonly className?: string }) {
  return <PopoverDescriptionPart className={cn("text-muted-foreground", className)} {...props} />
}

// Local additions: a pointer to the trigger, and a close control for a popover that holds a decision. The popover
// places the arrow on the edge that faces the trigger and writes that side on it; the square is turned so its two
// bordered edges face outward.
function PopoverArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverArrowPart>, "className"> & { readonly className?: string }) {
  return (
    <PopoverArrowPart
      className={cn(
        "size-2.5 rotate-45 border-border bg-popover side-bottom:border-t side-bottom:border-l side-left:border-t side-left:border-r side-right:border-b side-right:border-l side-top:border-r side-top:border-b",
        className
      )}
      {...props}
    />
  )
}

function PopoverClose({ ...props }: React.ComponentProps<typeof PopoverClosePart>) {
  return <PopoverClosePart {...props} />
}

export {
  /**
   * See which element the floating panel refers to.
   *
   * @category constructors
   */
  PopoverArrow,
  /**
   * Dismiss the floating panel using a control inside it.
   *
   * @category constructors
   */
  PopoverClose,
  /**
   * Open contextual content near its trigger.
   *
   * @category constructors
   */
  Popover,
  /**
   * Toggle the floating panel from the associated control.
   *
   * @category constructors
   */
  PopoverTrigger,
  /**
   * Interact with the floating panel positioned next to its trigger, or next to the element `anchor` names.
   *
   * @category constructors
   */
  PopoverContent,
  /**
   * Find the panel’s title and introductory text together.
   *
   * @category constructors
   */
  PopoverHeader,
  /**
   * Identify the purpose of the floating panel.
   *
   * @category constructors
   */
  PopoverTitle,
  /**
   * Read additional context beneath the panel title.
   *
   * @category constructors
   */
  PopoverDescription
}
