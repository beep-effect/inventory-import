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

import { nativeParts } from "@inventory/ui/NativeParts.data"
import { popupParts } from "@inventory/ui/PopupParts.data"
import { Button } from "@inventory/ui/components/button"

const AlertDialogHost = nativeParts.AlertDialog.bind({ AlertDialog: AlertDialogPart })
const AlertDialogTriggerHost = nativeParts.AlertDialogTrigger.bind({ AlertDialogTrigger: AlertDialogTriggerPart })

// ui-sdk's Alert Dialog: always modal, never closed by an outside press, shown in the browser's top layer in place in
// the tree (no portal) and centred by the popover box itself. Each answer is an `AlertDialogClose` whose `value` is
// reported to `onOpenChange` as `details.returnValue`; an `action` that returns a Promise keeps the dialog open and the
// button pending until it settles. Focus moves to the first Close part on open, so the safe answer (Cancel) goes first.

function AlertDialog({ ...props }: React.ComponentProps<typeof AlertDialogPart>) {
  return <AlertDialogHost {...props} />
}

function AlertDialogTrigger({ ...props }: React.ComponentProps<typeof AlertDialogTriggerPart>) {
  return <AlertDialogTriggerHost {...props} />
}

function AlertDialogBackdrop({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogBackdropPart>, "className"> & { readonly className?: string }) {
  return <AlertDialogBackdropPart className={cn(popupParts.AlertDialogBackdrop.className, className)} {...props} />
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
        className={cn(popupParts.AlertDialogContent.className, className)}
        {...props}
      />
    </>
  )
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="alert-dialog-header" className={cn(popupParts.AlertDialogHeader.className, className)} {...props} />
  )
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="alert-dialog-footer" className={cn(popupParts.AlertDialogFooter.className, className)} {...props} />
  )
}

function AlertDialogTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogTitlePart>, "className"> & { readonly className?: string }) {
  return <AlertDialogTitlePart className={cn(popupParts.AlertDialogTitle.className, className)} {...props} />
}

function AlertDialogDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AlertDialogDescriptionPart>, "className"> & { readonly className?: string }) {
  return (
    <AlertDialogDescriptionPart className={cn(popupParts.AlertDialogDescription.className, className)} {...props} />
  )
}

function AlertDialogMedia({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="alert-dialog-media" className={cn(popupParts.AlertDialogMedia.className, className)} {...props} />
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
