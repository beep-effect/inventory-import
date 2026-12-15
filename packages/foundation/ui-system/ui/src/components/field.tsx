/**
 * Groups a form control with its label, description and validation messages. Field groups and fieldsets supply
 * layout and semantics when several controls belong together.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"

import {
  FieldDescription as FieldDescriptionPart,
  FieldError as FieldErrorPart,
  FieldGroup as FieldGroupPart,
  FieldLabel as FieldLabelPart,
  FieldLegend as FieldLegendPart,
  Field as FieldPart,
  FieldSet as FieldSetPart
} from "@ui-sdk/react/field"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { Separator } from "@inventory/ui/components/separator"

// ui-sdk's Field parts: the field gives its control a name, ids, `aria-describedby` and `aria-invalid`, so a caller
// passes `invalid` on `Field` and drops its `htmlFor`/`id` pairs. Each part writes its own `data-slot` (`field`,
// `field-label`, `field-description`, `field-error`, `field-group`, `field-set`, `field-legend`) and `data-invalid` /
// `data-disabled` while they hold; `className` is a string here.

function FieldSet({
  className,
  ...props
}: Omit<React.ComponentProps<typeof FieldSetPart>, "className"> & { readonly className?: string | undefined }) {
  return (
    <FieldSetPart
      className={cn(
        "flex flex-col gap-6",
        "has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3",
        className
      )}
      {...props}
    />
  )
}

function FieldLegend({
  className,
  variant = "legend",
  ...props
}: Omit<React.ComponentProps<typeof FieldLegendPart>, "className"> & {
  readonly className?: string | undefined
  readonly variant?: "legend" | "label"
}) {
  return (
    <FieldLegendPart
      data-variant={variant}
      className={cn("mb-3 font-medium", "data-[variant=legend]:text-base", "data-[variant=label]:text-sm", className)}
      {...props}
    />
  )
}

function FieldGroup({
  className,
  ...props
}: Omit<React.ComponentProps<typeof FieldGroupPart>, "className"> & { readonly className?: string | undefined }) {
  return (
    <FieldGroupPart
      className={cn(
        "group/field-group @container/field-group flex w-full flex-col gap-7 data-[slot=checkbox-group]:gap-3 [&>[data-slot=field-group]]:gap-4",
        className
      )}
      {...props}
    />
  )
}

const fieldVariants = cva("group/field flex w-full gap-3 data-invalid:text-destructive", {
  variants: {
    orientation: kitChoices.fieldOrientation.bind({
      vertical: "flex-col [&>*]:w-full [&>.sr-only]:w-auto",
      horizontal:
        "flex-row items-center [&>[data-slot=field-label]]:flex-auto has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      responsive:
        "flex-col @md/field-group:flex-row @md/field-group:items-center [&>*]:w-full @md/field-group:[&>*]:w-auto [&>.sr-only]:w-auto @md/field-group:[&>[data-slot=field-label]]:flex-auto @md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px"
    })
  },
  defaultVariants: {
    orientation: kitChoices.fieldOrientation.initial
  }
})

function Field({
  className,
  orientation = "vertical",
  ...props
}: Omit<React.ComponentProps<typeof FieldPart>, "className"> &
  VariantProps<typeof fieldVariants> & { readonly className?: string | undefined }) {
  return (
    <FieldPart
      role="group"
      data-orientation={orientation}
      className={cn(fieldVariants({ orientation }), className)}
      {...props}
    />
  )
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("group/field-content flex flex-1 flex-col gap-1.5 leading-snug", className)}
      {...props}
    />
  )
}

function FieldLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof FieldLabelPart>, "className"> & { readonly className?: string | undefined }) {
  return (
    <FieldLabelPart
      className={cn(
        // The label look `label.tsx` gave it, kept now that the field's own label part draws it.
        "group/field-label peer/field-label flex w-fit items-center gap-2 text-sm leading-snug font-medium select-none group-data-disabled/field:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        "has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col has-[>[data-slot=field]]:rounded-md has-[>[data-slot=field]]:border [&>*]:data-[slot=field]:p-4",
        "has-data-checked:border-primary has-data-checked:bg-primary/5 dark:has-data-checked:bg-primary/10",
        className
      )}
      {...props}
    />
  )
}

function FieldTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-label"
      className={cn(
        "flex w-fit items-center gap-2 text-sm leading-snug font-medium group-data-disabled/field:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function FieldDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof FieldDescriptionPart>, "className"> & { readonly className?: string | undefined }) {
  return (
    <FieldDescriptionPart
      className={cn(
        "text-sm leading-normal font-normal text-muted-foreground group-has-[[data-orientation=horizontal]]/field:text-balance",
        "last:mt-0 nth-last-2:-mt-1 [[data-variant=legend]+&]:-mt-1.5",
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        className
      )}
      {...props}
    />
  )
}

function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  readonly children?: React.ReactNode
}) {
  return (
    <div
      data-slot="field-separator"
      data-content={Boolean(children)}
      className={cn("relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2", className)}
      {...props}
    >
      <Separator className="absolute inset-0 top-1/2" />
      {children && (
        <span
          className="relative mx-auto block w-fit bg-background px-2 text-muted-foreground"
          data-slot="field-separator-content"
        >
          {children}
        </span>
      )}
    </div>
  )
}

function FieldError({
  className,
  children,
  errors,
  ...props
}: Omit<React.ComponentProps<typeof FieldErrorPart>, "className" | "children" | "match"> & {
  readonly className?: string | undefined
  readonly children?: React.ReactNode
  readonly errors?: ReadonlyArray<{ readonly message?: string | undefined } | undefined>
}) {
  // A plain value (local change): it was a memo of the children and errors, which are new in each draw of a caller.
  const content = (() => {
    if (P.isTruthy(children)) {
      return children
    }

    if (errors == null || A.isReadonlyArrayEmpty(errors)) {
      return null
    }

    // One per message, in the order first said (local change: was a native Map, which kept the last of each).
    const uniqueErrors = A.dedupeWith(errors, (a, b) => a?.message === b?.message)

    if (uniqueErrors?.length == 1) {
      return uniqueErrors[0]?.message
    }

    return (
      <ul className="ml-4 flex list-disc flex-col gap-1">
        {A.map(uniqueErrors, (error, index) => error?.message && <li key={index}>{error.message}</li>)}
      </ul>
    )
  })()

  if (!P.isTruthy(content)) {
    return null
  }

  // `match` shows the part whatever the field's validity says: these words come from our code (a server or a schema),
  // not from the browser's own validation.
  return (
    <FieldErrorPart match role="alert" className={cn("text-sm font-normal text-destructive", className)} {...props}>
      {content}
    </FieldErrorPart>
  )
}

export {
  /**
   * Use a form control together with its label, description and validation feedback.
   *
   * @category constructors
   */
  Field,
  /**
   * Identify and activate a control from its associated label.
   *
   * @category constructors
   */
  FieldLabel,
  /**
   * Read guidance about the value a field expects.
   *
   * @category constructors
   */
  FieldDescription,
  /**
   * Read validation feedback with repeated error messages collapsed.
   *
   * @category constructors
   */
  FieldError,
  /**
   * Work through a set of related fields in their displayed order.
   *
   * @category constructors
   */
  FieldGroup,
  /**
   * Identify a fieldset by its legend.
   *
   * @category constructors
   */
  FieldLegend,
  /**
   * See a boundary between sections of fields.
   *
   * @category constructors
   */
  FieldSeparator,
  /**
   * Complete related form controls grouped under a common legend.
   *
   * @category constructors
   */
  FieldSet,
  /**
   * Read the label and supporting text together beside a field control.
   *
   * @category constructors
   */
  FieldContent,
  /**
   * Read a field heading when the field does not need a control label.
   *
   * @category constructors
   */
  FieldTitle
}
