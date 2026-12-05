/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4); no longer as its registry has it.
 * Each bar on screen is one instance, made for its `useId` (`actionBarInstance`): a box holding what the latest draw was
 * handed for Escape (upstream's `useValueAsRef`) and the caller's ref, and the root's ref callback, which adds the
 * document's Escape listener when React hands it the bar's element (only while the bar is open, since only then is it
 * drawn) and removes it when React takes the element back, where upstream had an effect on `open`. Each group is one too
 * (`focusGroup`, for the group's `useId`): its roving tab stop, whether Shift+Tab is leaving it and how many items can
 * take the focus are atoms of that group, and each item is a part of it made for the item's `useId` (`itemOf`), whose
 * ref callback files the item with its group while its element is on screen, where upstream had a layout effect. Every
 * ref callback is held by an atom for the part and the caller's ref (`drawnRefs`, `refKey`): the same function while a
 * draw hands the same ref, a new one when it hands another, so React moves the element to it in the commit. What else a ref needs from the latest draw
 * (the Escape handlers, the item's `disabled`) is in the part's box, which the draw writes; a draw that changes an
 * item's `disabled` asks for a microtask that re-counts the group. This stands in place of Radix's internal
 * `useComposedRefs`.
 * `ActionBarContext` stays React context, read with `useContext` in one place: it carries what the bar was drawn with
 * (and, under a group, which group the parts are drawn in) down to its parts, which an atom could hold only if written
 * during that draw or after it (batch 1, `faceted.tsx`). Upstream's second context, the group's focus state, is gone:
 * the group hands its id down the same context and the items read the group's atoms.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { cn } from "cn"
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import * as React from "react"
import * as ReactDOM from "react-dom"

import { Button } from "@inventory/ui/components/button"
import type { Keep } from "@inventory/ui/components/data-grid/data-grid-state"
import { drawnRefs, keepOne, refKey } from "@inventory/ui/components/data-grid/data-grid-state"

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

interface DivProps extends React.ComponentProps<"div"> {
  asChild?: boolean
}

type RootElement = React.ComponentRef<typeof ActionBar>
type ItemElement = React.ComponentRef<typeof ActionBarItem>
type CloseElement = React.ComponentRef<typeof ActionBarClose>

type FocusOptions = { readonly preventScroll?: boolean | undefined }

const focusFirst: {
  (options: FocusOptions): (candidates: ReadonlyArray<HTMLElement>) => void
  (candidates: ReadonlyArray<HTMLElement>, options: FocusOptions): void
} = dual(2, (candidates: ReadonlyArray<HTMLElement>, { preventScroll = false }: FocusOptions): void => {
  const PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement
  for (const candidate of candidates) {
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT) return
    candidate.focus({ preventScroll })
    if (document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT) return
  }
})

/** The list from `startIndex` on, then what came before it: upstream's `wrapArray`, for 0 <= startIndex <= length. */
const wrapArray: {
  (startIndex: number): <T>(array: ReadonlyArray<T>) => ReadonlyArray<T>
  <T>(array: ReadonlyArray<T>, startIndex: number): ReadonlyArray<T>
} = dual(2, <T,>(array: ReadonlyArray<T>, startIndex: number): ReadonlyArray<T> =>
  A.appendAll(A.drop(array, startIndex), A.take(array, startIndex))
)

type DirectionOptions = { readonly dir?: Direction | undefined }

const getDirectionAwareKey: {
  (options: DirectionOptions): (key: string) => string
  (key: string, options: DirectionOptions): string
} = dual(2, (key: string, { dir }: DirectionOptions): string => {
  if (dir !== "rtl") return key
  return key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key
})

/** What the parts of one bar read: what it was drawn with, and the group they are drawn in (null outside one). */
interface ActionBarContextValue {
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly dir: Direction
  readonly orientation: Orientation
  readonly loop: boolean
  readonly group: string | null
}

const ActionBarContext = React.createContext<ActionBarContextValue | null>(null)

function useActionBarContext(consumerName: string) {
  // oxlint-disable-next-line no-restricted-properties -- the parts read what the bar was drawn with (file header)
  const context = React.useContext(ActionBarContext)
  if (context === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  }
  return context
}

/** The group a part is drawn in: an item outside a group is refused, as upstream's focus context refused it. */
const groupOf: {
  (consumerName: string): (context: ActionBarContextValue) => string
  (context: ActionBarContextValue, consumerName: string): string
} = dual(2, (context: ActionBarContextValue, consumerName: string): string => {
  if (context.group === null) {
    throw new Error(`\`${consumerName}\` must be used within \`FocusProvider\``)
  }
  return context.group
})

type Cleanup = () => void

const setRef: {
  <T>(value: T | null): (ref: React.Ref<T>) => Cleanup | undefined
  <T>(ref: React.Ref<T>, value: T | null): Cleanup | undefined
} = dual(2, <T,>(ref: React.Ref<T>, value: T | null): Cleanup | undefined => {
  if (typeof ref === "function") {
    const cleanup = ref(value)
    return typeof cleanup === "function" ? cleanup : undefined
  }
  if (ref !== null) ref.current = value
  return undefined
})

/**
 * Gives `node` to a caller's ref, as Radix's `useComposedRefs` gave it, and returns what takes it back: the cleanup
 * the ref returned runs, or a ref that returned none is set to null.
 */
const attachRef: {
  <T>(node: T): (ref: React.Ref<T> | undefined) => Cleanup
  <T>(ref: React.Ref<T> | undefined, node: T): Cleanup
} = dual(2, <T,>(ref: React.Ref<T> | undefined, node: T): Cleanup => {
  if (ref === undefined) return () => undefined
  const cleanup = setRef(ref, node)
  return () => {
    if (cleanup !== undefined) cleanup()
    else setRef(ref, null)
  }
})

/** Runs `settle` once in a microtask, however many times it is asked for before then: after the commit, before paint. */
function settleOnce(settle: () => void): () => void {
  let waiting = false
  return () => {
    if (waiting) return
    waiting = true
    queueMicrotask(() => {
      waiting = false
      settle()
    })
  }
}

/** What the latest draw of a bar was handed for Escape, which the document's listener reads when a key comes. */
interface EscapeHandlers {
  readonly onEscapeKeyDown: ((event: KeyboardEvent) => void) | undefined
  readonly onOpenChange: ((open: boolean) => void) | undefined
}

/** One bar on screen: the box its draw writes, its root's ref callback, and the slot that keeps its context value. */
interface Bar {
  /** Writes the box the document's listener reads. */
  readonly draw: (drawn: EscapeHandlers) => void
  /** What the root's ref does with its element, given to the caller's ref (held by `rootRefs`). */
  readonly onScreen: (userRef: React.Ref<RootElement> | undefined) => React.RefCallback<RootElement>
  readonly keepContext: Keep<ActionBarContextValue>
}

function makeBar(): Bar {
  const drawn = MutableRef.make<EscapeHandlers>({ onEscapeKeyDown: undefined, onOpenChange: undefined })
  const onScreenFor =
    (userRef: React.Ref<RootElement> | undefined): React.RefCallback<RootElement> =>
    (node) => {
      if (node === null) return undefined
      const release = attachRef(userRef, node)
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
      return () => {
        // The listener goes first, so a caller's ref cleanup that throws does not leave a closed bar listening.
        ownerDocument.removeEventListener("keydown", onKeyDown)
        release()
      }
    }
  return {
    draw: (next) => MutableRef.set(drawn, next),
    onScreen: onScreenFor,
    keepContext: keepOne()
  }
}

/**
 * One bar on screen, made for its `useId`, and let go a second after nothing reads it: long enough that the time
 * between a draw and its commit never makes it anew, which would hand the root a second instance's ref callback.
 */
const actionBarInstance = Atom.family((_instance: string) =>
  Atom.readable((): Bar => makeBar()).pipe(Atom.setIdleTTL("1 second"))
)

/**
 * The ref callbacks of the bars' roots and of the items, held by atoms for the part (its `useId`) and the caller's ref
 * (`refKey`): the same function while the caller hands the same ref, a new one when it hands another, so React moves
 * the element to it in the commit, as with upstream's composed ref.
 */
const rootRefs = drawnRefs<RootElement>("1 second")
const itemRefs = drawnRefs<ItemElement>("1 second")

/** Which item of one group takes the focus when the group is tabbed into (its `useId`): none until one is focused. */
const groupTabStop = Atom.family((_group: string) => Atom.make<string | null>(null).pipe(Atom.setIdleTTL("1 second")))

/** Whether Shift+Tab is taking the focus out of one group, so the group itself does not catch it on the way. */
const groupTabbingBackOut = Atom.family((_group: string) => Atom.make(false).pipe(Atom.setIdleTTL("1 second")))

/** How many items of one group can take the focus: with none, the group is not a tab stop. */
const groupFocusableCount = Atom.family((_group: string) => Atom.make(0).pipe(Atom.setIdleTTL("1 second")))

/** What an item's latest draw was handed. */
interface ItemDrawn {
  readonly disabled: boolean
}

/** One item of a group on screen, made for its `useId`: the box its draw writes, and its element's ref. */
interface ItemPart {
  /** Writes the box, and asks for the group's settle when the item changed. Nothing else is written during the draw. */
  readonly draw: (drawn: ItemDrawn) => void
  /** Files the item with its group while its element is on screen, and gives it to the caller's ref (`itemRefs`). */
  readonly refFor: (userRef: React.Ref<ItemElement> | undefined) => React.RefCallback<ItemElement>
}

/** One item of a group, filed while its element is on screen, with the box its draws write. */
interface FiledItem {
  readonly id: string
  readonly node: ItemElement
  readonly drawn: MutableRef.MutableRef<ItemDrawn>
}

/** One item of a group as its latest draw has it. */
interface GroupItem {
  readonly id: string
  readonly node: ItemElement
  readonly disabled: boolean
}

/** One group on screen: its items, whether the next focus is a press, its context slot, and its items' parts. */
interface FocusGroup {
  readonly id: string
  readonly registry: AtomRegistry.AtomRegistry
  readonly items: MutableHashMap.MutableHashMap<string, FiledItem>
  readonly clickFocus: MutableRef.MutableRef<boolean>
  readonly keepContext: Keep<ActionBarContextValue>
  /** One item's part, for the item's `useId`. */
  readonly itemOf: (item: string) => Atom.Atom<ItemPart>
}

const makeGroup: {
  (registry: AtomRegistry.AtomRegistry): (id: string) => FocusGroup
  (id: string, registry: AtomRegistry.AtomRegistry): FocusGroup
} = dual(2, (id: string, registry: AtomRegistry.AtomRegistry): FocusGroup => {
  const items = MutableHashMap.empty<string, FiledItem>()

  // How many items can take the focus, counted from the boxes, written only when it differs. Upstream counted in a
  // layout effect.
  const settle = settleOnce(() => {
    let count = 0
    for (const item of MutableHashMap.values(items)) {
      if (!MutableRef.get(item.drawn).disabled) count++
    }
    const focusable = groupFocusableCount(id)
    if (registry.get(focusable) !== count) registry.set(focusable, count)
  })

  const makeItem = (itemId: string): ItemPart => {
    const drawn = MutableRef.make<ItemDrawn>({ disabled: false })
    const refWith =
      (userRef: React.Ref<ItemElement> | undefined): React.RefCallback<ItemElement> =>
      (node) => {
        if (node === null) return undefined
        const release = attachRef(userRef, node)
        MutableHashMap.set(items, itemId, { id: itemId, node, drawn })
        settle()
        return () => {
          // Unfiled before the caller's ref lets go, so a cleanup that throws does not leave the group a tab stop with
          // nothing in it (the count is settled in a microtask either way).
          if (O.exists(MutableHashMap.get(items, itemId), (item) => item.node === node)) {
            MutableHashMap.remove(items, itemId)
            settle()
          }
          release()
        }
      }
    return {
      draw: (next) => {
        const before = MutableRef.get(drawn)
        MutableRef.set(drawn, next)
        if (before.disabled !== next.disabled) settle()
      },
      refFor: refWith
    }
  }

  return {
    id,
    registry,
    items,
    clickFocus: MutableRef.make(false),
    keepContext: keepOne(),
    itemOf: Atom.family((itemId: string) =>
      Atom.readable((): ItemPart => makeItem(itemId)).pipe(Atom.setIdleTTL("1 second"))
    )
  }
})

/** One group on screen, made for its `useId`, and let go a second after nothing reads it (as `actionBarInstance`). */
const focusGroup = Atom.family((id: string) =>
  Atom.readable((get): FocusGroup => makeGroup(id, get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

const byDocumentPosition = Order.make<FiledItem>((a, b) => {
  const position = a.node.compareDocumentPosition(b.node)
  if ((position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
    return -1
  }
  if ((position & Node.DOCUMENT_POSITION_PRECEDING) !== 0) {
    return 1
  }
  return 0
})

/** The group's items on screen, in the order they stand in the page, as their latest draws have them. */
function getItems(group: FocusGroup): ReadonlyArray<GroupItem> {
  return A.map(A.sort(MutableHashMap.values(group.items), byDocumentPosition), (item): GroupItem => ({
    id: item.id,
    node: item.node,
    disabled: MutableRef.get(item.drawn).disabled
  }))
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

  const instance = React.useId()
  const bar = useAtomValue(actionBarInstance(instance))
  bar.draw({ onEscapeKeyDown, onOpenChange })
  const rootRef = useAtomValue(rootRefs(refKey([instance, ref])))
  rootRef.draw(bar.onScreen(ref))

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

  if (portalContainer === null || !open) return null

  const RootPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ActionBarContext.Provider value={contextValue}>
      {ReactDOM.createPortal(
        <RootPrimitive
          role="toolbar"
          aria-orientation={orientation}
          data-slot="action-bar"
          data-side={side}
          data-align={align}
          data-orientation={orientation}
          dir={dir}
          {...rootProps}
          ref={rootRef.ref}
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

  const SelectionPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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
  const group = useAtomValue(focusGroup(React.useId()))
  const isTabbingBackOut = useAtomValue(groupTabbingBackOut(group.id))
  const focusableItemCount = useAtomValue(groupFocusableCount(group.id))

  const groupContext = group.keepContext([context, group.id], (): ActionBarContextValue => ({
    ...context,
    group: group.id
  }))

  const onBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    onBlurProp?.(event)
    if (event.defaultPrevented) return

    group.registry.set(groupTabbingBackOut(group.id), false)
  }

  const onFocus = (event: React.FocusEvent<HTMLDivElement>) => {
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
        focusFirst(candidates, { preventScroll: false })
      }
    }
    MutableRef.set(group.clickFocus, false)
  }

  const onMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    MutableRef.set(group.clickFocus, true)
  }

  const GroupPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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

interface ActionBarItemProps extends Omit<React.ComponentProps<typeof Button>, "onSelect"> {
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

  const itemId = React.useId()
  const isTabStop = tabStopId === itemId
  const part = useAtomValue(group.itemOf(itemId))
  const itemRef = useAtomValue(itemRefs(refKey([itemId, ref])))
  itemRef.draw(part.refFor(ref))
  part.draw({ disabled: disabled === true })

  const onClick = (event: React.MouseEvent<ItemElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    const item = event.currentTarget
    // An `onClick` that took this item off screen (a confirm put in its place) has chosen nothing yet: upstream read
    // its item's ref, which was null by then.
    if (!O.exists(MutableHashMap.get(group.items, itemId), (filed) => filed.node === item)) return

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

  const onFocus = (event: React.FocusEvent<ItemElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    group.registry.set(groupTabStop(group.id), itemId)
  }

  const onKeyDown = (event: React.KeyboardEvent<ItemElement>) => {
    onKeyDownProp?.(event)
    if (event.defaultPrevented) return

    if (event.key === "Tab" && event.shiftKey) {
      group.registry.set(groupTabbingBackOut(group.id), true)
      return
    }

    if (event.target !== event.currentTarget) return

    const key = getDirectionAwareKey(event.key, { dir })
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
      queueMicrotask(() => focusFirst(focusNext, {}))
    }
  }

  const onMouseDown = (event: React.MouseEvent<ItemElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    if (disabled === true) {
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
      ref={itemRef.ref}
      onClick={onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
    />
  )
}

interface ActionBarCloseProps extends React.ComponentProps<"button"> {
  asChild?: boolean
}

function ActionBarClose(props: ActionBarCloseProps) {
  const { asChild, className, onClick, ...closeProps } = props

  const { onOpenChange } = useActionBarContext(CLOSE_NAME)

  const onCloseClick = (event: React.MouseEvent<CloseElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return

    onOpenChange?.(false)
  }

  const ClosePrimitive = asChild === true ? SlotPrimitive.Slot : "button"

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

  const SeparatorPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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
  /**
   * Choose an action from a floating toolbar for the current selection.
   *
   * @category constructors
   */
  ActionBar,
  /**
   * Dismiss the selection toolbar using its close control.
   *
   * @category constructors
   */
  ActionBarClose,
  /**
   * Navigate related toolbar actions as a keyboard focus group.
   *
   * @category constructors
   */
  ActionBarGroup,
  /**
   * Apply a toolbar command to the selection.
   *
   * @category constructors
   */
  ActionBarItem,
  /**
   * Controls when the selection toolbar opens, where it appears and how keyboard focus moves.
   *
   * @category models
   */
  type ActionBarProps,
  /**
   * See which items the toolbar’s actions will affect.
   *
   * @category constructors
   */
  ActionBarSelection,
  /**
   * Distinguish one group of toolbar actions from the next.
   *
   * @category constructors
   */
  ActionBarSeparator
}
