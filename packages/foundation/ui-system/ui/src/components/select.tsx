"use client"

import * as P from "effect/Predicate"

import type { SelectProps as SelectPartProps } from "@ui-sdk/react/select"
import {
  SelectArrow as SelectArrowPart,
  SelectClear as SelectClearPart,
  SelectContent as SelectContentPart,
  SelectEmpty as SelectEmptyPart,
  SelectGroupLabel as SelectGroupLabelPart,
  SelectGroup as SelectGroupPart,
  SelectInput as SelectInputPart,
  SelectItemIcon as SelectItemIconPart,
  SelectItemIndicator as SelectItemIndicatorPart,
  SelectItem as SelectItemPart,
  SelectItemText as SelectItemTextPart,
  SelectLabel as SelectLabelPart,
  SelectList as SelectListPart,
  Select as SelectPart,
  SelectScrollDownArrow as SelectScrollDownArrowPart,
  SelectScrollUpArrow as SelectScrollUpArrowPart,
  SelectSelectAll as SelectSelectAllPart,
  SelectSeparator as SelectSeparatorPart,
  SelectStatus as SelectStatusPart,
  SelectTrigger as SelectTriggerPart,
  SelectValueIcon as SelectValueIconPart,
  SelectValue as SelectValuePart
} from "@ui-sdk/react/select"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react"
import type * as React from "react"

import { kitChoices } from "@inventory/ui/KitChoices.data"

// ui-sdk's Select: the root renders no element and holds the value (`null` while nothing is chosen, a list with
// `multiple`); pass the choices as `items` too, so the trigger shows the chosen label before the list ever opens. The
// content opens in the browser's top layer, in place (no portal), and keeps the browser's popover box, which our
// border, padding and background override. Each part writes its own `data-slot`; `data-size` on the trigger is ours.

function Select<T = string, Multiple extends boolean | undefined = false>(props: SelectPartProps<T, Multiple>) {
  return <SelectPart<T, Multiple> {...props} />
}

function SelectLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectLabelPart>, "className"> & { readonly className?: string }) {
  return (
    <SelectLabelPart
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

// Local addition: `casing="lower"` sets a trigger, its list or one choice in lower case, words that read inside a
// sentence ("and", "is not").
const selectCasing = cva("", {
  variants: { casing: kitChoices.selectCasingCasing.bind({ default: "", lower: "lowercase" }) },
  defaultVariants: { casing: kitChoices.selectCasingCasing.initial }
})

function SelectTrigger({
  className,
  size = "default",
  casing = "default",
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectTriggerPart>, "className" | "children"> &
  VariantProps<typeof selectCasing> & {
    readonly className?: string
    readonly children?: React.ReactNode
    readonly size?: "sm" | "default"
  }) {
  return (
    <SelectTriggerPart
      data-size={size}
      className={cn(
        "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-placeholder:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        selectCasing({ casing }),
        className
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon className="size-4 opacity-50" aria-hidden="true" />
    </SelectTriggerPart>
  )
}

function SelectValue({ ...props }: React.ComponentProps<typeof SelectValuePart>) {
  return <SelectValuePart {...props} />
}

function SelectValueIcon({ ...props }: React.ComponentProps<typeof SelectValueIconPart>) {
  return <SelectValueIconPart {...props} />
}

function SelectClear({
  className,
  children,
  "aria-label": ariaLabel = "Clear",
  ...props
}: Omit<React.ComponentProps<typeof SelectClearPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <SelectClearPart
      aria-label={ariaLabel}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-xs text-muted-foreground opacity-70 transition-opacity outline-none hover:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5",
        className
      )}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </SelectClearPart>
  )
}

// `alignItemWithTrigger` defaults to `true`, the item-aligned look the Radix select had; it falls back to opening below
// the trigger on touch or without room. A list that opens below (`false`) is at least as wide as its trigger.
function SelectContent({
  className,
  alignItemWithTrigger = true,
  casing = "default",
  ...props
}: Omit<React.ComponentProps<typeof SelectContentPart>, "className"> &
  VariantProps<typeof selectCasing> & { readonly className?: string }) {
  return (
    <SelectContentPart
      alignItemWithTrigger={alignItemWithTrigger}
      className={cn(
        "relative max-h-(--available-height) min-w-[8rem] origin-(--transform-origin) scroll-my-1 overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        !alignItemWithTrigger && "min-w-[max(8rem,var(--anchor-width))]",
        selectCasing({ casing }),
        className
      )}
      {...props}
    />
  )
}

function SelectList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectListPart>, "className"> & { readonly className?: string }) {
  return <SelectListPart className={cn("scroll-my-1", className)} {...props} />
}

function SelectInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectInputPart>, "className"> & { readonly className?: string }) {
  return (
    <SelectInputPart
      className={cn(
        "flex h-8 w-full min-w-0 rounded-sm bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function SelectEmpty({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectEmptyPart>, "className"> & { readonly className?: string }) {
  return <SelectEmptyPart className={cn("py-6 text-center text-sm text-muted-foreground", className)} {...props} />
}

function SelectStatus({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectStatusPart>, "className"> & { readonly className?: string }) {
  return (
    <SelectStatusPart className={cn("px-2 py-1.5 text-xs text-muted-foreground empty:hidden", className)} {...props} />
  )
}

function SelectGroup({ ...props }: React.ComponentProps<typeof SelectGroupPart>) {
  return <SelectGroupPart {...props} />
}

function SelectGroupLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectGroupLabelPart>, "className"> & { readonly className?: string }) {
  return <SelectGroupLabelPart className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)} {...props} />
}

function SelectItemIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectItemIndicatorPart>, "className"> & { readonly className?: string }) {
  return (
    <SelectItemIndicatorPart
      className={cn("absolute right-2 flex size-3.5 items-center justify-center", className)}
      {...props}
    />
  )
}

