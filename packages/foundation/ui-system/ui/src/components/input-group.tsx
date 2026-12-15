"use client"

import { InputGroup as InputGroupPart } from "@ui-sdk/react/input"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { Button } from "@inventory/ui/components/button"
import { Input } from "@inventory/ui/components/input"
import { Textarea } from "@inventory/ui/components/textarea"

// Local addition: `variant="cell"` is an input group laid over a table cell it edits: square, over the background.
const inputGroupVariants = cva("", {
  variants: { variant: kitChoices.inputGroupVariant.bind({ default: "", cell: "rounded-none bg-background" }) },
  defaultVariants: { variant: kitChoices.inputGroupVariant.initial }
})

// ui-sdk's InputGroup: presses on its text, icons and addons focus the field inside, so the addon needs no click
// handler of its own. `data-slot="input-group"` is the part's own; our controls carry `data-name="input-group-control"`.
function InputGroup({
  className,
  variant = "default",
  ...props
}: Omit<React.ComponentProps<typeof InputGroupPart>, "className"> &
  VariantProps<typeof inputGroupVariants> & { readonly className?: string | undefined }) {
  return (
    <InputGroupPart
      role="group"
      className={cn(
        "group/input-group relative flex w-full items-center rounded-md border border-input shadow-xs transition-[color,box-shadow] outline-none dark:bg-input/30",
        "h-9 min-w-0 has-[>textarea]:h-auto",

        // Variants based on alignment.
        "has-[>[data-align=inline-start]]:[&>input]:pl-2",
        "has-[>[data-align=inline-end]]:[&>input]:pr-2",
        "has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>[data-align=block-start]]:[&>input]:pb-3",
        "has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-end]]:[&>input]:pt-3",

        // Focus state.
        "has-[[data-name=input-group-control]:focus-visible]:border-ring has-[[data-name=input-group-control]:focus-visible]:ring-[3px] has-[[data-name=input-group-control]:focus-visible]:ring-ring/50",

        // Error state.
        "has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-destructive/20 dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40",

        inputGroupVariants({ variant }),
        className
      )}
      {...props}
    />
  )
}

const inputGroupAddonVariants = cva(
  "flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium text-muted-foreground select-none group-data-disabled/input-group:opacity-50 [&>kbd]:rounded-[calc(var(--radius)-5px)] [&>svg:not([class*='size-'])]:size-4",
  {
    variants: {
      align: kitChoices.inputGroupAddonAlign.bind({
        "inline-start": "order-first pl-3 has-[>button]:ml-[-0.45rem] has-[>kbd]:ml-[-0.35rem]",
        "inline-end": "order-last pr-3 has-[>button]:mr-[-0.45rem] has-[>kbd]:mr-[-0.35rem]",
        "block-start":
          "order-first w-full justify-start px-3 pt-3 group-has-[>input]/input-group:pt-2.5 [.border-b]:pb-3",
        "block-end": "order-last w-full justify-start px-3 pb-3 group-has-[>input]/input-group:pb-2.5 [.border-t]:pt-3"
      })
    },
    defaultVariants: {
      align: kitChoices.inputGroupAddonAlign.initial
    }
  }
)

function InputGroupAddon({
  className,
  align = "inline-start",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof inputGroupAddonVariants>) {
  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      {...props}
    />
  )
}

const inputGroupButtonVariants = cva("flex items-center gap-2 text-sm shadow-none", {
  variants: {
    size: kitChoices.inputGroupButtonSize.bind({
      xs: "h-6 gap-1 rounded-[calc(var(--radius)-5px)] px-2 has-[>svg]:px-2 [&>svg:not([class*='size-'])]:size-3.5",
      sm: "h-8 gap-1.5 rounded-md px-2.5 has-[>svg]:px-2.5",
      "icon-xs": "size-6 rounded-[calc(var(--radius)-5px)] p-0 has-[>svg]:p-0",
      "icon-sm": "size-8 p-0 has-[>svg]:p-0"
    })
  },
  defaultVariants: {
    size: kitChoices.inputGroupButtonSize.initial
  }
})

function InputGroupButton({
  className,
  type = "button",
  variant = "ghost",
  size = "xs",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size"> & VariantProps<typeof inputGroupButtonVariants>) {
  return (
    <Button
      type={type}
      data-size={size}
      variant={variant}
      className={cn(inputGroupButtonVariants({ size }), className)}
      {...props}
    />
  )
}

function InputGroupText({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "flex items-center gap-2 text-sm text-muted-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

// Local addition: `variant="figures"` is a number typed at the end of its box, in figures that line up.
const inputGroupInputVariants = cva(
  "flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent",
  {
    variants: { variant: kitChoices.inputGroupInputVariant.bind({ default: "", figures: "text-end tabular-nums" }) },
    defaultVariants: { variant: kitChoices.inputGroupInputVariant.initial }
  }
)

function InputGroupInput({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof Input> & VariantProps<typeof inputGroupInputVariants>) {
  return (
    <Input data-name="input-group-control" className={cn(inputGroupInputVariants({ variant }), className)} {...props} />
  )
}

function InputGroupTextarea({ className, ...props }: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      data-name="input-group-control"
      className={cn(
        "flex-1 resize-none rounded-none border-0 bg-transparent py-3 shadow-none focus-visible:ring-0 dark:bg-transparent",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Enter a value alongside related actions, prefixes or suffixes.
   *
   * @category constructors
   */
  InputGroup,
  /**
   * Place a prefix, suffix or action beside the grouped input.
   *
   * @category constructors
   */
  InputGroupAddon,
  /**
   * Activate a compact action attached to the input.
   *
   * @category constructors
   */
  InputGroupButton,
  /**
   * Read a text prefix or suffix alongside the editable value.
   *
   * @category constructors
   */
  InputGroupText,
  /**
   * Enter a single line of text within an input group.
   *
   * @category constructors
   */
  InputGroupInput,
  /**
   * Enter multiple lines of text within an input group.
   *
   * @category constructors
   */
  InputGroupTextarea
}
