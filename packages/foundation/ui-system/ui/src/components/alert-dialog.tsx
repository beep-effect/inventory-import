"use client"

import {
  AlertDialogBackdrop as AlertDialogBackdropPart,
  AlertDialogClose as AlertDialogClosePart,
  AlertDialogContent as AlertDialogContentPart,
  AlertDialogDescription as AlertDialogDescriptionPart,
  AlertDialog as AlertDialogPart,
  AlertDialogTitle as AlertDialogTitlePart,
  AlertDialogTrigger as AlertDialogTriggerPart
} from "@ui-sdk/react/alert-dialog"
import { cn } from "cn"

import { Button } from "@inventory/ui/components/button"

// ui-sdk's Alert Dialog: always modal, never closed by an outside press, shown in the browser's top layer in place in
// the tree (no portal) and centred by the popover box itself. Each answer is an `AlertDialogClose` whose `value` is
// reported to `onOpenChange` as `details.returnValue`; an `action` that returns a Promise keeps the dialog open and the
// button pending until it settles. Focus moves to the first Close part on open, so the safe answer (Cancel) goes first.

function AlertDialog({ ...props }: React.ComponentProps<typeof AlertDialogPart>) {
  return <AlertDialogPart {...props} />
}

function AlertDialogTrigger({ ...props }: React.ComponentProps<typeof AlertDialogTriggerPart>) {
  return <AlertDialogTriggerPart {...props} />
}

function AlertDialogBackdrop({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogBackdropPart>, "className"> & { readonly className?: string }) {
  return (
    <AlertDialogBackdropPart
      className={cn(
        "fixed inset-0 bg-black/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

function AlertDialogContent({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogContentPart>, "className"> & {
  readonly className?: string
  readonly size?: "default" | "sm"
}) {
  return (
    <>
      <AlertDialogBackdrop />
      <AlertDialogContentPart
        data-size={size}
        className={cn(
          "group/alert-dialog-content grid w-full max-w-[calc(100%-2rem)] gap-4 rounded-lg border bg-background p-6 text-foreground shadow-lg outline-none transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 data-[size=sm]:max-w-xs motion-reduce:transition-none data-[size=default]:sm:max-w-lg",
          className
        )}
        {...props}
      />
    </>
  )
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn(
        "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-6 sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left sm:group-data-[size=default]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]",
        className
      )}
      {...props}
    />
  )
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

function AlertDialogTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogTitlePart>, "className"> & { readonly className?: string }) {
  return (
    <AlertDialogTitlePart
      className={cn(
        "text-lg font-semibold sm:group-data-[size=default]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2",
        className
      )}
      {...props}
    />
  )
}

function AlertDialogDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogDescriptionPart>, "className"> & { readonly className?: string }) {
  return <AlertDialogDescriptionPart className={cn("text-sm text-muted-foreground", className)} {...props} />
}

function AlertDialogMedia({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "mb-2 inline-flex size-16 items-center justify-center rounded-md bg-muted sm:group-data-[size=default]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-8",
        className
      )}
      {...props}
    />
  )
}

// One part for every answer: `value="confirm"` is the agreeing one and looks like the primary button unless a variant
// is given; any other answer (Cancel) is an outline button.
function AlertDialogClose({
  className,
  variant,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogClosePart>, "className"> &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size"> & { readonly className?: string }) {
  return (
    <AlertDialogClosePart
      render={
        <Button
          variant={variant ?? (props.value === "confirm" ? "default" : "outline")}
          size={size}
          className={cn(className)}
        />
      }
      {...props}
    />
  )
}

export {
  /**
   * Review the consequences of an action before choosing whether to proceed.
   *
   * @category constructors
   */
  AlertDialog,
  /**
   * Dim the page behind the open confirmation dialog; `AlertDialogContent` already draws one.
   *
   * @category constructors
   */
  AlertDialogBackdrop,
  /**
   * Answer the confirmation prompt and close it: `value="confirm"` agrees, any other value declines.
   *
   * @category constructors
   */
  AlertDialogClose,
  /**
   * Place the information and controls for the task inside the confirmation dialog.
   *
   * @category constructors
   */
  AlertDialogContent,
  /**
   * Read the additional instructions announced with the confirmation dialog title.
   *
   * @category constructors
   */
  AlertDialogDescription,
  /**
   * Find the actions for finishing or dismissing the confirmation dialog beneath its content.
   *
   * @category constructors
   */
  AlertDialogFooter,
  /**
   * Read the confirmation dialog heading and introductory text together.
   *
   * @category constructors
   */
  AlertDialogHeader,
  /**
   * Place an icon or illustration alongside the confirmation heading.
   *
   * @category constructors
   */
  AlertDialogMedia,
  /**
   * Identify the purpose of the confirmation dialog from its accessible title.
   *
   * @category constructors
   */
  AlertDialogTitle,
  /**
   * Open the confirmation dialog using its associated control.
   *
   * @category constructors
   */
  AlertDialogTrigger
}
