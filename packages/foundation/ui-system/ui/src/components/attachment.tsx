import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { Button } from "@inventory/ui/components/button"

const attachmentVariants = cva(
  "group/attachment relative flex w-fit max-w-full min-w-0 shrink-0 flex-wrap rounded-xl border bg-card text-card-foreground transition-colors focus-within:ring-1 focus-within:ring-ring/50 has-[>a,>button]:hover:bg-muted/50 data-[status=error]:border-destructive/30 data-[status=idle]:border-dashed",
  {
    variants: {
      size: kitChoices.attachmentSize.bind({
        default:
          "gap-2 text-sm has-data-[slot=attachment-content]:px-2.5 has-data-[slot=attachment-content]:py-2 has-data-[slot=attachment-media]:p-2",
        sm: "gap-2.5 text-xs has-data-[slot=attachment-content]:px-2 has-data-[slot=attachment-content]:py-1.5 has-data-[slot=attachment-media]:p-1.5",
        xs: "gap-1.5 rounded-lg text-xs has-data-[slot=attachment-content]:px-1.5 has-data-[slot=attachment-content]:py-1 has-data-[slot=attachment-media]:p-1"
      }),
      orientation: kitChoices.attachmentOrientation.bind({
        horizontal: "min-w-40 items-center",
        vertical: "w-24 flex-col has-data-[slot=attachment-content]:w-30"
      })
    }
  }
)

// `state` is written as `data-status`: `data-state` was Radix's word and leaves the tree with it.
function Attachment({
  className,
  state = "done",
  size = "default",
  orientation = "horizontal",
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof attachmentVariants> & {
    state?: "idle" | "uploading" | "processing" | "error" | "done"
  }) {
  return (
    <div
      data-slot="attachment"
      data-status={state}
      data-size={size}
      data-orientation={orientation}
      className={cn(attachmentVariants({ size, orientation }), className)}
      {...props}
    />
  )
}

const attachmentMediaVariants = cva(
  "relative flex aspect-square w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-foreground group-data-[orientation=vertical]/attachment:w-full group-data-[size=sm]/attachment:w-8 group-data-[size=xs]/attachment:w-7 group-data-[size=xs]/attachment:rounded-md group-data-[status=error]/attachment:bg-destructive/10 group-data-[status=error]/attachment:text-destructive group-data-[orientation=vertical]/attachment:*:data-[slot=spinner]:size-6! [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 group-data-[orientation=vertical]/attachment:[&_svg:not([class*='size-'])]:size-6 group-data-[size=xs]/attachment:[&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: kitChoices.attachmentMediaVariant.bind({
        icon: "",
        image:
          "opacity-60 group-data-[status=done]/attachment:opacity-100 group-data-[status=idle]/attachment:opacity-100 *:[img]:aspect-square *:[img]:w-full *:[img]:object-cover"
      })
    },
    defaultVariants: {
      variant: kitChoices.attachmentMediaVariant.initial
    }
  }
)

function AttachmentMedia({
  className,
  variant = "icon",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof attachmentMediaVariants>) {
  return (
    <div
      data-slot="attachment-media"
      data-variant={variant}
      className={cn(attachmentMediaVariants({ variant }), className)}
      {...props}
    />
  )
}

function AttachmentContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-content"
      className={cn(
        "max-w-full min-w-0 flex-1 leading-tight group-data-[orientation=vertical]/attachment:px-1",
        className
      )}
      {...props}
    />
  )
}

function AttachmentTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-title"
      className={cn(
        "block max-w-full min-w-0 truncate font-medium group-data-[status=processing]/attachment:shimmer group-data-[status=uploading]/attachment:shimmer",
        className
      )}
      {...props}
    />
  )
}

function AttachmentDescription({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-description"
      className={cn(
        "mt-0.5 block min-w-0 truncate text-xs text-muted-foreground group-data-[status=error]/attachment:text-destructive/80",
        "max-w-full",
        className
      )}
      {...props}
    />
  )
}

function AttachmentActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-actions"
      className={cn(
        "relative z-20 flex shrink-0 items-center group-data-[orientation=vertical]/attachment:absolute group-data-[orientation=vertical]/attachment:top-3 group-data-[orientation=vertical]/attachment:right-3 group-data-[orientation=vertical]/attachment:gap-1",
        className
      )}
      {...props}
    />
  )
}

// Drawn through our Button, whose `data-slot="button"` wins; the old slot is kept as `data-name`.
function AttachmentAction({ className, variant, size = "icon-xs", ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      data-name="attachment-action"
      variant={variant ?? "ghost"}
      size={size}
      className={cn(className)}
      {...props}
    />
  )
}

// A `button`, or the element `render` gives (a link to the file), laid over the whole attachment.
function AttachmentTrigger({
  className,
  render,
  type,
  ...props
}: React.ComponentProps<"button"> & {
  readonly render?: RenderProp
}) {
  return renderElement(
    "button",
    {
      "data-slot": "attachment-trigger",
      type: render === undefined ? (type ?? "button") : type,
      className: cn("absolute inset-0 z-10 outline-none", className),
      ...props
    },
    render
  )
}

function AttachmentGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-group"
      className={cn(
        "flex min-w-0 scroll-fade-x snap-x snap-mandatory scroll-px-1 scrollbar-none gap-3 overflow-x-auto overscroll-x-contain py-1 *:data-[slot=attachment]:flex-none *:data-[slot=attachment]:snap-start",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * See an attached file and whether it is uploading, processing, ready or in error.
   *
   * @category constructors
   */
  Attachment,
  /**
   * Browse related attachments together.
   *
   * @category constructors
   */
  AttachmentGroup,
  /**
   * Recognize the attachment from its thumbnail or file-type icon.
   *
   * @category constructors
   */
  AttachmentMedia,
  /**
   * Read the file name and supporting information beside the preview.
   *
   * @category constructors
   */
  AttachmentContent,
  /**
   * Identify the attachment by its displayed name.
   *
   * @category constructors
   */
  AttachmentTitle,
  /**
   * Read secondary details about an attached file.
   *
   * @category constructors
   */
  AttachmentDescription,
  /**
   * Find the operations available for a particular attachment.
   *
   * @category constructors
   */
  AttachmentActions,
  /**
   * Invoke an action beside the file’s details.
   *
   * @category constructors
   */
  AttachmentAction,
  /**
   * Activate an attachment from anywhere on its surface.
   *
   * @category constructors
   */
  AttachmentTrigger
}
