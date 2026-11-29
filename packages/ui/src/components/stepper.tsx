// Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4); no longer as its registry has it.
// How its state is held. One stepper on screen is one instance, made for its `useId` (`stepperOf`), and so is one
// list (`listOf`); each is an atom's value, let go a second after nothing reads it, so the time between a draw and its
// commit never makes a second one. What upstream's store kept (the steps in order, the current value) is one atom of
// the stepper, read with `useAtomValue`; the list's tab stop, its "tabbing back out" flag and how many triggers can take
// the focus are atoms of the list. What upstream's layout effects did is done from the elements' refs, each ref kept
// the same while what the effect depended on is (`keepOne`, batch 2): a step's element files itself with its stepper,
// a trigger's with its list, and the stepper's element follows the value it was drawn with (and the callbacks, as
// upstream's `useValueAsRef` did). The steps are read from what is filed in a microtask after the commit, in the order
// their elements stand on the page, and written only when they differ; so is the count of triggers. A ref React calls
// again with the same element (an `asChild` slot composes its refs anew in each draw) therefore changes nothing.
// What each part was drawn within (the stepper, its list, its item) reaches it through one React context, read with
// `useContext` past the lint: a part finds its stepper by nothing else, since the list may be drawn in a portal far
// from the stepper's element (the import's steps are), and an atom could hold it only if written during that draw.
"use client"

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import { cn } from "cn"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
// Local change: `Result`, for the `try` statement upstream has here (none in this repository).
import * as Result from "effect/Result"
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefCallback,
  // oxlint-disable-next-line no-restricted-imports -- each part reads what its stepper, list and item were drawn with (file header)
  useContext,
  useId
} from "react"

import { type Keep, keepOne } from "@inventory/ui/components/data-grid/data-grid-state"
import { Check } from "lucide-react"

const ROOT_NAME = "Stepper"
const LIST_NAME = "StepperList"
const ITEM_NAME = "StepperItem"
const TRIGGER_NAME = "StepperTrigger"
const INDICATOR_NAME = "StepperIndicator"
const SEPARATOR_NAME = "StepperSeparator"
const TITLE_NAME = "StepperTitle"
const DESCRIPTION_NAME = "StepperDescription"
const CONTENT_NAME = "StepperContent"
const PREV_NAME = "StepperPrev"
const NEXT_NAME = "StepperNext"

const ENTRY_FOCUS = "stepperFocusGroup.onEntryFocus"
const EVENT_OPTIONS = { bubbles: false, cancelable: true }

type Direction = "ltr" | "rtl"
type Orientation = "horizontal" | "vertical"
type NavigationDirection = "next" | "prev"
type ActivationMode = "automatic" | "manual"
type DataState = "inactive" | "active" | "completed"

interface DivProps extends ComponentProps<"div"> {
  asChild?: boolean
}
interface ButtonProps extends ComponentProps<"button"> {
  asChild?: boolean
}

type ListElement = ComponentRef<typeof StepperList>
type TriggerElement = ComponentRef<typeof StepperTrigger>

function getId(id: string, variant: "trigger" | "content" | "title" | "description", value: string) {
  return `${id}-${variant}-${value}`
}

type FocusIntent = "first" | "last" | "prev" | "next"

const MAP_KEY_TO_FOCUS_INTENT: Record<string, FocusIntent> = {
  ArrowLeft: "prev",
  ArrowUp: "prev",
  ArrowRight: "next",
  ArrowDown: "next",
  PageUp: "first",
  Home: "first",
  PageDown: "last",
  End: "last"
}

function getDirectionAwareKey(key: string, dir?: Direction) {
  if (dir !== "rtl") return key
  return key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key
}

function getFocusIntent(event: KeyboardEvent<TriggerElement>, dir?: Direction, orientation?: Orientation) {
  const key = getDirectionAwareKey(event.key, dir)
  if (orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)) return undefined
  if (orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) return undefined
  return MAP_KEY_TO_FOCUS_INTENT[key]
}

function focusFirst(candidates: ReadonlyArray<HTMLElement>, preventScroll = false) {
  const PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement
  for (const candidate of candidates) {
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT) return
    candidate.focus({ preventScroll })
    if (document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT) return
  }
}

function wrapArray<T>(array: T[], startIndex: number) {
  return array.map<T>((_, index) => array[(startIndex + index) % array.length] as T)
}

/** Elements in the order they stand on the page (upstream's `getItems` sort). */
function byPosition<T extends { readonly element: HTMLElement }>(entries: Iterable<T>): T[] {
  return Array.from(entries).sort((a, b) => {
    const position = a.element.compareDocumentPosition(b.element)
    if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
      return -1
    }
    if (position & Node.DOCUMENT_POSITION_PRECEDING) {
      return 1
    }
    return 0
  })
}