function SelectItemText({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectItemTextPart>, "className"> & { readonly className?: string }) {
  return <SelectItemTextPart className={cn("[&_mark]:bg-transparent [&_mark]:font-semibold", className)} {...props} />
}

function SelectItemIcon({ ...props }: React.ComponentProps<typeof SelectItemIconPart>) {
  return <SelectItemIconPart {...props} />
}

const itemClasses =
  "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground"

// The check comes first and the text last, as the Radix item had them, so `*:[span]:last:` still lays out the text.
// Plain text goes through `SelectItemText`, which marks what a search matched; other content keeps its own markup.
function SelectItem<T = string>({
  className,
  children,
  casing = "default",
  ...props
}: Omit<React.ComponentProps<typeof SelectItemPart<T>>, "className" | "children"> &
  VariantProps<typeof selectCasing> & {
    readonly className?: string
    readonly children?: React.ReactNode
  }) {
  return (
    <SelectItemPart<T>
      className={cn(
        itemClasses,
        "*:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        selectCasing({ casing }),
        className
      )}
      {...props}
    >
      <SelectItemIndicator>
        <CheckIcon className="size-4" aria-hidden="true" />
      </SelectItemIndicator>
      {P.isString(children) ? <SelectItemText>{children}</SelectItemText> : <span>{children}</span>}
    </SelectItemPart>
  )
}

function SelectSelectAll({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectSelectAllPart>, "className"> & { readonly className?: string }) {
  return <SelectSelectAllPart className={cn(itemClasses, className)} {...props} />
}

function SelectSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectSeparatorPart>, "className"> & { readonly className?: string }) {
  return <SelectSeparatorPart className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)} {...props} />
}

function SelectArrow({ ...props }: React.ComponentProps<typeof SelectArrowPart>) {
  return <SelectArrowPart {...props} />
}

function SelectScrollUpArrow({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectScrollUpArrowPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <SelectScrollUpArrowPart
      className={cn("flex cursor-default items-center justify-center py-1", className)}
      {...props}
    >
      {children ?? <ChevronUpIcon className="size-4" aria-hidden="true" />}
    </SelectScrollUpArrowPart>
  )
}

function SelectScrollDownArrow({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectScrollDownArrowPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <SelectScrollDownArrowPart
      className={cn("flex cursor-default items-center justify-center py-1", className)}
      {...props}
    >
      {children ?? <ChevronDownIcon className="size-4" aria-hidden="true" />}
    </SelectScrollDownArrowPart>
  )
}

export {
  /**
   * Choose one option, or several with `multiple`, from a list that opens from a trigger; `null` while none is chosen.
   *
   * @category constructors
   */
  Select,
  /**
   * See the arrow on the list's edge that points at its trigger.
   *
   * @category constructors
   */
  SelectArrow,
  /**
   * Clear the choice from the trigger; shown while something is chosen.
   *
   * @category constructors
   */
  SelectClear,
  /**
   * Browse the available choices in the floating list.
   *
   * @category constructors
   */
  SelectContent,
  /**
   * Read why no choice matches the search.
   *
   * @category constructors
   */
  SelectEmpty,
  /**
   * Group a related set of options under a common label.
   *
   * @category constructors
   */
  SelectGroup,
  /**
   * Read the heading for a group of choices.
   *
   * @category constructors
   */
  SelectGroupLabel,
  /**
   * Narrow the list by typing while focus stays in the search field.
   *
   * @category constructors
   */
  SelectInput,
  /**
   * Select this value and see an indicator when it is the current choice.
   *
   * @category constructors
   */
  SelectItem,
  /**
   * See an option's icon beside its text.
   *
   * @category constructors
   */
  SelectItemIcon,
  /**
   * See the check beside a chosen option.
   *
   * @category constructors
   */
  SelectItemIndicator,
  /**
   * Read an option's text, with the part a search matched marked.
   *
   * @category constructors
   */
  SelectItemText,
  /**
   * Read the visible name of the whole select; a group's heading is `SelectGroupLabel`.
   *
   * @category constructors
   */
  SelectLabel,
  /**
   * Hold the options when the list also has a search field.
   *
   * @category constructors
   */
  SelectList,
  /**
   * Reveal additional choices below the visible part of the list.
   *
   * @category constructors
   */
  SelectScrollDownArrow,
  /**
   * Return to choices above the visible part of the list.
   *
   * @category constructors
   */
  SelectScrollUpArrow,
  /**
   * Choose every option that matches, in a select with `multiple`.
   *
   * @category constructors
   */
  SelectSelectAll,
  /**
   * See where one set of options ends and the next begins.
   *
   * @category constructors
   */
  SelectSeparator,
  /**
   * Hear how many results a search found, or that they are loading.
   *
   * @category constructors
   */
  SelectStatus,
  /**
   * Open the choices from the control that displays the current selection.
   *
   * @category constructors
   */
  SelectTrigger,
  /**
   * See the current selection, or the select's placeholder before choosing.
   *
   * @category constructors
   */
  SelectValue,
  /**
   * See the chosen option's icon in the trigger.
   *
   * @category constructors
   */
  SelectValueIcon
}
