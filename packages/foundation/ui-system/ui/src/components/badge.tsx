import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: kitChoices.badgeVariant.bind({
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary: "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-white focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90",
        outline: "border-border text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost: "[a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link: "text-primary underline-offset-4 [a&]:hover:underline"
      }),
      // Local addition: `count` is the small count on a toolbar button (the table's Filter, Sort and Group: "2").
      size: kitChoices.badgeSize.bind({
        default: "",
        count: "h-[18.24px] px-[5.12px] font-mono text-[10.4px]"
      })
    },
    defaultVariants: {
      variant: kitChoices.badgeVariant.initial,
      size: kitChoices.badgeSize.initial
    }
  }
)

// A `span`, or the element `render` gives (a link), with the badge's look: `renderElement` takes the place of Radix's
// `Slot` and merges our props into that element.
function Badge({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { readonly render?: RenderProp }) {
  return renderElement(
    "span",
    {
      "data-slot": "badge",
      "data-variant": variant,
      className: cn(badgeVariants({ variant, size }), className),
      ...props
    },
    render
  )
}

export {
  /**
   * Read a compact label, or give a link its appearance through `render`.
   *
   * @category constructors
   */
  Badge,
  /**
   * Choose the CSS classes for a badge’s visual variant and size.
   *
   * @category converting
   */
  badgeVariants
}