function getDataState(
  value: string | undefined,
  itemValue: string,
  stepState: StepState | undefined,
  steps: Map<string, StepState>,
  variant: "item" | "separator" = "item"
): DataState {
  const stepKeys = Array.from(steps.keys())
  const currentIndex = stepKeys.indexOf(itemValue)

  if (stepState?.completed) return "completed"

  if (value === itemValue) {
    return variant === "separator" ? "inactive" : "active"
  }

  if (value) {
    const activeIndex = stepKeys.indexOf(value)

    if (activeIndex > currentIndex) return "completed"
  }

  return "inactive"
}

interface StepState {
  value: string
  completed: boolean
  disabled: boolean
}

interface StoreState {
  steps: Map<string, StepState>
  value: string
}

/**
 * Gives `element` to a caller's ref, and returns what takes it back: the cleanup a callback ref returned, or the ref
 * set to null, as React does for a ref it holds itself.
 */
function attachRef<T>(ref: Ref<T> | undefined, element: T): () => void {
  if (typeof ref === "function") {
    const cleanup = ref(element)
    return typeof cleanup === "function" ? cleanup : () => ref(null)
  }
  if (ref !== null && ref !== undefined) {
    ref.current = element
    return () => {
      ref.current = null
    }
  }
  return () => undefined
}

/** One kept slot for each key (a step's value, a trigger's id): a ref callback kept while its dependencies are. */
function keepEach<T>(): (key: string) => Keep<T> {
  const slots = MutableHashMap.empty<string, Keep<T>>()
  return (key) => {
    const known = MutableHashMap.get(slots, key)
    if (O.isSome(known)) return known.value
    const slot = keepOne<T>()
    MutableHashMap.set(slots, key, slot)
    return slot
  }
}

/**
 * Runs `settle` once in a microtask, however many times it is asked for before then: after the commit that filed or
 * took back elements, before the page is painted.
 */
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

/** What the stepper was drawn with that its store calls (upstream's `propsRef`). */
interface Callbacks {
  readonly onValueChange: StepperProps["onValueChange"]
  readonly onValueComplete: StepperProps["onValueComplete"]
  readonly onValueAdd: StepperProps["onValueAdd"]
  readonly onValueRemove: StepperProps["onValueRemove"]
  readonly onValidate: StepperProps["onValidate"]
}

interface Store {
  readonly setValue: (value: string) => void
  readonly setStateWithValidation: (value: string, direction: NavigationDirection) => Promise<boolean>
  readonly hasValidation: () => boolean
}

/** A step's element, filed with its stepper while it is on screen. */
interface FiledStep {
  readonly element: HTMLElement
  readonly value: string
  readonly completed: boolean
  readonly disabled: boolean
}

/** One stepper on screen. */
interface StepperInstance {
  /**
   * The stepper's state, made at its first draw with what that draw was given (as upstream's `useRefWithInit` and
   * `useValueAsRef` started), and the same atom after.
   */
  readonly begin: (initial: string, value: string | undefined, callbacks: Callbacks) => Atom.Writable<StoreState>
  readonly store: Store
  /**
   * The stepper's element's ref: in the commit of a draw with another `value`, the store takes it (and says so to
   * `onValueChange`, as upstream's layout effect did); in each commit, the callbacks become the ones the store calls.
   */
  readonly rootRef: (
    value: string | undefined,
    userRef: Ref<HTMLDivElement> | undefined,
    callbacks: Callbacks
  ) => RefCallback<HTMLDivElement>
  /** A step's element's ref: it files the step with what it was drawn with while the element is on screen. */
  readonly itemRef: (
    value: string,
    completed: boolean,
    disabled: boolean,
    userRef: Ref<HTMLDivElement> | undefined
  ) => RefCallback<HTMLDivElement>
}

