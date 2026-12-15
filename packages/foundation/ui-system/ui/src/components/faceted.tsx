/**
 * A faceted selector: a button that shows the chosen values and opens a searchable list of checkable options.
 *
 * **Details**
 *
 * It is ui-sdk's Select with `multiple` (or without, for one value) and a `SelectInput` in its popup. The value is the
 * chosen item's value, `null` when single and empty, and an array with `multiple`; the select holds it while the
 * caller does not, and filters the list as the person types.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"

import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import {
  SelectClear as SelectClearPart,
  SelectContent as SelectContentPart,
  SelectEmpty as SelectEmptyPart,
  SelectGroupLabel as SelectGroupLabelPart,
  SelectGroup as SelectGroupPart,
  SelectInput as SelectInputPart,
  SelectItemIndicator as SelectItemIndicatorPart,
  SelectItem as SelectItemPart,
  SelectList as SelectListPart,
  Select as SelectPart,
  SelectSeparator as SelectSeparatorPart,
  SelectStatus as SelectStatusPart,
  SelectTrigger as SelectTriggerPart,
  SelectValue as SelectValuePart
} from "@ui-sdk/react/select"
import { cn } from "cn"
import { Check, ChevronDown, SearchIcon } from "lucide-react"

import { controlParts } from "@inventory/ui/ControlParts.data"

// The root renders no element and takes the select's options (`value`, `defaultValue`, `onValueChange`, `multiple`,
// `open`, `onOpenChange`, `items`, `query`, `onQueryChange`, `filter`, `loop`, ...). It is ui-sdk's own, so its types
// still infer the value type and `multiple`. Pass the choices as `items` so the trigger shows their labels before the
// list first opens.
const Faceted = SelectPart

function FacetedTrigger({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectTriggerPart>, "className"> & { readonly className?: string }) {
  return <SelectTriggerPart className={cn(controlParts.FacetedTrigger.className, className)} {...props} />
}

// What the trigger shows by default: up to two chosen labels as badges, "3 selected" past two, the one label of a
// single choice, or the placeholder; then a chevron. A children function receives ui-sdk's state instead
// (`{ value, label, labels, placeholder }`, `placeholder` true while nothing is chosen).
function FacetedValue({
  className,
  placeholder = "Select options...",
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectValuePart>, "className" | "placeholder"> & {
  readonly className?: string
  readonly placeholder?: string
}) {
  return (
    <SelectValuePart
      placeholder={placeholder}
      className={cn(controlParts.FacetedValue.className, className)}
      {...props}
    >
      {children ??
        ((state) => (
          <>
            {A.isArray(state.value) && A.isReadonlyArrayNonEmpty(state.labels) ? (
              <FacetedBadgeList className="min-w-0 flex-nowrap">
                {state.labels.length > 2 ? (
                  <FacetedBadge>
                    <bdi>{state.labels.length} selected</bdi>
                  </FacetedBadge>
                ) : (
                  A.map(state.labels, (label) => (
                    <FacetedBadge key={label}>
                      <bdi className="truncate">{label}</bdi>
                    </FacetedBadge>
                  ))
                )}
              </FacetedBadgeList>
            ) : (
              <bdi className="truncate">{state.placeholder ? placeholder : state.label}</bdi>
            )}
            <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        ))}
    </SelectValuePart>
  )
}

function FacetedBadgeList({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="faceted-badge-list" className={cn(controlParts.FacetedBadgeList.className, className)} {...props} />
  )
}

function FacetedBadge({
  className,
  render,
  ...props
}: React.ComponentProps<"span"> & { readonly render?: RenderProp | undefined }) {
  return renderElement(
    "span",
    {
      "data-slot": "faceted-badge",
      className: cn(
        "flex h-[calc(--spacing(5.25))] w-fit max-w-full min-w-0 items-center justify-center gap-1 rounded-sm bg-input/60 px-1.5 text-xs font-medium whitespace-nowrap text-foreground [&_svg]:pointer-events-none [&_svg]:size-3 [&_svg]:shrink-0",
        className
      ),
      ...props
    },
    render
  )
}

// The popup, under the trigger at its start (`alignItemWithTrigger` off by default here). Select content keeps the
// browser's popover box, so our border, background and padding override it; `--available-height` does not inherit,
// so it is copied to `--list-height` for the list to scroll inside the window.
function FacetedContent({
  className,
  align = "start",
  sideOffset = 4,
  alignItemWithTrigger = false,
  ...props
}: Omit<React.ComponentProps<typeof SelectContentPart>, "className"> & { readonly className?: string }) {
  return (
    <SelectContentPart
      align={align}
      sideOffset={sideOffset}
      alignItemWithTrigger={alignItemWithTrigger}
      className={cn(controlParts.FacetedContent.className, className)}
      {...props}
    />
  )
}

// The search field: focus stays in it while the arrow keys move the highlight. Its name defaults to its placeholder.
// `variant="line"` draws it edge to edge under a hairline, `"default"` as the command palette's field.
function FacetedInput({
  variant = "default",
  className,
  placeholder,
  "aria-label": ariaLabel,
  ...props
}: Omit<React.ComponentProps<typeof SelectInputPart>, "className"> & {
  readonly className?: string
  readonly variant?: "default" | "line"
}) {
  return (
    <div
      data-slot="faceted-input-wrapper"
      data-variant={variant}
      className={cn(controlParts.FacetedInput.className, variant === "line" ? "-mx-0.5 -mt-0.5 mb-0.5 px-3.5" : "px-3")}
    >
      <SearchIcon
        className={cn("size-4 shrink-0", variant === "line" ? "text-muted-foreground" : "opacity-50")}
        aria-hidden="true"
      />
      <SelectInputPart
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn(
          "h-full w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
}

function FacetedList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectListPart>, "className"> & { readonly className?: string }) {
  return <SelectListPart className={cn(controlParts.FacetedList.className, className)} {...props} />
}

// Shown while no item matches the search, and announced when it appears.
function FacetedEmpty({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectEmptyPart>, "className"> & { readonly className?: string }) {
  return <SelectEmptyPart className={cn(controlParts.FacetedEmpty.className, className)} {...props} />
}

// A polite live region: pass `status="loading"` on `Faceted` and put the loading words here.
function FacetedLoading({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectStatusPart>, "className"> & { readonly className?: string }) {
  return <SelectStatusPart className={cn(controlParts.FacetedLoading.className, className)} {...props} />
}

// A group of items, hidden while none of them matches. `heading` renders the `SelectGroupLabel` that names it.
function FacetedGroup({
  className,
  heading,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectGroupPart>, "className" | "children"> & {
  readonly className?: string
  readonly heading?: React.ReactNode
  readonly children?: React.ReactNode
}) {
  return (
    <SelectGroupPart className={cn(controlParts.FacetedGroup.className, className)} {...props}>
      {heading !== undefined && (
        <SelectGroupLabelPart className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
          {heading}
        </SelectGroupLabelPart>
      )}
      {children}
    </SelectGroupPart>
  )
}

// One option: choosing it toggles it with `multiple`, or chooses it alone. `data-highlighted` follows the keyboard and
// the pointer while focus stays in the search field; `data-selected` marks a chosen one.
function FacetedItem<T = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectItemPart<T>>, "className"> & { readonly className?: string }) {
  return <SelectItemPart<T> className={cn(controlParts.FacetedItem.className, className)} {...props} />
}

// The check of a chosen item, at the item's end. Children (a count) show in its place while the item is not chosen.
function FacetedItemIndicator({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectItemIndicatorPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <>
      {children != null && (
        <span data-slot="faceted-item-count" className={controlParts.FacetedItemIndicator.className}>
          {children}
        </span>
      )}
      <SelectItemIndicatorPart className={cn("ml-auto flex items-center justify-center", className)} {...props}>
        <Check aria-hidden="true" />
      </SelectItemIndicatorPart>
    </>
  )
}

// Chooses nothing. ui-sdk shows it only while something is chosen; a hairline above sets it apart from the items.
function FacetedClear({
  className,
  children = "Clear",
  ...props
}: Omit<React.ComponentProps<typeof SelectClearPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <SelectClearPart className={cn(controlParts.FacetedClear.className, className)} {...props}>
      {children}
    </SelectClearPart>
  )
}

function FacetedSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SelectSeparatorPart>, "className"> & { readonly className?: string }) {
  return <SelectSeparatorPart className={cn(controlParts.FacetedSeparator.className, className)} {...props} />
}

export {
  /**
   * Filter by one option or by several values from the same facet.
   *
   * @category constructors
   */
  Faceted,
  /**
   * Read a selected filter value as a compact label.
   *
   * @category constructors
   */
  FacetedBadge,
  /**
   * Review the selected facet labels together.
   *
   * @category constructors
   */
  FacetedBadgeList,
  /**
   * Clear the current facet selection.
   *
   * @category constructors
   */
  FacetedClear,
  /**
   * Choose filter values from the popup attached to the facet trigger.
   *
   * @category constructors
   */
  FacetedContent,
  /**
   * See when a facet search has no matching options.
   *
   * @category constructors
   */
  FacetedEmpty,
  /**
   * Browse a related set of facet values under one heading.
   *
   * @category constructors
   */
  FacetedGroup,
  /**
   * Narrow the facet choices by typing a search term.
   *
   * @category constructors
   */
  FacetedInput,
  /**
   * Choose or deselect an individual filter value.
   *
   * @category constructors
   */
  FacetedItem,
  /**
   * Recognize an option already included in the filter.
   *
   * @category constructors
   */
  FacetedItemIndicator,
  /**
   * Navigate the current list of selectable facet values.
   *
   * @category constructors
   */
  FacetedList,
  /**
   * See that the facet options are still being loaded.
   *
   * @category constructors
   */
  FacetedLoading,
  /**
   * Distinguish adjacent groups of filter values.
   *
   * @category constructors
   */
  FacetedSeparator,
  /**
   * Open the chooser for the current facet.
   *
   * @category constructors
   */
  FacetedTrigger,
  /**
   * Read the selected facet values or the placeholder for an empty selection.
   *
   * @category constructors
   */
  FacetedValue
}
