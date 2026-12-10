import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { Popover as PopoverPrimitive } from "radix-ui"

function Popover({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

// Local additions. `variant`: `cell` is square, laid over a table cell it edits; `note` is a few words of text;
// `alert` says what is wrong in red. `size`: `flush` holds a calendar or a list edge to edge; `tight` is a small note;
// `tight-stack` a small note of several parts; `stack` a filter's parts; `menu` the table's Filter, Sort and Group
// panels, a little closer than `stack`.
const popoverContentVariants = cva(
  "z-50 w-72 origin-(--radix-popover-content-transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
  {
    variants: {
      variant: {
        default: "",
        cell: "rounded-none",
        note: "text-sm",
        alert: "text-sm text-destructive"
      },
      size: {
        default: "",
        flush: "p-0",
        tight: "p-2",
        "tight-stack": "gap-2 p-2",
        stack: "gap-4",
        menu: "gap-3.5"
      }
    },
    defaultVariants: { variant: "default", size: "default" }
  }
)

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content> & VariantProps<typeof popoverContentVariants>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(popoverContentVariants({ variant, size }), className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

function PopoverAnchor({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="popover-header" className={cn("flex flex-col gap-1 text-sm", className)} {...props} />
}

function PopoverTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <div data-slot="popover-title" className={cn("font-medium", className)} {...props} />
}

function PopoverDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="popover-description" className={cn("text-muted-foreground", className)} {...props} />
}

// Local additions: a pointer to the trigger, and a close control for a popover that holds a decision.
function PopoverArrow({ className, ...props }: React.ComponentProps<typeof PopoverPrimitive.Arrow>) {
  return (
    <PopoverPrimitive.Arrow
      data-slot="popover-arrow"
      className={cn("fill-popover stroke-border", className)}
      {...props}
    />
  )
}

function PopoverClose({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Close>) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />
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
   * Interact with the floating panel positioned next to its anchor.
   *
   * @category constructors
   */
  PopoverContent,
  /**
   * Position the panel against an element separate from its trigger.
   *
   * @category constructors
   */
  PopoverAnchor,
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
