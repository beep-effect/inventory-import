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

import { controlParts } from "@inventory/ui/ControlParts.data"
import { kitActions } from "@inventory/ui/KitActions.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"
import { buttonVariants } from "@inventory/ui/components/button"
import { InputGroup, InputGroupAddon } from "@inventory/ui/components/input-group"

const ComboboxValueHost = nativeParts.ComboboxValue.bind({ ComboboxValue: ComboboxValuePart })
const ComboboxItemsHost = nativeParts.ComboboxItems.bind({ ComboboxItems: ComboboxItemsPart })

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
  return <ComboboxLabelPart className={cn(controlParts.ComboboxLabel.className, className)} {...props} />
}

function ComboboxValue({ ...props }: React.ComponentProps<typeof ComboboxValuePart>) {
  return <ComboboxValueHost {...props} />
}

function ComboboxValueIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxValueIconPart>, "className"> & { readonly className?: string }) {
  return <ComboboxValueIconPart className={cn(controlParts.ComboboxValueIcon.className, className)} {...props} />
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
    <ComboboxTriggerPart className={cn(controlParts.ComboboxTrigger.className, className)} {...props}>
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
    <ComboboxClearPart
      aria-label={kitActions.ClearCombobox.label}
      className={cn(iconButtonClasses, className)}
      {...props}
    >
      <XIcon className={controlParts.ComboboxClearIcon.className} aria-hidden={controlParts.ComboboxClearIcon.hidden} />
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
    <InputGroup className={cn(controlParts.ComboboxInput.className, className)}>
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
      className={cn(controlParts.ComboboxContent.className, className)}
      {...props}
    />
  )
}

// An arrow on the popup's edge, centred on the input by `--arrow-offset`, on the side the popup ended up.
function ComboboxArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxArrowPart>, "className"> & { readonly className?: string }) {
  return <ComboboxArrowPart className={cn(controlParts.ComboboxArrow.className, className)} {...props} />
}

function ComboboxList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxListPart>, "className"> & { readonly className?: string }) {
  return <ComboboxListPart className={cn(controlParts.ComboboxList.className, className)} {...props} />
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
    <ComboboxItemPart<T> className={cn(controlParts.ComboboxItem.className, className)} {...props}>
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
  return <ComboboxItemTextPart className={cn(controlParts.ComboboxItemText.className, className)} {...props} />
}

function ComboboxItemIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemIconPart>, "className"> & { readonly className?: string }) {
  return <ComboboxItemIconPart className={cn(controlParts.ComboboxItemIcon.className, className)} {...props} />
}

function ComboboxItemIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemIndicatorPart>, "className"> & { readonly className?: string }) {
  return (
    <ComboboxItemIndicatorPart className={cn(controlParts.ComboboxItemIndicator.className, className)} {...props} />
  )
}

function ComboboxItems({ ...props }: React.ComponentProps<typeof ComboboxItemsPart>) {
  return <ComboboxItemsHost {...props} />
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
  return <ComboboxGroupLabelPart className={cn(controlParts.ComboboxGroupLabel.className, className)} {...props} />
}

function ComboboxEmpty({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxEmptyPart>, "className"> & { readonly className?: string }) {
  return <ComboboxEmptyPart className={cn(controlParts.ComboboxEmpty.className, className)} {...props} />
}

function ComboboxStatus({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxStatusPart>, "className"> & { readonly className?: string }) {
  return <ComboboxStatusPart className={cn(controlParts.ComboboxStatus.className, className)} {...props} />
}

function ComboboxSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxSeparatorPart>, "className"> & { readonly className?: string }) {
  return <ComboboxSeparatorPart className={cn(controlParts.ComboboxSeparator.className, className)} {...props} />
}

// Holds the chosen values as chips and the `ComboboxInput`, for `multiple`; the popup lines up with this box.
function ComboboxChips({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxChipsPart>, "className"> & { readonly className?: string }) {
  return <ComboboxChipsPart className={cn(controlParts.ComboboxChips.className, className)} {...props} />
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
    <ComboboxChipPart<T> className={cn(controlParts.ComboboxChip.className, className)} {...props}>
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
      className={cn(iconButtonClasses, controlParts.ComboboxChipRemove.className, className)}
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
    <ComboboxChipsOverflowPart className={cn(controlParts.ComboboxChipsOverflow.className, className)} {...props} />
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
