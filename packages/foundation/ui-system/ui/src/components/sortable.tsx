/**
 * A sortable list on ui-sdk's `createReorder`: drag an item, or its handle, into place, or move it with the keyboard.
 *
 * **Details**
 *
 * The order lives in the primitive's state as the items' keys. While an item moves, the list shows a draft order and
 * a copy of the item follows the pointer above the page; the new order reaches `onValueChange` once, on the drop.
 * The items keep the order the caller renders them in: each one takes its place in the draft through the CSS
 * `order` the item writes, so the content should lay its items out with flex or grid.
 *
 * Keyboard: focus a handle (or an item drawn as its own handle), press Space to pick it up, the arrows, Home and End
 * to move it, Space to drop it and Escape to put it back.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { ChangeDetails, ReorderDraft, ReorderOrientation, ReorderReason } from "@ui-sdk/core"
import { createChange, createReorder, definePrimitive } from "@ui-sdk/core"
import { createParts } from "@ui-sdk/react/primitive"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import * as React from "react"

import { kitChoices } from "@inventory/ui/KitChoices.data"

type SortableChangeDetails = ChangeDetails<ReorderReason>

type SortableOptions = {
  value?: string[]
  defaultValue?: string[]
  onValueChange?: ((value: string[], details: SortableChangeDetails) => void) | undefined
  /** How the items run, which picks the arrows and how a drag finds its place. */
  orientation?: ReorderOrientation
  /** Stops every item from being picked up. */
  disabled?: boolean
  /** The name screen readers hear for an item; its text when this gives none. */
  label?: (key: string) => string | undefined
}

type SortableState = {
  value: string[]
  moving: ReorderDraft | null
}

type ItemProps = {
  value: string
  disabled?: boolean
  /** The whole item is its own drag handle. */
  asHandle?: boolean
}

type HandleProps = {
  /** Left out, it is the enclosing item's value. */
  value?: string
  disabled?: boolean
}

function startOf(options: SortableOptions): SortableState {
  return { value: options.value ?? options.defaultValue ?? [], moving: null }
}

/** The item's place in the order on screen (the draft's while an item moves), as the CSS `order` of a flex item. */
function placeStyle(input: { readonly order: ReadonlyArray<string>; readonly key: string; readonly handle: boolean }) {
  const place = O.match(
    A.findFirstIndex(input.order, (key) => key === input.key),
    {
      onNone: () => "",
      onSome: (index) => `order:${index};`
    }
  )
  return `${place}${input.handle ? "touch-action:none;" : ""}`
}

const sortable = definePrimitive({
  name: "sortable",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    orientation: "string",
    disabled: "boolean",
    label: "callback"
  },
  controlled: ["value"],
  state: startOf,
  sync: (options: SortableOptions): Partial<SortableState> =>
    options.value === undefined ? {} : { value: options.value },
  api: (context) => {
    const change = createChange(context)
    return {
      reorder: createReorder<SortableState, ItemProps>(context, {
        slot: "item",
        key: "value",
        draft: "moving",
        set: (value, details) => change("value", value, details),
        orientation: () => context.options().orientation ?? "vertical",
        preview: true,
        disabled: (item) => context.options().disabled === true || item.props.disabled === true,
        label: (key) => context.options().label?.(key)
      })
    }
  },
  slots: (slot) => ({
    content: slot({ role: "list" }),
    item: slot<ItemProps>({
      props: { value: "string", disabled: "boolean", asHandle: "boolean" },
      role: "listitem",
      attrs: (state, { key, props, api }) => ({
        tabindex: props.asHandle === true ? "0" : undefined,
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
        "data-disabled": props.disabled === true ? "" : undefined,
        style: placeStyle({ order: api.reorder.order(state), key, handle: props.asHandle === true })
      }),
      on: {
        keydown: (event, { api, key, props }) => {
          if (props.asHandle === true) api.reorder.keydown(event, key)
        },
        pointerdown: (event, { api, key, props }) => {
          if (props.asHandle === true) api.reorder.pointerdown(event, key)
        }
      },
      bind: (el, part) => part.api.reorder.bind(el, part)
    }),
    "item-handle": slot<HandleProps>({
      props: { value: { kind: "string", from: "item" }, disabled: { kind: "boolean", from: "item" } },
      role: "button",
      focus: "native",
      press: { none: "A handle picks its item up on Space or Enter and a drag; a click does nothing." },
      attrs: (state, { key, props, api }) => ({
        type: "button",
        disabled: props.disabled === true ? "" : undefined,
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
        "data-disabled": props.disabled === true ? "" : undefined,
        style: "touch-action:none;"
      }),
      on: {
        keydown: (event, { api, key }) => {
          api.reorder.keydown(event, key)
        },
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key)
      }
    })
  })
})