function makeStepper(registry: AtomRegistry.AtomRegistry): StepperInstance {
  let state: Atom.Writable<StoreState> | null = null
  let callbacks: Callbacks = {
    onValueChange: undefined,
    onValueComplete: undefined,
    onValueAdd: undefined,
    onValueRemove: undefined,
    onValidate: undefined
  }
  // The `value` the stepper was last drawn with, which its store has taken.
  let followed: string | undefined
  // Keyed by the step's value, never by its element: Effect hashes an object by its fields, and an element's reach
  // React's whole tree (the page froze on the first draw).
  const filed = MutableHashMap.empty<string, FiledStep>()

  const stateAtom = (initial: string): Atom.Writable<StoreState> => {
    if (state !== null) return state
    const made = Atom.make<StoreState>({ steps: new Map(), value: initial }).pipe(Atom.setIdleTTL("1 second"))
    state = made
    return made
  }

  const store: Store = {
    setValue: (value) => {
      if (state === null) return
      const current = registry.get(state)
      if (Object.is(current.value, value)) return
      registry.set(state, { ...current, value })
      callbacks.onValueChange?.(value)
    },
    setStateWithValidation: async (value, direction) => {
      if (!callbacks.onValidate) {
        store.setValue(value)
        return true
      }

      // Local change: a promise read as a `Result` where upstream has a `try` statement; a check that throws, or
      // whose promise is rejected, or a step that cannot be set, refuses the step, as upstream's did. The check is
      // called at once, inside the event, as upstream's was: an async function runs up to its first `await` when it
      // is called, and what it throws is its promise's rejection.
      const props = callbacks
      const step = async () => {
        const isValid = (await props.onValidate?.(value, direction)) ?? true
        if (isValid) {
          store.setValue(value)
        }
        return isValid
      }
      const checked = await step().then(
        (isValid) => Result.succeed(isValid),
        () => Result.fail("refused" as const)
      )
      return Result.getOrElse(checked, () => false)
    },
    hasValidation: () => !!callbacks.onValidate
  }

  // The steps as their elements stand on the page, written only when they differ from what the store holds: a step
  // that is the same keeps its object, so a part that reads one step is drawn again only when that step changes.
  const settle = settleOnce(() => {
    if (state === null) return
    const before = registry.get(state)
    const steps = new Map<string, StepState>()
    for (const entry of byPosition(MutableHashMap.values(filed))) {
      const known = before.steps.get(entry.value)
      steps.set(
        entry.value,
        known !== undefined && known.completed === entry.completed && known.disabled === entry.disabled
          ? known
          : { value: entry.value, completed: entry.completed, disabled: entry.disabled }
      )
    }
    const beforeKeys = Array.from(before.steps.entries())
    const nextKeys = Array.from(steps.entries())
    const same =
      beforeKeys.length === nextKeys.length &&
      beforeKeys.every(([key, step], index) => {
        const next = nextKeys[index]
        return next !== undefined && next[0] === key && next[1] === step
      })
    if (same) return
    registry.set(state, { ...before, steps })
    for (const [key] of beforeKeys) {
      if (!steps.has(key)) callbacks.onValueRemove?.(key)
    }
    for (const [key, step] of nextKeys) {
      const known = before.steps.get(key)
      if (known === undefined) callbacks.onValueAdd?.(key)
      else if (known.completed !== step.completed) callbacks.onValueComplete?.(key, step.completed)
    }
  })

  const rootKeep = keepOne<RefCallback<HTMLDivElement>>()
  const itemKeep = keepEach<RefCallback<HTMLDivElement>>()

  return {
    begin: (initial, value, drawn) => {
      if (state === null) {
        callbacks = drawn
        followed = value
      }
      return stateAtom(initial)
    },
    store,
    rootRef: (value, userRef, drawn) =>
      rootKeep(
        [
          value,
          userRef,
          drawn.onValueChange,
          drawn.onValueComplete,
          drawn.onValueAdd,
          drawn.onValueRemove,
          drawn.onValidate
        ],
        () => (element) => {
          callbacks = drawn
          if (value !== undefined && value !== followed) {
            followed = value
            store.setValue(value)
          }
          return attachRef(userRef, element)
        }
      ),
    itemRef: (value, completed, disabled, userRef) =>
      itemKeep(value)([completed, disabled, userRef], () => (element) => {
        const detach = attachRef(userRef, element)
        if (element !== null) {
          MutableHashMap.set(filed, value, { element, value, completed, disabled })
          settle()
        }
        return () => {
          detach()
          if (element !== null && O.exists(MutableHashMap.get(filed, value), (entry) => entry.element === element)) {
            MutableHashMap.remove(filed, value)
            settle()
          }
        }
      })
  }
}

/**
 * One stepper on screen, made for its `useId`, and let go a second after nothing reads it: long enough that the time
 * between a draw and its commit never makes it anew.
 */
