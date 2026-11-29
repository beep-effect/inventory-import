// Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4); no longer as its registry has it.
// Each bar on screen is one instance, made for its `useId` (`actionBarInstance`): what the latest draw was handed for
// Escape (upstream's `useValueAsRef`) and the root's ref callback, which adds the document's Escape listener when React
// hands it the bar's element (only while the bar is open, since only then is it drawn) and removes it when React takes
// the element back, where upstream had an effect on `open`. Each group is one too (`focusGroup`, for the group's
// `useId`): its roving tab stop, whether Shift+Tab is leaving it and how many items can take the focus are atoms of that
// group, and the items it holds are filed by each item's ref callback (kept per item while its `disabled` is the same,
// so React calls it again only when that changes), where upstream had a layout effect. A ref callback composed with a
// caller's own ref is kept the same way (`composedRefs`), in place of Radix's internal `useComposedRefs`.
// `ActionBarContext` stays React context, read with `useContext` in one place: it carries what the bar was drawn with
// (and, under a group, which group the parts are drawn in) down to its parts, which an atom could hold only if written
// during that draw or after it (batch 1, `faceted.tsx`). Upstream's second context, the group's focus state, is gone:
// the group hands its id down the same context and the items read the group's atoms.
"use client"

import { useAtomValue } from "@effect/atom-react"
import { cn } from "cn"
import * as A from "effect/Array"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type Ref,
  type RefCallback,
  // oxlint-disable-next-line no-restricted-imports -- the parts read what the bar was drawn with (file header)
  useContext,
  useId
} from "react"
import { createPortal } from "react-dom"

import { Button } from "@inventory/ui/components/button"
import { type Keep, keepOne } from "@inventory/ui/components/data-grid/data-grid-state"

const ROOT_NAME = "ActionBar"
const GROUP_NAME = "ActionBarGroup"
const ITEM_NAME = "ActionBarItem"
const CLOSE_NAME = "ActionBarClose"
const SEPARATOR_NAME = "ActionBarSeparator"
const ITEM_SELECT = "actionbar.itemSelect"
const ENTRY_FOCUS = "actionbarFocusGroup.onEntryFocus"
const EVENT_OPTIONS = { bubbles: false, cancelable: true }

type Direction = "ltr" | "rtl"
type Orientation = "horizontal" | "vertical"

interface DivProps extends ComponentProps<"div"> {
  asChild?: boolean
}

type RootElement = ComponentRef<typeof ActionBar>
type ItemElement = ComponentRef<typeof ActionBarItem>
type CloseElement = ComponentRef<typeof ActionBarClose>

function focusFirst(candidates: ReadonlyArray<HTMLElement>, preventScroll = false) {
  const PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement
  for (const candidate of candidates) {
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT) return
    candidate.focus({ preventScroll })
    if (document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT) return
  }
}

/** The list from `startIndex` on, then what came before it: upstream's `wrapArray`, for 0 <= startIndex <= length. */
function wrapArray<T>(array: ReadonlyArray<T>, startIndex: number): ReadonlyArray<T> {
  return A.appendAll(A.drop(array, startIndex), A.take(array, startIndex))
}

function getDirectionAwareKey(key: string, dir?: Direction) {
  if (dir !== "rtl") return key
  return key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key
}

/** What the parts of one bar read: what it was drawn with, and the group they are drawn in (null outside one). */
interface ActionBarContextValue {
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly dir: Direction
  readonly orientation: Orientation
  readonly loop: boolean
  readonly group: string | null
}

const ActionBarContext = createContext<ActionBarContextValue | null>(null)

function useActionBarContext(consumerName: string) {
  const context = useContext(ActionBarContext)
  if (context === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  }
  return context
}

/** The group a part is drawn in: an item outside a group is refused, as upstream's focus context refused it. */
function groupOf(context: ActionBarContextValue, consumerName: string) {
  if (context.group === null) {
    throw new Error(`\`${consumerName}\` must be used within \`FocusProvider\``)
  }
  return context.group
}

type Cleanup = () => void

function setRef<T>(ref: Ref<T>, value: T | null): Cleanup | undefined {
  if (typeof ref === "function") {
    const cleanup = ref(value)
    return typeof cleanup === "function" ? cleanup : undefined
  }
  if (ref !== null) ref.current = value
  return undefined
}

/**
 * The caller's ref and a part's own ref callback, as one ref callback: the same function while both are, as Radix's
 * `useComposedRefs` gave. A cleanup one of them returns runs when the element goes; a ref that returned none is set to
 * null. One cache for each kind of element.
 */
