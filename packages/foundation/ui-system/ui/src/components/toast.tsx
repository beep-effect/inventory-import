"use client"

import type { ToastOptions as ToastOptionsOf } from "@ui-sdk/react/toast"
import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast } from "@ui-sdk/react/toast"
import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon, XIcon } from "lucide-react"

// What one toast says and does, its title and description being anything React draws.
type ToastOptions = ToastOptionsOf<React.ReactNode>

// ui-sdk's toast: one queue (`toast()` from anywhere), drawn by the one region the app's root places. The region sits
// at the top centre, 64px down, under the header. Toasts stack with the newest in front; the stack expands under the
// pointer or focus (`--toast-*` variables and `data-front`/`data-expanded` from ui-sdk). Colour comes from the theme's
// tokens per `data-type`; each type's icon is in every toast and the others are hidden. A `\n` in a description breaks
// the line (ui-sdk's toast takes no `style` option), and a toast's `cancel` is a quiet button beside its action that
// dismisses it.

function Toaster() {
  return (
    <ToastRegion
      side="top"
      align="center"
      className="top-16 h-(--toast-front-height) w-[min(356px,calc(100vw-2rem))] transition-[height] data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*12px)]"
    >
      {(shown) => (
        <Toast className="group/toast absolute inset-x-0 top-0 z-[calc(100-var(--toast-index))] flex h-(--toast-height) items-start gap-2 overflow-hidden rounded-(--radius) border border-border bg-popover p-4 text-sm text-popover-foreground shadow-lg transition-[translate,scale,opacity,height] duration-400 select-none [--y:calc(var(--toast-index)*12px)] [translate:var(--toast-swipe-x,0px)_calc(var(--y)+var(--toast-swipe-y,0px))] [scale:calc(1-var(--toast-index)*0.05)] not-data-front:not-data-expanded:h-(--toast-front-height) data-ending-style:opacity-0 data-expanded:[--y:calc(var(--toast-offset)+var(--toast-index)*12px)] data-expanded:[scale:1] data-starting-style:transition-none data-starting-style:data-front:[--y:-100%] data-starting-style:not-data-front:opacity-0 data-swiping:transition-none data-[type=error]:border-destructive/50 data-[type=success]:border-success data-[type=warning]:border-warning motion-reduce:transition-opacity">
          <CircleCheckIcon
            className="mt-0.5 size-4 shrink-0 not-group-data-[type=success]/toast:hidden"
            aria-hidden="true"
          />
          <InfoIcon className="mt-0.5 size-4 shrink-0 not-group-data-[type=info]/toast:hidden" aria-hidden="true" />
          <TriangleAlertIcon
            className="mt-0.5 size-4 shrink-0 not-group-data-[type=warning]/toast:hidden"
            aria-hidden="true"
          />
          <OctagonXIcon
            className="mt-0.5 size-4 shrink-0 not-group-data-[type=error]/toast:hidden"
            aria-hidden="true"
          />
          <Loader2Icon
            className="mt-0.5 size-4 shrink-0 animate-spin not-group-data-[type=loading]/toast:hidden"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <ToastTitle className="font-medium empty:hidden" />
            <ToastDescription className="whitespace-pre-line text-muted-foreground empty:hidden" />
          </div>
          {shown.cancel !== undefined && (
            <ToastClose
              action={(event, details) => shown.cancel?.onCancel?.(event, details)}
              className="inline-flex h-7 shrink-0 items-center rounded-md border border-border px-2.5 text-xs font-medium hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {shown.cancel.label}
            </ToastClose>
          )}
          <ToastAction className="inline-flex h-7 shrink-0 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground empty:hidden hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none" />
          <ToastClose
            aria-label="Close"
            className="-mt-1 -mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}

export {
  /**
   * Show a toast from anywhere: `toast("Saved")`, `toast.success`, `.info`, `.warning`, `.error`, `.loading`,
   * `toast.promise`, `toast.update(id, options)` and `toast.dismiss(id)`; an action is `{ label, onAction }`.
   *
   * @category constructors
   */
  toast,
  /**
   * What one toast says and does: title, description, type, duration, `action` and `cancel`.
   *
   * @category models
   */
  type ToastOptions,
  /**
   * Read transient status, success or error messages at the top of the page, newest in front.
   *
   * @category constructors
   */
  Toaster
}