const stepperOf = Atom.family((_instance: string) =>
  Atom.readable((get): StepperInstance => makeStepper(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

interface ItemData {
  readonly id: string
  readonly element: TriggerElement
  readonly value: string
  readonly active: boolean
  readonly disabled: boolean
}

/** One list of triggers on screen. */
interface ListInstance {
  readonly registry: AtomRegistry.AtomRegistry
  readonly tabStopId: Atom.Writable<string | null>
  readonly tabbingBackOut: Atom.Writable<boolean>
  readonly focusableItemCount: Atom.Writable<number>
  /** The triggers filed, in the order they stand on the page. */
  readonly getItems: () => ItemData[]
  /** Whether the focus that comes next came from a press of the mouse on the list, and what says it did. */
  readonly clickFocus: { readonly take: () => boolean; readonly press: () => void }
  /** Whether a trigger was pressed with the mouse since it last took the focus, and what says so. */
  readonly mouse: {
    readonly pressed: (triggerId: string) => boolean
    readonly press: (triggerId: string) => void
    readonly release: (triggerId: string) => void
  }
  /** A trigger's element's ref: it files the trigger with what it was drawn with while the element is on screen. */
  readonly triggerRef: (
    id: string,
    value: string,
    active: boolean,
    disabled: boolean,
    userRef: Ref<TriggerElement> | undefined
  ) => RefCallback<TriggerElement>
}

function makeList(registry: AtomRegistry.AtomRegistry): ListInstance {
  const focusableItemCount = Atom.make(0).pipe(Atom.setIdleTTL("1 second"))
  // Keyed by the trigger's id, never by its element (as the stepper's steps are).
  const filed = MutableHashMap.empty<string, ItemData>()
  const pressedWithMouse = MutableHashSet.empty<string>()
  let isClickFocus = false

  const settle = settleOnce(() => {
    let count = 0
    for (const item of MutableHashMap.values(filed)) {
      if (!item.disabled) count++
    }
    if (registry.get(focusableItemCount) !== count) registry.set(focusableItemCount, count)
  })
  const triggerKeep = keepEach<RefCallback<TriggerElement>>()

  return {
    registry,
    tabStopId: Atom.make<string | null>(null).pipe(Atom.setIdleTTL("1 second")),
    tabbingBackOut: Atom.make(false).pipe(Atom.setIdleTTL("1 second")),
    focusableItemCount,
    getItems: () => byPosition(MutableHashMap.values(filed)),
    clickFocus: {
      take: () => {
        const was = isClickFocus
        isClickFocus = false
        return was
      },
      press: () => {
        isClickFocus = true
      }
    },
    mouse: {
      pressed: (triggerId) => MutableHashSet.has(pressedWithMouse, triggerId),
      press: (triggerId) => {
        MutableHashSet.add(pressedWithMouse, triggerId)
      },
      release: (triggerId) => {
        MutableHashSet.remove(pressedWithMouse, triggerId)
      }
    },
    triggerRef: (id, value, active, disabled, userRef) =>
      triggerKeep(id)([value, active, disabled, userRef], () => (element) => {
        const detach = attachRef(userRef, element)
        if (element !== null) {
          MutableHashMap.set(filed, id, { id, element, value, active, disabled })
          settle()
        }
        return () => {
          detach()
          if (element !== null && O.exists(MutableHashMap.get(filed, id), (entry) => entry.element === element)) {
            MutableHashMap.remove(filed, id)
            settle()
          }
        }
      })
  }
}

/** One list on screen, made for its `useId`, kept as the stepper is. */
const listOf = Atom.family((_instance: string) =>
  Atom.readable((get): ListInstance => makeList(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

/** What a stepper was drawn with, for its parts. */
interface RootScope {
  readonly rootId: string
  readonly dir: Direction
  readonly orientation: Orientation
  readonly activationMode: ActivationMode
  readonly disabled: boolean
  readonly nonInteractive: boolean
  readonly loop: boolean
  readonly instance: StepperInstance
  readonly state: Atom.Writable<StoreState>
}

/** What a part is drawn within: its stepper, its list and its item, each where there is one. */
interface StepperScope {
  readonly root: RootScope | null
  readonly list: ListInstance | null
  readonly item: string | null
}

const ScopeContext = createContext<StepperScope>({ root: null, list: null, item: null })

function useScope(): StepperScope {
  return useContext(ScopeContext)
}

function rootOf(scope: StepperScope, consumerName: string): RootScope {
  if (scope.root === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  }
  return scope.root
}

function listOfScope(scope: StepperScope, consumerName: string): ListInstance {
  if (scope.list === null) {
    throw new Error(`\`${consumerName}\` must be used within \`FocusProvider\``)
  }
  return scope.list
}

function itemOf(scope: StepperScope, consumerName: string): string {
  if (scope.item === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``)
  }
  return scope.item
}

/** The current step's value: a part that reads only this is drawn again only when it changes. */
const valueOf = (state: StoreState): string => state.value

function useStore<T>(selector: (state: StoreState) => T): T {
  const root = rootOf(useScope(), "useStore")
  return useAtomValue(root.state, selector)
}

interface StepperProps extends DivProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onValueComplete?: (value: string, completed: boolean) => void
  onValueAdd?: (value: string) => void
  onValueRemove?: (value: string) => void
  onValidate?: (value: string, direction: NavigationDirection) => boolean | Promise<boolean>
  activationMode?: ActivationMode
  dir?: Direction
  orientation?: Orientation
  disabled?: boolean
  loop?: boolean
  nonInteractive?: boolean
}

function Stepper(props: StepperProps) {
  const {
    value,
    defaultValue,
    onValueChange,
    onValueComplete,
    onValueAdd,
    onValueRemove,
    onValidate,
    dir: dirProp,
    orientation = "horizontal",
    activationMode = "automatic",
    asChild,
    disabled = false,
    nonInteractive = false,
    loop = false,
    className,
    id,
    ref,
    ...rootProps
  } = props

  const instanceId = useId()
  const instance = useAtomValue(stepperOf(instanceId))
  const callbacks: Callbacks = { onValueChange, onValueComplete, onValueAdd, onValueRemove, onValidate }
  const state = instance.begin(value ?? defaultValue ?? "", value, callbacks)
  useAtomMount(state)

  const dir = DirectionPrimitive.useDirection(dirProp)

  const rootId = id ?? instanceId

  const scope: StepperScope = {
    root: { rootId, dir, orientation, activationMode, disabled, nonInteractive, loop, instance, state },
    list: null,
    item: null
  }

  const RootPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ScopeContext.Provider value={scope}>
      <RootPrimitive
        id={rootId}
        data-disabled={disabled ? "" : undefined}
        data-orientation={orientation}
        data-slot="stepper"
        dir={dir}
        {...rootProps}
        ref={instance.rootRef(value, ref, callbacks)}
        className={cn("flex gap-6", orientation === "horizontal" ? "w-full flex-col" : "flex-row", className)}
      />
    </ScopeContext.Provider>
  )
}

function StepperList(props: DivProps) {
  const {
    asChild,
    onBlur: onBlurProp,
    onFocus: onFocusProp,
    onMouseDown: onMouseDownProp,
    className,
    children,
    ref,
    ...listProps
  } = props

  const scope = useScope()
  const context = rootOf(scope, LIST_NAME)
  const orientation = context.orientation
  const list = useAtomValue(listOf(useId()))
  const currentValue = useAtomValue(context.state, valueOf)
  const tabStopId = useAtomValue(list.tabStopId)
  const isTabbingBackOut = useAtomValue(list.tabbingBackOut)
  const focusableItemCount = useAtomValue(list.focusableItemCount)

  const onBlur = (event: FocusEvent<ListElement>) => {
    onBlurProp?.(event)
    if (event.defaultPrevented) return

    list.registry.set(list.tabbingBackOut, false)
  }

  const onFocus = (event: FocusEvent<ListElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    const isKeyboardFocus = !list.clickFocus.take()
    if (event.target === event.currentTarget && isKeyboardFocus && !isTabbingBackOut) {
      const entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS)
      event.currentTarget.dispatchEvent(entryFocusEvent)

      if (!entryFocusEvent.defaultPrevented) {
        const items = list.getItems().filter((item) => !item.disabled)
        const selectedItem = currentValue ? items.find((item) => item.value === currentValue) : undefined
        const activeItem = items.find((item) => item.active)
        const currentItem = items.find((item) => item.id === tabStopId)

        const candidateItems = [selectedItem, activeItem, currentItem, ...items].filter(Boolean) as ItemData[]
        focusFirst(
          candidateItems.map((item) => item.element),
          false
        )
      }
    }
  }

  const onMouseDown = (event: MouseEvent<ListElement>) => {
    onMouseDownProp?.(event)

    if (event.defaultPrevented) return

    list.clickFocus.press()
  }

  const ListPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ScopeContext.Provider value={{ ...scope, list }}>
      <ListPrimitive
        role="tablist"
        aria-orientation={orientation}
        data-orientation={orientation}
        data-slot="stepper-list"
        dir={context.dir}
        tabIndex={isTabbingBackOut || focusableItemCount === 0 ? -1 : 0}
        {...listProps}
        ref={ref}
        className={cn(
          "flex outline-none",
          orientation === "horizontal" ? "flex-row items-center" : "flex-col items-start",
          className
        )}
        onBlur={onBlur}
        onFocus={onFocus}
        onMouseDown={onMouseDown}
      >
        {children}
      </ListPrimitive>
    </ScopeContext.Provider>
  )
}

interface StepperItemProps extends DivProps {
  value: string
  completed?: boolean
  disabled?: boolean
}

function StepperItem(props: StepperItemProps) {
  const {
    value: itemValue,
    completed = false,
    disabled = false,
    asChild,
    className,
    children,
    ref,
    ...itemProps
  } = props

  const scope = useScope()
  const context = rootOf(scope, ITEM_NAME)
  const orientation = context.orientation
  const { value, steps } = useAtomValue(context.state)

  const stepState = steps.get(itemValue)
  const dataState = getDataState(value, itemValue, stepState, steps)

  const ItemPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ScopeContext.Provider value={{ ...scope, item: itemValue }}>
      <ItemPrimitive
        data-disabled={stepState?.disabled ? "" : undefined}
        data-orientation={orientation}
        data-state={dataState}
        data-slot="stepper-item"
        dir={context.dir}
        {...itemProps}
        ref={context.instance.itemRef(itemValue, completed, disabled, ref)}
        className={cn(
          "relative flex items-center not-last:flex-1",
          orientation === "horizontal" ? "flex-row" : "flex-col",
          className
        )}
      >
        {children}
      </ItemPrimitive>
    </ScopeContext.Provider>
  )
}

