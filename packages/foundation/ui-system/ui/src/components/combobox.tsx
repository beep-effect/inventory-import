"use client"

import {
  ComboboxArrow as ComboboxArrowPart,
  ComboboxChip as ComboboxChipPart,
  ComboboxChipRemove as ComboboxChipRemovePart,
  ComboboxChipsOverflow as ComboboxChipsOverflowPart,
  ComboboxChips as ComboboxChipsPart,
  ComboboxClear as ComboboxClearPart,
  ComboboxContent as ComboboxContentPart,
  ComboboxEmpty as ComboboxEmptyPart,
  ComboboxGroupLabel as ComboboxGroupLabelPart,
  ComboboxGroup as ComboboxGroupPart,
  ComboboxInput as ComboboxInputPart,
  ComboboxItemIcon as ComboboxItemIconPart,
  ComboboxItemIndicator as ComboboxItemIndicatorPart,
  ComboboxItem as ComboboxItemPart,
  ComboboxItemText as ComboboxItemTextPart,
  ComboboxItems as ComboboxItemsPart,
  ComboboxLabel as ComboboxLabelPart,
  ComboboxList as ComboboxListPart,
  Combobox as ComboboxPart,
  ComboboxSeparator as ComboboxSeparatorPart,
  ComboboxStatus as ComboboxStatusPart,
  ComboboxTrigger as ComboboxTriggerPart,
  ComboboxValueIcon as ComboboxValueIconPart,
  ComboboxValue as ComboboxValuePart
} from "@ui-sdk/react/combobox"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"

import { buttonVariants } from "@inventory/ui/components/button"
import { InputGroup, InputGroupAddon } from "@inventory/ui/components/input-group"

// ui-sdk's Combobox: a text input that filters a list in a top-layer popup, in place in the tree (no portal). Focus
// stays in the input while the arrow keys move the highlight (`data-highlighted`); a chosen item carries
// `data-selected`. The value is the chosen item's value, `null` when single and empty, and an array with `multiple`;
// the input's text is the root's `query`/`onQueryChange`. `--anchor-width` follows the input, or the chips box when the
// input sits in `ComboboxChips`. Each part writes its own `data-slot`; `className` is a string here.

const iconButtonClasses = buttonVariants({ variant: "ghost", size: "icon-xs" })

// The root renders no element and takes the options (`items`, `value`, `onValueChange`, `query`, `multiple`, ...);
// it is ui-sdk's own, so its types still infer the value type `T` and `multiple`.
const Combobox = ComboboxPart

// Names the input (Base UI's `ComboboxLabel` named a group: that is `ComboboxGroupLabel` now).
function ComboboxLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxLabelPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxLabelPart
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function ComboboxValue({ ...props }: React.ComponentProps<typeof ComboboxValuePart>) {
  return <ComboboxValuePart {...props} />
}

function ComboboxValueIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxValueIconPart>, "className"> & { readonly className?: string }) {
  return <ComboboxValueIconPart className={cn("flex shrink-0 items-center", className)} {...props} />
}

// Opens and closes the list, out of the tab order beside the input. It draws a chevron after its children.
function ComboboxTrigger({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxTriggerPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <ComboboxTriggerPart className={cn("[&_svg:not([class*='size-'])]:size-4", className)} {...props}>
      {children}
      <ChevronDownIcon className="pointer-events-none size-4 text-muted-foreground" aria-hidden="true" />
    </ComboboxTriggerPart>
  )
}