function composedRefs<T>() {
  const kept = new WeakMap<RefCallback<T>, WeakMap<object, RefCallback<T>>>()
  return (ref: Ref<T> | undefined, own: RefCallback<T>): Ref<T> => {
    if (ref === null || ref === undefined) return own
    const byRef = kept.get(own) ?? new WeakMap<object, RefCallback<T>>()
    kept.set(own, byRef)
    const known = byRef.get(ref)
    if (known !== undefined) return known
    const refs: ReadonlyArray<Ref<T>> = [ref, own]
    const composed: RefCallback<T> = (node) => {
      const set = A.map(refs, (each) => ({ ref: each, cleanup: setRef(each, node) }))
      return () => {
        for (const { ref: each, cleanup } of set) {
          if (cleanup !== undefined) cleanup()
          else setRef(each, null)
        }
      }
    }
    byRef.set(ref, composed)
    return composed
  }
}

const composeRootRef = composedRefs<RootElement>()
const composeItemRef = composedRefs<ItemElement>()

/** What the latest draw of a bar was handed for Escape, which the document's listener reads when a key comes. */
interface EscapeHandlers {
  readonly onEscapeKeyDown: ((event: KeyboardEvent) => void) | undefined
  readonly onOpenChange: ((open: boolean) => void) | undefined
}

/** One bar on screen: what its listener reads, its root's ref callback, and the slot that keeps its context value. */
interface Bar {
  readonly drawn: MutableRef.MutableRef<EscapeHandlers>
  readonly onScreen: RefCallback<RootElement>
  readonly keepContext: Keep<ActionBarContextValue>
}

function makeBar(): Bar {
  const drawn = MutableRef.make<EscapeHandlers>({ onEscapeKeyDown: undefined, onOpenChange: undefined })
  const onScreen: RefCallback<RootElement> = (node) => {
    if (node === null) return undefined
    const ownerDocument = node.ownerDocument

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        const handlers = MutableRef.get(drawn)
        handlers.onEscapeKeyDown?.(event)
        if (!event.defaultPrevented) {
          handlers.onOpenChange?.(false)
        }
      }
    }

    ownerDocument.addEventListener("keydown", onKeyDown)
    return () => ownerDocument.removeEventListener("keydown", onKeyDown)
  }
  return { drawn, onScreen, keepContext: keepOne() }
}

/**
 * One bar on screen, made for its `useId`, and let go a second after nothing reads it: long enough that the time
 * between a draw and its commit never makes it anew, which would hand the root a second instance's ref callback.
 */
const actionBarInstance = Atom.family((_instance: string) =>
  Atom.readable((): Bar => makeBar()).pipe(Atom.setIdleTTL("1 second"))
)

/** Which item of one group takes the focus when the group is tabbed into (its `useId`): none until one is focused. */
const groupTabStop = Atom.family((_group: string) => Atom.make<string | null>(null).pipe(Atom.setIdleTTL("1 second")))

/** Whether Shift+Tab is taking the focus out of one group, so the group itself does not catch it on the way. */
const groupTabbingBackOut = Atom.family((_group: string) => Atom.make(false).pipe(Atom.setIdleTTL("1 second")))

/** How many items of one group can take the focus: with none, the group is not a tab stop. */
const groupFocusableCount = Atom.family((_group: string) => Atom.make(0).pipe(Atom.setIdleTTL("1 second")))

/** One item of a group, filed while its element is on screen. */
interface GroupItem {
  readonly id: string
  readonly node: ItemElement
  readonly disabled: boolean
}

/** An item's ref callback, kept while its `disabled` is the same. */
interface ItemRef {
  readonly disabled: boolean
  readonly ref: RefCallback<ItemElement>
}

/** One group on screen: its items, their ref callbacks, whether the next focus is a press, and its context slot. */
interface FocusGroup {
  readonly id: string
  readonly registry: AtomRegistry.AtomRegistry
  readonly items: MutableHashMap.MutableHashMap<string, GroupItem>
  readonly itemRefs: MutableHashMap.MutableHashMap<string, ItemRef>
  readonly clickFocus: MutableRef.MutableRef<boolean>
  readonly keepContext: Keep<ActionBarContextValue>
}