function StepperTrigger(props: ButtonProps) {
  const {
    asChild,
    onClick: onClickProp,
    onFocus: onFocusProp,
    onKeyDown: onKeyDownProp,
    onMouseDown: onMouseDownProp,
    disabled,
    className,
    ref,
    ...triggerProps
  } = props

  const scope = useScope()
  const context = rootOf(scope, TRIGGER_NAME)
  const itemValue = itemOf(scope, TRIGGER_NAME)

  const store = context.instance.store
  const list = listOfScope(scope, TRIGGER_NAME)
  const { value, steps } = useAtomValue(context.state)
  const tabStopId = useAtomValue(list.tabStopId)
  const stepState = steps.get(itemValue)

  const activationMode = context.activationMode
  const orientation = context.orientation
  const loop = context.loop

  const stepIndex = Array.from(steps.keys()).indexOf(itemValue)

  const stepPosition = stepIndex + 1
  const stepCount = steps.size

  const triggerId = getId(context.rootId, "trigger", itemValue)
  const contentId = getId(context.rootId, "content", itemValue)
  const titleId = getId(context.rootId, "title", itemValue)
  const descriptionId = getId(context.rootId, "description", itemValue)

  const isDisabled = disabled || stepState?.disabled || context.disabled
  const isActive = value === itemValue
  const isTabStop = tabStopId === triggerId
  const dataState = getDataState(value, itemValue, stepState, steps)

  const onClick = async (event: MouseEvent<TriggerElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    if (!isDisabled && !context.nonInteractive) {
      const currentStepIndex = Array.from(steps.keys()).indexOf(value ?? "")
      const targetStepIndex = Array.from(steps.keys()).indexOf(itemValue)
      const direction = targetStepIndex > currentStepIndex ? "next" : "prev"

      await store.setStateWithValidation(itemValue, direction)
    }
  }

  const onFocus = async (event: FocusEvent<TriggerElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    list.registry.set(list.tabStopId, triggerId)

    const isKeyboardFocus = !list.mouse.pressed(triggerId)

    if (!isActive && !isDisabled && activationMode !== "manual" && !context.nonInteractive && isKeyboardFocus) {
      const currentStepIndex = Array.from(steps.keys()).indexOf(value || "")
      const targetStepIndex = Array.from(steps.keys()).indexOf(itemValue)
      const direction = targetStepIndex > currentStepIndex ? "next" : "prev"

      await store.setStateWithValidation(itemValue, direction)
    }

    list.mouse.release(triggerId)
  }

  const onKeyDown = async (event: KeyboardEvent<TriggerElement>) => {
    onKeyDownProp?.(event)
    if (event.defaultPrevented) return

    if (event.key === "Enter" && context.nonInteractive) {
      event.preventDefault()
      return
    }

    if ((event.key === "Enter" || event.key === " ") && activationMode === "manual" && !context.nonInteractive) {
      event.preventDefault()
      if (!isDisabled) {
        event.currentTarget.click()
      }
      return
    }

    if (event.key === "Tab" && event.shiftKey) {
      list.registry.set(list.tabbingBackOut, true)
      return
    }

    if (event.target !== event.currentTarget) return

    const focusIntent = getFocusIntent(event, context.dir, orientation)

    if (focusIntent !== undefined) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      event.preventDefault()

      const items = list.getItems().filter((item) => !item.disabled)
      let candidates = items.map((item) => item.element)

      if (focusIntent === "last") {
        candidates.reverse()
      } else if (focusIntent === "prev" || focusIntent === "next") {
        if (focusIntent === "prev") candidates.reverse()
        const currentIndex = candidates.findIndex((element) => element === event.currentTarget)
        candidates = loop ? wrapArray(candidates, currentIndex + 1) : candidates.slice(currentIndex + 1)
      }

      if (store.hasValidation() && candidates.length > 0) {
        const nextElement = candidates[0]
        const nextItem = items.find((item) => item.element === nextElement)

        if (nextItem && nextItem.value !== itemValue) {
          const currentStepIndex = Array.from(steps.keys()).indexOf(value || "")
          const targetStepIndex = Array.from(steps.keys()).indexOf(nextItem.value)
          const direction: NavigationDirection = targetStepIndex > currentStepIndex ? "next" : "prev"

          if (direction === "next") {
            const isValid = await store.setStateWithValidation(nextItem.value, direction)
            if (!isValid) return
          } else {
            store.setValue(nextItem.value)
          }

          queueMicrotask(() => nextElement?.focus())
          return
        }
      }

      queueMicrotask(() => focusFirst(candidates))
    }
  }

  const onMouseDown = (event: MouseEvent<TriggerElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    list.mouse.press(triggerId)

    if (isDisabled) {
      event.preventDefault()
    } else {
      list.registry.set(list.tabStopId, triggerId)
    }
  }

  const TriggerPrimitive = asChild ? SlotPrimitive.Slot : "button"

  return (
    <TriggerPrimitive
      id={triggerId}
      role="tab"
      type="button"
      aria-controls={contentId}
      aria-current={isActive ? "step" : undefined}
      aria-describedby={`${titleId} ${descriptionId}`}
      aria-posinset={stepPosition}
      aria-selected={isActive}
      aria-setsize={stepCount}
      data-disabled={isDisabled ? "" : undefined}
      data-state={dataState}
      data-slot="stepper-trigger"
      disabled={isDisabled}
      tabIndex={isTabStop ? 0 : -1}
      {...triggerProps}
      ref={list.triggerRef(triggerId, itemValue, isTabStop, !!isDisabled, ref)}
      className={cn(
        "inline-flex items-center justify-center gap-3 rounded-md text-left transition-all outline-none not-has-data-[slot=description]:rounded-full not-has-data-[slot=title]:rounded-full focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      onClick={onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
    />
  )
}

interface StepperIndicatorProps extends Omit<DivProps, "children"> {
  children?: ReactNode | ((dataState: DataState) => ReactNode)
}

function StepperIndicator(props: StepperIndicatorProps) {
  const { className, children, asChild, ref, ...indicatorProps } = props

  const scope = useScope()
  const context = rootOf(scope, INDICATOR_NAME)
  const itemValue = itemOf(scope, INDICATOR_NAME)

  const { value, steps } = useAtomValue(context.state)
  const stepState = steps.get(itemValue)

  const stepPosition = Array.from(steps.keys()).indexOf(itemValue) + 1

  const dataState = getDataState(value, itemValue, stepState, steps)

  const IndicatorPrimitive = asChild ? SlotPrimitive.Slot : "div"

  // Local patch: only the current step is filled; done steps are outlined ticks (a row of filled icon circles
  // read as decoration and failed the taste inspector in dark).
  return (
    <IndicatorPrimitive
      data-state={dataState}
      data-slot="stepper-indicator"
      dir={context.dir}
      {...indicatorProps}
      ref={ref}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full border border-input bg-background text-sm font-medium text-muted-foreground tabular-nums transition-colors data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=completed]:border-foreground/40 data-[state=completed]:bg-transparent data-[state=completed]:text-foreground",
        className
      )}
    >
      {typeof children === "function" ? (
        children(dataState)
      ) : children ? (
        children
      ) : dataState === "completed" ? (
        <Check className="size-4" />
      ) : (
        stepPosition
      )}
    </IndicatorPrimitive>
  )
}