const {
  Root: SortableRoot,
  Content: ContentPart,
  Item: ItemPart,
  ItemHandle: ItemHandlePart
} = createParts(sortable, { content: "div", item: "div", "item-handle": "button" })

interface GetItemValue<T> {
  /** The key of an item, such as `(item) => item.id`. Required for a list of objects. */
  readonly getItemValue: (item: T) => string
}

type SortableProps<T> = (T extends object ? GetItemValue<T> : Partial<GetItemValue<T>>) & {
  readonly value: ReadonlyArray<T>
  /** Runs once an item is dropped somewhere new, with the items in their new order. */
  readonly onValueChange?: ((items: T[], details: SortableChangeDetails) => void) | undefined
  readonly orientation?: ReorderOrientation
  readonly disabled?: boolean
  readonly label?: (key: string) => string | undefined
  readonly children?: React.ReactNode
}

function Sortable<T>(props: SortableProps<T>) {
  const { value, onValueChange, getItemValue, orientation = "vertical", disabled = false, label, children } = props
  const keyOf = (item: T): string => (getItemValue === undefined ? String(item) : getItemValue(item))

  return (
    <SortableRoot
      value={A.map(value, keyOf)}
      onValueChange={(keys, details) => {
        if (onValueChange === undefined) return
        const items = A.getSomes(A.map(keys, (key) => A.findFirst(value, (item) => keyOf(item) === key)))
        onValueChange(items, details)
      }}
      orientation={orientation}
      disabled={disabled}
      {...(label === undefined ? {} : { label })}
    >
      {children}
    </SortableRoot>
  )
}

const sortableContentVariants = cva("", {
  variants: {
    layout: kitChoices.sortableContentLayout.bind({
      default: "",
      list: "flex max-h-75 flex-col gap-2 overflow-y-auto p-1",
      filterGrid:
        "grid max-h-75 grid-cols-filter-row gap-x-2 gap-y-2 overflow-y-auto p-1 max-md:max-h-filter-list max-md:grid-cols-filter-row-narrow max-md:gap-y-4"
    })
  },
  defaultVariants: { layout: kitChoices.sortableContentLayout.initial }
})

function SortableContent({
  className,
  layout = "default",
  ...props
}: Omit<React.ComponentProps<typeof ContentPart>, "className"> &
  VariantProps<typeof sortableContentVariants> & { readonly className?: string }) {
  return <ContentPart className={cn(sortableContentVariants({ layout }), className)} {...props} />
}

const sortableItemVariants = cva("", {
  variants: {
    layout: kitChoices.sortableItemLayout.bind({
      default: "",
      row: "flex items-center gap-2",
      filterRow: "col-span-full grid grid-cols-subgrid items-center gap-y-2"
    })
  },
  defaultVariants: { layout: kitChoices.sortableItemLayout.initial }
})

function SortableItem({
  className,
  layout = "default",
  asHandle = false,
  ...props
}: Omit<React.ComponentProps<typeof ItemPart>, "className"> &
  VariantProps<typeof sortableItemVariants> & { readonly className?: string }) {
  return (
    <ItemPart
      asHandle={asHandle}
      className={cn(
        "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden data-dragging:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
        asHandle && "cursor-grab touch-none select-none data-dragging:cursor-grabbing",
        sortableItemVariants({ layout }),
        className
      )}
      {...props}
    />
  )
}

function SortableItemHandle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ItemHandlePart>, "className"> & { readonly className?: string }) {
  return (
    <ItemHandlePart
      className={cn(
        "cursor-grab select-none disabled:pointer-events-none disabled:opacity-50 data-dragging:cursor-grabbing",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Reorder a collection by moving its items into new positions.
   *
   * @category constructors
   */
  Sortable,
  /**
   * Browse the items in one sortable collection.
   *
   * @category constructors
   */
  SortableContent,
  /**
   * Move one item relative to its neighbors.
   *
   * @category constructors
   */
  SortableItem,
  /**
   * Start moving an item using its dedicated drag handle.
   *
   * @category constructors
   */
  SortableItemHandle,
  /**
   * Configures the sortable collection, item identities and reorder callbacks.
   *
   * @category models
   */
  type SortableProps
}
