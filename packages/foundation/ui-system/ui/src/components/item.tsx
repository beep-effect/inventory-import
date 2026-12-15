import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { styledPart } from "@inventory/ui/StyledPart.rules"
import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"
import { Separator } from "@inventory/ui/components/separator"

const ItemGroup = styledPart("div")({
  ...feedbackParts.ItemGroup,
  attributes: { role: "list", "data-slot": "item-group" }
})

// The part's own `data-slot="separator"` wins over any we pass, so the old slot is kept as `data-name`.
function ItemSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-name="item-separator"
      orientation="horizontal"
      className={cn(feedbackParts.ItemSeparator.className, className)}
      {...props}
    />
  )
}

const itemVariants = cva(feedbackParts.ItemSurface.className, {
  variants: {
    variant: kitChoices.itemVariant.bind({
      default: "bg-transparent",
      outline: "border-border",
      muted: "bg-muted/50"
    }),
    size: kitChoices.itemSize.bind({
      default: "gap-4 p-4",
      sm: "gap-2.5 px-4 py-3"
    })
  },
  defaultVariants: {
    variant: kitChoices.itemVariant.initial,
    size: kitChoices.itemSize.initial
  }
})

function Item({
  className,
  variant = kitChoices.itemVariant.initial,
  size = kitChoices.itemSize.initial,
  render,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemVariants> & { readonly render?: RenderProp }) {
  return renderElement(
    "div",
    {
      "data-slot": "item",
      "data-variant": variant,
      "data-size": size,
      className: cn(itemVariants({ variant, size, className })),
      ...props
    },
    render
  )
}

const itemMediaVariants = cva(feedbackParts.ItemMediaSurface.className, {
  variants: {
    variant: kitChoices.itemMediaVariant.bind({
      default: "bg-transparent",
      icon: "size-8 rounded-sm border bg-muted [&_svg:not([class*='size-'])]:size-4",
      image: "size-10 overflow-hidden rounded-sm [&_img]:size-full [&_img]:object-cover"
    })
  },
  defaultVariants: {
    variant: kitChoices.itemMediaVariant.initial
  }
})

function ItemMedia({
  className,
  variant = kitChoices.itemMediaVariant.initial,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

const ItemContent = styledPart("div")({ ...feedbackParts.ItemContent, attributes: { "data-slot": "item-content" } })

const ItemTitle = styledPart("div")({ ...feedbackParts.ItemTitle, attributes: { "data-slot": "item-title" } })

function ItemDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="item-description"
      className={cn(
        feedbackParts.ItemDescription.className,
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        className
      )}
      {...props}
    />
  )
}

const ItemActions = styledPart("div")({ ...feedbackParts.ItemActions, attributes: { "data-slot": "item-actions" } })

const ItemHeader = styledPart("div")({ ...feedbackParts.ItemHeader, attributes: { "data-slot": "item-header" } })

const ItemFooter = styledPart("div")({ ...feedbackParts.ItemFooter, attributes: { "data-slot": "item-footer" } })

export {
  /**
   * Read a record’s summary and reach its associated actions.
   *
   * @category constructors
   */
  Item,
  /**
   * Recognize the record from the image or icon beside it.
   *
   * @category constructors
   */
  ItemMedia,
  /**
   * Read the record’s title and supporting information together.
   *
   * @category constructors
   */
  ItemContent,
  /**
   * Reach the actions available on this record.
   *
   * @category constructors
   */
  ItemActions,
  /**
   * Browse a collection of related records.
   *
   * @category constructors
   */
  ItemGroup,
  /**
   * See where one record ends and another begins.
   *
   * @category constructors
   */
  ItemSeparator,
  /**
   * Identify the record from its main label.
   *
   * @category constructors
   */
  ItemTitle,
  /**
   * Read the additional details beneath a record’s title.
   *
   * @category constructors
   */
  ItemDescription,
  /**
   * Find introductory content above the item’s main row.
   *
   * @category constructors
   */
  ItemHeader,
  /**
   * Find supporting content beneath the item’s main row.
   *
   * @category constructors
   */
  ItemFooter
}