interface StepperSeparatorProps extends DivProps {
  forceMount?: boolean
}

function StepperSeparator(props: StepperSeparatorProps) {
  const { className, asChild, forceMount = false, ref, ...separatorProps } = props

  const scope = useScope()
  const context = rootOf(scope, SEPARATOR_NAME)
  const itemValue = itemOf(scope, SEPARATOR_NAME)
  const { value, steps } = useAtomValue(context.state)

  const orientation = context.orientation

  const stepIndex = Array.from(steps.keys()).indexOf(itemValue)

  const isLastStep = stepIndex === steps.size - 1

  if (isLastStep && !forceMount) return null

  const dataState = getDataState(value, itemValue, steps.get(itemValue), steps, "separator")

  const SeparatorPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <SeparatorPrimitive
      role="separator"
      aria-hidden="true"
      aria-orientation={orientation}
      data-orientation={orientation}
      data-state={dataState}
      data-slot="stepper-separator"
      dir={context.dir}
      {...separatorProps}
      ref={ref}
      className={cn(
        "bg-border transition-colors data-[state=active]:bg-primary data-[state=completed]:bg-primary",
        // Local change: `min-w-3`. A step with its name beside it squeezed its line to nothing on a phone, so the
        // next step's number sat against the name.
        orientation === "horizontal" ? "h-px min-w-3 flex-1" : "h-10 w-px",
        className
      )}
    />
  )
}