/** One group on screen, made for its `useId`, and let go a second after nothing reads it (as `actionBarInstance`). */
const focusGroup = Atom.family((id: string) =>
  Atom.readable((get): FocusGroup => ({
    id,
    registry: get.registry,
    items: MutableHashMap.empty(),
    itemRefs: MutableHashMap.empty(),
    clickFocus: MutableRef.make(false),
    keepContext: keepOne()
  })).pipe(Atom.setIdleTTL("1 second"))
)

const byDocumentPosition = Order.make<GroupItem>((a, b) => {
  const position = a.node.compareDocumentPosition(b.node)
  if ((position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
    return -1
  }
  if ((position & Node.DOCUMENT_POSITION_PRECEDING) !== 0) {
    return 1
  }
  return 0
})

/** The group's items on screen, in the order they stand in the page. */
function getItems(group: FocusGroup): ReadonlyArray<GroupItem> {
  return A.sort(MutableHashMap.values(group.items), byDocumentPosition)
}

/**
 * An item's ref callback: it files the item with its group, and counts it when it can take the focus, while its
 * element is on screen, where upstream did both in a layout effect. The same function while `disabled` is the same.
 */
function itemRefOf(group: FocusGroup, id: string, disabled: boolean): RefCallback<ItemElement> {
  const kept = MutableHashMap.get(group.itemRefs, id)
  if (O.isSome(kept) && kept.value.disabled === disabled) return kept.value.ref
  const entry: ItemRef = {
    disabled,
    ref: (node) => {
      if (node === null) return undefined
      MutableHashMap.set(group.itemRefs, id, entry)
      MutableHashMap.set(group.items, id, { id, node, disabled })
      if (!disabled) group.registry.update(groupFocusableCount(group.id), (count) => count + 1)
      return () => {
        MutableHashMap.remove(group.items, id)
        if (!disabled) group.registry.update(groupFocusableCount(group.id), (count) => count - 1)
        if (O.exists(MutableHashMap.get(group.itemRefs, id), (each) => each === entry)) {
          MutableHashMap.remove(group.itemRefs, id)
        }
      }
    }
  }
  MutableHashMap.set(group.itemRefs, id, entry)
  return entry.ref
}

interface ActionBarProps extends DivProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onEscapeKeyDown?: (event: KeyboardEvent) => void
  align?: "start" | "center" | "end"
  alignOffset?: number
  side?: "top" | "bottom"
  sideOffset?: number
  portalContainer?: Element | DocumentFragment | null
  dir?: Direction
  orientation?: Orientation
  loop?: boolean
}

function ActionBar(props: ActionBarProps) {
  const {
    open = false,
    onOpenChange,
    onEscapeKeyDown,
    side = "bottom",
    alignOffset = 0,
    align = "center",
    sideOffset = 16,
    portalContainer: portalContainerProp,
    dir: dirProp,
    orientation = "horizontal",
    loop = true,
    className,
    style,
    ref,
    asChild,
    ...rootProps
  } = props

  const bar = useAtomValue(actionBarInstance(useId()))
  MutableRef.set(bar.drawn, { onEscapeKeyDown, onOpenChange })

  const dir = DirectionPrimitive.useDirection(dirProp)

  const contextValue = bar.keepContext([onOpenChange, dir, orientation, loop], (): ActionBarContextValue => ({
    onOpenChange,
    dir,
    orientation,
    loop,
    group: null
  }))

  // Upstream asked `useSyncExternalStore` whether it was drawn on a server, where there is no page to portal into.
  // This app is drawn only in the browser, so the page's body is there from the first draw (as `sortable.tsx`).
  const portalContainer = portalContainerProp ?? globalThis.document?.body ?? null

  if (!portalContainer || !open) return null

  const RootPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ActionBarContext.Provider value={contextValue}>
      {createPortal(
        <RootPrimitive
          role="toolbar"
          aria-orientation={orientation}
          data-slot="action-bar"
          data-side={side}
          data-align={align}
          data-orientation={orientation}
          dir={dir}
          {...rootProps}
          ref={composeRootRef(ref, bar.onScreen)}
          className={cn(
            // Local patch: this project's radius, and on a phone the bar wraps inside the screen instead of running off it.
            "fixed z-50 max-w-[calc(100vw-1rem)] animate-in rounded-lg border bg-card duration-250 fade-in-0 outline-none zoom-in-95 [animation-timing-function:cubic-bezier(0.16,1,0.3,1)] data-[side=bottom]:slide-in-from-bottom-4 data-[side=top]:slide-in-from-top-4 motion-reduce:animate-none motion-reduce:transition-none",
            orientation === "horizontal"
              ? "flex w-max flex-row flex-wrap items-center justify-center gap-2 px-2 py-1.5"
              : "flex flex-col items-start gap-2 px-1.5 py-2",
            className
          )}
          style={{
            [side]: `${sideOffset}px`,
            ...(align === "center" && {
              left: "50%",
              translate: "-50% 0"
            }),
            ...(align === "start" && { left: `${alignOffset}px` }),
            ...(align === "end" && { right: `${alignOffset}px` }),
            ...style
          }}
        />,
        portalContainer
      )}
    </ActionBarContext.Provider>
  )
}

