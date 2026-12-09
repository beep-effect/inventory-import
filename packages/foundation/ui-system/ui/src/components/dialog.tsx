import {
  Dialog as DialogPart,
  DialogBackdrop as DialogBackdropPart,
  DialogClose as DialogClosePart,
  DialogContent as DialogContentPart,
  DialogDescription as DialogDescriptionPart,
  DialogTitle as DialogTitlePart,
  DialogTrigger as DialogTriggerPart
} from "@ui-sdk/react/dialog"
import { cn } from "cn"
import { XIcon } from "lucide-react"

import { Button } from "@inventory/ui/components/button"

// ui-sdk's Dialog: the content is shown in the browser's top layer with `showModal`-like behaviour, in place in the
// tree (no portal), centred by the popover box itself (`inset: 0; margin: auto`), so no fixed position or translate.
// Each part writes its own `data-slot` (`dialog-content`, `dialog-backdrop`, ...); `className` is a string here.

function Dialog({ ...props }: React.ComponentProps<typeof DialogPart>) {
  return <DialogPart {...props} />
}

function DialogTrigger({ ...props }: React.ComponentProps<typeof DialogTriggerPart>) {
  return <DialogTriggerPart {...props} />
}

function DialogClose({ ...props }: React.ComponentProps<typeof DialogClosePart>) {
  return <DialogClosePart {...props} />
}

function DialogBackdrop({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DialogBackdropPart>, "className"> & { readonly className?: string }) {
  return (
    <DialogBackdropPart
      className={cn(
        "fixed inset-0 bg-black/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: Omit<React.ComponentProps<typeof DialogContentPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly showCloseButton?: boolean
}) {
  return (
    <>
      <DialogBackdrop />
      <DialogContentPart
        className={cn(
          "grid w-full max-w-[calc(100%-2rem)] gap-4 rounded-lg border bg-popover p-6 text-popover-foreground shadow-lg outline-none transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none sm:max-w-lg",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogClosePart
            aria-label="Close"
            className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon aria-hidden="true" />
          </DialogClosePart>
        )}
      </DialogContentPart>
    </>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  readonly showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    >
      {children}
      {showCloseButton && <DialogClosePart render={<Button variant="outline" />}>Close</DialogClosePart>}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DialogTitlePart>, "className"> & { readonly className?: string }) {
  return <DialogTitlePart className={cn("text-lg leading-none font-semibold", className)} {...props} />
}

function DialogDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DialogDescriptionPart>, "className"> & { readonly className?: string }) {
  return <DialogDescriptionPart className={cn("text-sm text-muted-foreground", className)} {...props} />
}

export {
  /**
   * Complete a task in a dialog and return to the page that opened it.
   *
   * @category constructors
   */
  Dialog,
  /**
   * Dim the page behind the open dialog; `DialogContent` already draws one.
   *
   * @category constructors
   */
  DialogBackdrop,
  /**
   * Dismiss the dialog and return to the underlying page.
   *
   * @category constructors
   */
  DialogClose,
  /**
   * Place the information and controls for the task inside the dialog.
   *
   * @category constructors
   */
  DialogContent,
  /**
   * Read the additional instructions announced with the dialog title.
   *
   * @category constructors
   */
  DialogDescription,
  /**
   * Find the actions for finishing or dismissing the dialog beneath its content.
   *
   * @category constructors
   */
  DialogFooter,
  /**
   * Read the dialog heading and introductory text together.
   *
   * @category constructors
   */
  DialogHeader,
  /**
   * Identify the purpose of the dialog from its accessible title.
   *
   * @category constructors
   */
  DialogTitle,
  /**
   * Open the dialog using its associated control.
   *
   * @category constructors
   */
  DialogTrigger
}