interface StepperTitleProps extends ComponentProps<"span"> {
  asChild?: boolean
}

function StepperTitle(props: StepperTitleProps) {
  const { className, asChild, ref, ...titleProps } = props

  const scope = useScope()
  const context = rootOf(scope, TITLE_NAME)
  const itemValue = itemOf(scope, TITLE_NAME)

  const titleId = getId(context.rootId, "title", itemValue)

  const TitlePrimitive = asChild ? SlotPrimitive.Slot : "span"

  return (
    <TitlePrimitive
      id={titleId}
      data-slot="title"
      dir={context.dir}
      {...titleProps}
      ref={ref}
      className={cn("text-sm font-medium", className)}
    />
  )
}

interface StepperDescriptionProps extends ComponentProps<"span"> {
  asChild?: boolean
}

function StepperDescription(props: StepperDescriptionProps) {
  const { className, asChild, ref, ...descriptionProps } = props

  const scope = useScope()
  const context = rootOf(scope, DESCRIPTION_NAME)
  const itemValue = itemOf(scope, DESCRIPTION_NAME)

  const descriptionId = getId(context.rootId, "description", itemValue)

  const DescriptionPrimitive = asChild ? SlotPrimitive.Slot : "span"

  return (
    <DescriptionPrimitive
      id={descriptionId}
      data-slot="description"
      dir={context.dir}
      {...descriptionProps}
      ref={ref}
      className={cn("text-xs text-muted-foreground", className)}
    />
  )
}