function ActionBarSelection(props: DivProps) {
  const { className, asChild, ...selectionProps } = props

  const SelectionPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <SelectionPrimitive
      data-slot="action-bar-selection"
      {...selectionProps}
      className={cn("flex items-center gap-1 rounded-sm border px-2 py-1 text-sm font-medium tabular-nums", className)}
    />
  )
}

function ActionBarGroup(props: DivProps) {
  const {
    onBlur: onBlurProp,
    onFocus: onFocusProp,
    onMouseDown: onMouseDownProp,
    className,
    asChild,
    ref,
    ...groupProps
  } = props

  const context = useActionBarContext(GROUP_NAME)
  const { dir, orientation } = context
  const group = useAtomValue(focusGroup(useId()))
  const isTabbingBackOut = useAtomValue(groupTabbingBackOut(group.id))
  const focusableItemCount = useAtomValue(groupFocusableCount(group.id))

  const groupContext = group.keepContext([context, group.id], (): ActionBarContextValue => ({
    ...context,
    group: group.id
  }))

  const onBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    onBlurProp?.(event)
    if (event.defaultPrevented) return

    group.registry.set(groupTabbingBackOut(group.id), false)
  }

  const onFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    const isKeyboardFocus = !MutableRef.get(group.clickFocus)
    if (event.target === event.currentTarget && isKeyboardFocus && !isTabbingBackOut) {
      const entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS)
      event.currentTarget.dispatchEvent(entryFocusEvent)

      if (!entryFocusEvent.defaultPrevented) {
        const tabStopId = group.registry.get(groupTabStop(group.id))
        const items = A.filter(getItems(group), (item) => !item.disabled)
        const currentItem = A.filter(items, (item) => item.id === tabStopId)

        const candidates = A.map(A.appendAll(currentItem, items), (item) => item.node)
        focusFirst(candidates, false)
      }
    }
    MutableRef.set(group.clickFocus, false)
  }

  const onMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    MutableRef.set(group.clickFocus, true)
  }

  const GroupPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ActionBarContext.Provider value={groupContext}>
      <GroupPrimitive
        role="group"
        data-slot="action-bar-group"
        data-orientation={orientation}
        dir={dir}
        tabIndex={isTabbingBackOut || focusableItemCount === 0 ? -1 : 0}
        {...groupProps}
        ref={ref}
        className={cn(
          "flex gap-2 outline-none",
          orientation === "horizontal" ? "flex-wrap items-center justify-center" : "w-full flex-col items-start",
          className
        )}
        onBlur={onBlur}
        onFocus={onFocus}
        onMouseDown={onMouseDown}
      />
    </ActionBarContext.Provider>
  )
}

interface ActionBarItemProps extends Omit<ComponentProps<typeof Button>, "onSelect"> {
  onSelect?: (event: Event) => void
}