// Empties the input and the selection; ui-sdk shows it only while there is something to clear.
function ComboboxClear({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxClearPart>, "className" | "children"> & { readonly className?: string }) {
  return (
    <ComboboxClearPart aria-label="Clear" className={cn(iconButtonClasses, className)} {...props}>
      <XIcon className="pointer-events-none" aria-hidden="true" />
    </ComboboxClearPart>
  )
}

// The input in our input-group look, with the trigger (`showTrigger`, default on) and the clear button (`showClear`)
// as an addon at its end; the trigger hides while the clear button shows. Placed inside `ComboboxChips` the group
// gives up its own box (`display: contents`) and the input fills the rest of the chips' line.
function ComboboxInput({
  className,
  children,
  showTrigger = true,
  showClear = false,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxInputPart>, "className"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly showTrigger?: boolean
  readonly showClear?: boolean
}) {
  return (
    <InputGroup className={cn("w-auto in-data-[slot=combobox-chips]:contents", className)}>
      <ComboboxInputPart
        className="h-9 w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 py-1 text-base shadow-none outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 in-data-[slot=combobox-chips]:h-auto in-data-[slot=combobox-chips]:min-w-16 in-data-[slot=combobox-chips]:px-0 in-data-[slot=combobox-chips]:py-0 md:text-sm"
        {...props}
      />
      {(showTrigger || showClear) && (
        <InputGroupAddon align="inline-end">
          {showTrigger && (
            <ComboboxTrigger
              className={cn(
                iconButtonClasses,
                "group-has-data-[slot=combobox-clear]/input-group:hidden data-open:bg-transparent"
              )}
            />
          )}
          {showClear && <ComboboxClear />}
        </InputGroupAddon>
      )}
      {children}
    </InputGroup>
  )
}

// The popup. It keeps the browser's popover box, so `border-0` and `p-0` take it back, and copies
// `--available-height`, which does not inherit, to `--list-height` for the list to scroll inside the window.
function ComboboxContent({
  className,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  ...props
}: Omit<React.ComponentProps<typeof ComboboxContentPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxContentPart
      side={side}
      sideOffset={sideOffset}
      align={align}
      className={cn(
        "group/combobox-content relative max-h-96 w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] origin-(--transform-origin) overflow-hidden rounded-md border-0 bg-popover p-0 text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[opacity,scale] duration-100 [--list-height:var(--available-height)] *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:border-input/30 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:shadow-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

// An arrow on the popup's edge, centred on the input by `--arrow-offset`, on the side the popup ended up.
function ComboboxArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxArrowPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxArrowPart
      className={cn(
        "absolute size-2.5 rotate-45 bg-popover side-bottom:-top-1.25 side-bottom:left-(--arrow-offset) side-bottom:-translate-x-1/2 side-left:-right-1.25 side-left:top-(--arrow-offset) side-left:-translate-y-1/2 side-right:-left-1.25 side-right:top-(--arrow-offset) side-right:-translate-y-1/2 side-top:-bottom-1.25 side-top:left-(--arrow-offset) side-top:-translate-x-1/2",
        className
      )}
      {...props}
    />
  )
}

function ComboboxList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxListPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxListPart
      className={cn(
        "max-h-[min(calc(--spacing(96)---spacing(9)),calc(var(--list-height)---spacing(9)))] scroll-py-1 overflow-y-auto p-1 data-empty:p-0",
        className
      )}
      {...props}
    />
  )
}

// Generic over the item's value, as ui-sdk's part is, with the check on the right while the item is selected.
function ComboboxItem<T = string>({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemPart<T>>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <ComboboxItemPart<T>
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <ComboboxItemIndicatorPart className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <CheckIcon className="pointer-events-none size-4 pointer-coarse:size-5" aria-hidden="true" />
      </ComboboxItemIndicatorPart>
    </ComboboxItemPart>
  )
}

function ComboboxItemText({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemTextPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxItemTextPart
      className={cn("truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-current", className)}
      {...props}
    />
  )
}

function ComboboxItemIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemIconPart>, "className"> & { readonly className?: string }) {
  return <ComboboxItemIconPart className={cn("flex shrink-0 items-center justify-center", className)} {...props} />
}

function ComboboxItemIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemIndicatorPart>, "className"> & { readonly className?: string }) {
  return <ComboboxItemIndicatorPart className={cn("flex items-center justify-center", className)} {...props} />
}

function ComboboxItems({ ...props }: React.ComponentProps<typeof ComboboxItemsPart>) {
  return <ComboboxItemsPart {...props} />
}

function ComboboxGroup({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxGroupPart>, "className"> & { readonly className?: string }) {
  return <ComboboxGroupPart className={cn(className)} {...props} />
}

function ComboboxGroupLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxGroupLabelPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxGroupLabelPart
      className={cn(
        "px-2 py-1.5 text-xs text-muted-foreground pointer-coarse:px-3 pointer-coarse:py-2 pointer-coarse:text-sm",
        className
      )}
      {...props}
    />
  )
}

function ComboboxEmpty({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxEmptyPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxEmptyPart
      className={cn(
        "hidden w-full justify-center py-2 text-center text-sm text-muted-foreground data-empty:flex",
        className
      )}
      {...props}
    />
  )
}

function ComboboxStatus({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxStatusPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxStatusPart
      className={cn("w-full py-2 text-center text-sm text-muted-foreground empty:hidden", className)}
      {...props}
    />
  )
}

function ComboboxSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxSeparatorPart>, "className"> & { readonly className?: string }) {
  return <ComboboxSeparatorPart className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />
}

// Holds the chosen values as chips and the `ComboboxInput`, for `multiple`; the popup lines up with this box.
function ComboboxChips({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxChipsPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxChipsPart
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent bg-clip-padding px-2.5 py-1.5 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-[3px] has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1.5 data-disabled:opacity-50 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

// One chosen value. With `showRemove` (the default) it ends in a remove button named by `removeLabel`.
function ComboboxChip<T = string>({
  className,
  children,
  showRemove = true,
  removeLabel = "Remove",
  ...props
}: Omit<React.ComponentProps<typeof ComboboxChipPart<T>>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly showRemove?: boolean
  readonly removeLabel?: string
}) {
  return (
    <ComboboxChipPart<T>
      className={cn(
        "flex h-[calc(--spacing(5.5))] w-fit items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground has-data-[slot=combobox-chip-remove]:pr-0 data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
      {showRemove && <ComboboxChipRemove aria-label={removeLabel} />}
    </ComboboxChipPart>
  )
}

function ComboboxChipRemove({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxChipRemovePart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <ComboboxChipRemovePart
      className={cn(iconButtonClasses, "-ml-1 opacity-50 hover:opacity-100", className)}
      {...props}
    >
      {children ?? <XIcon className="pointer-events-none" aria-hidden="true" />}
    </ComboboxChipRemovePart>
  )
}

function ComboboxChipsOverflow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxChipsOverflowPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxChipsOverflowPart
      className={cn("text-xs font-medium whitespace-nowrap text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  /**
   * Choose from a list of options that can be narrowed by typing.
   *
   * @category constructors
   */
  Combobox,
  /**
   * Read the visible name of the combobox's input.
   *
   * @category constructors
   */
  ComboboxLabel,
  /**
   * Type a search term into the control that filters the available options.
   *
   * @category constructors
   */
  ComboboxInput,
  /**
   * Open or close the list of options from its trigger.
   *
   * @category constructors
   */
  ComboboxTrigger,
  /**
   * Empty the input and the selection in one press.
   *
   * @category constructors
   */
  ComboboxClear,
  /**
   * Browse matching options in the popup positioned against the input or the chips.
   *
   * @category constructors
   */
  ComboboxContent,
  /**
   * See which input the popup of options belongs to.
   *
   * @category constructors
   */
  ComboboxArrow,
  /**
   * Navigate the matching choices in the popup list.
   *
   * @category constructors
   */
  ComboboxList,
  /**
   * Select an option and see its selected indicator.
   *
   * @category constructors
   */
  ComboboxItem,
  /**
   * Read an option's name, with the part the search matched marked.
   *
   * @category constructors
   */
  ComboboxItemText,
  /**
   * Recognize an option by its icon, which screen readers and the search skip.
   *
   * @category constructors
   */
  ComboboxItemIcon,
  /**
   * See the check of a chosen option.
   *
   * @category constructors
   */
  ComboboxItemIndicator,
  /**
   * Browse the options supplied to the combobox as data.
   *
   * @category constructors
   */
  ComboboxItems,
  /**
   * Browse related combobox options together.
   *
   * @category constructors
   */
  ComboboxGroup,
  /**
   * Identify a group of options by its heading.
   *
   * @category constructors
   */
  ComboboxGroupLabel,
  /**
   * Learn when the search matches no available choice.
   *
   * @category constructors
   */
  ComboboxEmpty,
  /**
   * Hear that options are loading, or how many match.
   *
   * @category constructors
   */
  ComboboxStatus,
  /**
   * See where one section of choices ends and the next begins.
   *
   * @category constructors
   */
  ComboboxSeparator,
  /**
   * Review multiple selected values together beside the search input.
   *
   * @category constructors
   */
  ComboboxChips,
  /**
   * See a selected value as a chip and remove it when removal is enabled.
   *
   * @category constructors
   */
  ComboboxChip,
  /**
   * Remove a selected value from its chip.
   *
   * @category constructors
   */
  ComboboxChipRemove,
  /**
   * Learn how many chosen values do not fit on the chips' line.
   *
   * @category constructors
   */
  ComboboxChipsOverflow,
  /**
   * Read the current selection in the combobox.
   *
   * @category constructors
   */
  ComboboxValue,
  /**
   * See the chosen option's icon beside the input.
   *
   * @category constructors
   */
  ComboboxValueIcon
}