interface StepperContentProps extends DivProps {
  value: string
  forceMount?: boolean
}

function StepperContent(props: StepperContentProps) {
  const { value: valueProp, asChild, forceMount = false, ref, className, ...contentProps } = props

  const context = rootOf(useScope(), CONTENT_NAME)
  const value = useAtomValue(context.state, valueOf)

  const contentId = getId(context.rootId, "content", valueProp)
  const triggerId = getId(context.rootId, "trigger", valueProp)

  if (valueProp !== value && !forceMount) return null

  const ContentPrimitive = asChild ? SlotPrimitive.Slot : "div"

  return (
    <ContentPrimitive
      id={contentId}
      role="tabpanel"
      aria-labelledby={triggerId}
      data-slot="stepper-content"
      dir={context.dir}
      {...contentProps}
      ref={ref}
      className={cn("flex-1 outline-none", className)}
    />
  )
}

function StepperPrev(props: ButtonProps) {
  const { asChild, onClick: onClickProp, disabled, ...prevProps } = props

  const context = rootOf(useScope(), PREV_NAME)
  const store = context.instance.store
  const { value, steps } = useAtomValue(context.state)

  const stepKeys = Array.from(steps.keys())
  const currentIndex = value ? stepKeys.indexOf(value) : -1
  const isDisabled = disabled || currentIndex <= 0

  const onClick = async (event: MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented || isDisabled) return

    const prevIndex = Math.max(currentIndex - 1, 0)
    const prevStepValue = stepKeys[prevIndex]

    if (prevStepValue) {
      store.setValue(prevStepValue)
    }
  }

  const PrevPrimitive = asChild ? SlotPrimitive.Slot : "button"

  return <PrevPrimitive type="button" data-slot="stepper-prev" disabled={isDisabled} {...prevProps} onClick={onClick} />
}

function StepperNext(props: ButtonProps) {
  const { asChild, onClick: onClickProp, disabled, ...nextProps } = props

  const context = rootOf(useScope(), NEXT_NAME)
  const store = context.instance.store
  const { value, steps } = useAtomValue(context.state)

  const stepKeys = Array.from(steps.keys())
  const currentIndex = value ? stepKeys.indexOf(value) : -1
  const isDisabled = disabled || currentIndex >= stepKeys.length - 1

  const onClick = async (event: MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented || isDisabled) return

    const nextIndex = Math.min(currentIndex + 1, stepKeys.length - 1)
    const nextStepValue = stepKeys[nextIndex]

    if (nextStepValue) {
      await store.setStateWithValidation(nextStepValue, "next")
    }
  }

  const NextPrimitive = asChild ? SlotPrimitive.Slot : "button"

  return <NextPrimitive type="button" data-slot="stepper-next" disabled={isDisabled} {...nextProps} onClick={onClick} />
}

export {
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperNext,
  StepperPrev,
  type StepperProps,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
  useStore as useStepper
}