function ActionBarItem(props: ActionBarItemProps) {
  const {
    onSelect,
    onClick: onClickProp,
    onFocus: onFocusProp,
    onKeyDown: onKeyDownProp,
    onMouseDown: onMouseDownProp,
    className,
    disabled,
    ref,
    ...itemProps
  } = props

  const context = useActionBarContext(ITEM_NAME)
  const { onOpenChange, dir, orientation, loop } = context
  const group = useAtomValue(focusGroup(groupOf(context, ITEM_NAME)))
  const tabStopId = useAtomValue(groupTabStop(group.id))

  const itemId = useId()
  const isTabStop = tabStopId === itemId
  const itemRef = itemRefOf(group, itemId, disabled === true)

  const onClick = (event: ReactMouseEvent<ItemElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    const item = event.currentTarget

    const itemSelectEvent = new CustomEvent(ITEM_SELECT, {
      bubbles: true,
      cancelable: true
    })

    item.addEventListener(ITEM_SELECT, (event) => onSelect?.(event), {
      once: true
    })

    item.dispatchEvent(itemSelectEvent)

    if (!itemSelectEvent.defaultPrevented) {
      onOpenChange?.(false)
    }
  }

  const onFocus = (event: ReactFocusEvent<ItemElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    group.registry.set(groupTabStop(group.id), itemId)
  }

  const onKeyDown = (event: ReactKeyboardEvent<ItemElement>) => {
    onKeyDownProp?.(event)
    if (event.defaultPrevented) return

    if (event.key === "Tab" && event.shiftKey) {
      group.registry.set(groupTabbingBackOut(group.id), true)
      return
    }

    if (event.target !== event.currentTarget) return

    const key = getDirectionAwareKey(event.key, dir)
    let focusIntent: "first" | "last" | "prev" | "next" | undefined

    if (orientation === "horizontal") {
      if (key === "ArrowLeft") focusIntent = "prev"
      else if (key === "ArrowRight") focusIntent = "next"
      else if (key === "Home") focusIntent = "first"
      else if (key === "End") focusIntent = "last"
    } else {
      if (key === "ArrowUp") focusIntent = "prev"
      else if (key === "ArrowDown") focusIntent = "next"
      else if (key === "Home") focusIntent = "first"
      else if (key === "End") focusIntent = "last"
    }

    if (focusIntent !== undefined) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      event.preventDefault()

      const items = A.filter(getItems(group), (item) => !item.disabled)
      let candidates: ReadonlyArray<ItemElement> = A.map(items, (item) => item.node)

      if (focusIntent === "last") {
        candidates = A.reverse(candidates)
      } else if (focusIntent === "prev" || focusIntent === "next") {
        if (focusIntent === "prev") candidates = A.reverse(candidates)
        const target = event.currentTarget
        const currentIndex = O.getOrElse(
          A.findFirstIndex(candidates, (node) => node === target),
          () => -1
        )
        candidates = loop ? wrapArray(candidates, currentIndex + 1) : A.drop(candidates, currentIndex + 1)
      }

      const focusNext = candidates
      queueMicrotask(() => focusFirst(focusNext))
    }
  }

  const onMouseDown = (event: ReactMouseEvent<ItemElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    if (disabled) {
      event.preventDefault()
    } else {
      group.registry.set(groupTabStop(group.id), itemId)
    }
  }

  return (
    <Button
      type="button"
      data-slot="action-bar-item"
      variant="secondary"
      size="sm"
      disabled={disabled}
      tabIndex={isTabStop ? 0 : -1}
      {...itemProps}
      className={cn(orientation === "vertical" && "w-full", className)}
      ref={composeItemRef(ref, itemRef)}
      onClick={onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
    />
  )
}

interface ActionBarCloseProps extends ComponentProps<"button"> {
  asChild?: boolean
}

function ActionBarClose(props: ActionBarCloseProps) {
  const { asChild, className, onClick, ...closeProps } = props

  const { onOpenChange } = useActionBarContext(CLOSE_NAME)

  const onCloseClick = (event: ReactMouseEvent<CloseElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return

    onOpenChange?.(false)
  }

  const ClosePrimitive = asChild ? SlotPrimitive.Slot : "button"

  return (
    <ClosePrimitive
      type="button"
      data-slot="action-bar-close"
      {...closeProps}
      className={cn(
        "rounded-md opacity-70 outline-none hover:opacity-100 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        className
      )}
      onClick={onCloseClick}
    />
  )
}

interface ActionBarSeparatorProps extends DivProps {
  orientation?: Orientation
}

function ActionBarSeparator(props: ActionBarSeparatorProps) {
  const { orientation: orientationProp, asChild, className, ...separatorProps } = props

  const context = useActionBarContext(SEPARATOR_NAME)
  const orientation = orientationProp ?? context.orientation

  const SeparatorPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <SeparatorPrimitive
      role="separator"
      aria-orientation={orientation}
      aria-hidden="true"
      data-slot="action-bar-separator"
      {...separatorProps}
      className={cn(
        "bg-border in-data-[slot=action-bar-selection]:ml-0.5 in-data-[slot=action-bar-selection]:h-4 in-data-[slot=action-bar-selection]:w-px",
        orientation === "horizontal" ? "h-6 w-px" : "h-px w-full",
        className
      )}
    />
  )
}

export {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarItem,
  type ActionBarProps,
  ActionBarSelection,
  ActionBarSeparator
}
