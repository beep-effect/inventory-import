/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4), and its native Map of
 * steps to an ordered list (collections:check, 2026-11-29); no longer as its registry has it.
 * How its state is held. One stepper on screen is one instance, made for its `useId` (`stepperOf`), and so is one
 * list (`listOf`); each is an atom's value, let go a second after nothing reads it, so the time between a draw and its
 * commit never makes a second one. What upstream's store kept (the steps in order, the current value) is one atom of
 * the stepper, read with `useAtomValue`; the list's tab stop, its "tabbing back out" flag and how many triggers can take
 * the focus are atoms of the list. What upstream's layout effects did is done from the elements' refs, each one function
 * for as long as its part is on screen: the stepper's element's ref is a member of its instance, and each step and each
 * trigger is a part made for its own `useId` (`stepOf`, `triggerOf`), whose ref is a member of what `useAtomValue` gave.
 * What a ref needs from the latest draw (the caller's ref, the step's value, whether it is completed or disabled, the
 * trigger's id) is in a box on the part that the draw writes; a draw that changes one asks for the settle below, which
 * re-reads the boxes (a step's draw always asks, since React moves keyed elements without calling their refs). A step's element files itself with its stepper, a trigger's with its list, keyed by the part's id,
 * and the stepper follows the value it was drawn with (and the callbacks, as upstream's `useValueAsRef` did). The steps
 * are read from what is filed in a microtask after the commit, in the order their elements stand on the page, and
 * written only when they differ; so is the count of triggers; a caller's ref handed anew is moved to it there. A ref
 * React calls again with the same element (an `asChild` slot composes its refs anew in each draw) therefore changes
 * nothing.
 * What each part was drawn within (the stepper, its list, its item) reaches it through one React context, read with
 * `useContext` past the lint: a part finds its stepper by nothing else, since the list may be drawn in a portal far
 * from the stepper's element (the import's steps are), and an atom could hold it only if written during that draw.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { cn } from "cn"
import { Check } from "lucide-react"
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import * as React from "react"

// Local change: run validation on the page runtime from the stepper events.
// Local change: the page's one runtime is @beep/browser's (goals/ui-grammar, step 7), no longer the kit's own.
import { pageRuntime } from "@beep/browser/PageRuntime"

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

interface DivProps extends React.ComponentProps<"div"> {
  asChild?: boolean
}
interface ButtonProps extends React.ComponentProps<"button"> {
  asChild?: boolean
}

type ListElement = React.ComponentRef<typeof StepperList>
type TriggerElement = React.ComponentRef<typeof StepperTrigger>

const getId: {
  (variant: "trigger" | "content" | "title" | "description", value: string): (id: string) => string
  (id: string, variant: "trigger" | "content" | "title" | "description", value: string): string
} = dual(
  3,
  (id: string, variant: "trigger" | "content" | "title" | "description", value: string): string =>
    `${id}-${variant}-${value}`
)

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

type DirectionOptions = { readonly dir?: Direction | undefined }

const getDirectionAwareKey: {
  (options: DirectionOptions): (key: string) => string
  (key: string, options: DirectionOptions): string
} = dual(2, (key: string, { dir }: DirectionOptions): string => {
  if (dir !== "rtl") return key
  return key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key
})

type FocusIntentOptions = { readonly dir?: Direction | undefined; readonly orientation?: Orientation | undefined }

const getFocusIntent: {
  (options: FocusIntentOptions): (event: React.KeyboardEvent<TriggerElement>) => FocusIntent | undefined
  (event: React.KeyboardEvent<TriggerElement>, options: FocusIntentOptions): FocusIntent | undefined
} = dual(
  2,
  (event: React.KeyboardEvent<TriggerElement>, { dir, orientation }: FocusIntentOptions): FocusIntent | undefined => {
    const key = getDirectionAwareKey(event.key, { dir })
    if (orientation === "horizontal" && A.contains(["ArrowUp", "ArrowDown"], key)) return undefined
    if (orientation === "vertical" && A.contains(["ArrowLeft", "ArrowRight"], key)) return undefined
    return MAP_KEY_TO_FOCUS_INTENT[key]
  }
)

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

const wrapArray: {
  (startIndex: number): <T>(array: T[]) => T[]
  <T>(array: T[], startIndex: number): T[]
} = dual(2, <T,>(array: T[], startIndex: number): T[] =>
  A.map(array, (_, index) => array[(startIndex + index) % array.length] as T)
)

/** Elements by where they stand on the page: the earlier first, an element and itself equal. */
const byDocumentPosition = Order.make<{ readonly element: HTMLElement }>((a, b) => {
  const position = a.element.compareDocumentPosition(b.element)
  if ((position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
    return -1
  }
  if ((position & Node.DOCUMENT_POSITION_PRECEDING) !== 0) {
    return 1
  }
  return 0
})

/** Elements in the order they stand on the page (upstream's `getItems` sort). */
function byPosition<T extends { readonly element: HTMLElement }>(entries: Iterable<T>): T[] {
  return A.sort(entries, byDocumentPosition)
}

type DataStateOptions = { readonly variant?: "item" | "separator" | undefined }

const getDataState: {
  (
    value: string | undefined,
    itemValue: string,
    stepState: StepState | undefined,
    options: DataStateOptions
  ): (steps: ReadonlyArray<StepState>) => DataState
  (
    steps: ReadonlyArray<StepState>,
    value: string | undefined,
    itemValue: string,
    stepState: StepState | undefined,
    options: DataStateOptions
  ): DataState
} = dual(
  5,
  (
    steps: ReadonlyArray<StepState>,
    value: string | undefined,
    itemValue: string,
    stepState: StepState | undefined,
    { variant = "item" }: DataStateOptions
  ): DataState => {
    const currentIndex = indexOfStep(steps, itemValue)

    if (stepState?.completed === true) return "completed"

    if (value === itemValue) {
      return variant === "separator" ? "inactive" : "active"
    }

    if (value !== undefined && Str.isNonEmpty(value)) {
      const activeIndex = indexOfStep(steps, value)

      if (activeIndex > currentIndex) return "completed"
    }

    return "inactive"
  }
)

interface StepState {
  value: string
  completed: boolean
  disabled: boolean
}

/** The steps in the order they stand on the page, each value once. */
interface StoreState {
  steps: ReadonlyArray<StepState>
  value: string
}

/** The step whose value is `value`, or undefined when there is none. */
const stepOf: {
  (value: string): (steps: ReadonlyArray<StepState>) => StepState | undefined
  (steps: ReadonlyArray<StepState>, value: string): StepState | undefined
} = dual(2, (steps: ReadonlyArray<StepState>, value: string): StepState | undefined =>
  O.getOrUndefined(A.findFirst(steps, (step) => step.value === value))
)

/** Where the step whose value is `value` stands, from 0, or -1 when there is none. */
const indexOfStep: {
  (value: string): (steps: ReadonlyArray<StepState>) => number
  (steps: ReadonlyArray<StepState>, value: string): number
} = dual(2, (steps: ReadonlyArray<StepState>, value: string): number =>
  O.getOrElse(
    A.findFirstIndex(steps, (step) => step.value === value),
    () => -1
  )
)

/**
 * Gives `element` to a caller's ref, and returns what takes it back: the cleanup a callback ref returned, or the ref
 * set to null, as React does for a ref it holds itself.
 */
const attachRef: {
  <T>(element: T): (ref: React.Ref<T> | undefined) => () => void
  <T>(ref: React.Ref<T> | undefined, element: T): () => void
} = dual(2, <T,>(ref: React.Ref<T> | undefined, element: T): (() => void) => {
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
})

/** A caller's ref, given an element while it is on screen. */
interface HeldRef<T> {
  /** Gives `element` to `ref`, and holds both until `detach`. */
  readonly attach: {
    (element: T): (ref: React.Ref<T> | undefined) => void
    (ref: React.Ref<T> | undefined, element: T): void
  }
  /** Takes the element back from the ref it was given to. */
  readonly detach: () => void
  /** Moves the element held to `ref`, when a later draw handed another one (React did that with a new callback). */
  readonly follow: (ref: React.Ref<T> | undefined) => void
}

function holdRef<T>(): HeldRef<T> {
  let held: { readonly ref: React.Ref<T> | undefined; readonly element: T; readonly detach: () => void } | null = null
  const attach: HeldRef<T>["attach"] = dual(2, (ref: React.Ref<T> | undefined, element: T): void => {
    held = { ref, element, detach: attachRef(ref, element) }
  })
  const detach = () => {
    if (held === null) return
    const was = held
    held = null
    was.detach()
  }
  return {
    attach,
    detach,
    follow: (ref) => {
      if (held === null || held.ref === ref) return
      const element = held.element
      detach()
      attach(ref, element)
    }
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
  // Local change: callers can wait for validation before moving focus.
  readonly setStateWithValidation: {
    (direction: NavigationDirection): (value: string) => Effect.Effect<boolean>
    (value: string, direction: NavigationDirection): Effect.Effect<boolean>
  }
  readonly hasValidation: () => boolean
}

/** What the stepper's latest draw was handed: the value it follows, the caller's ref and the callbacks. */
interface RootDrawn {
  readonly value: string | undefined
  readonly userRef: React.Ref<HTMLDivElement> | undefined
  readonly callbacks: Callbacks
}

/** What a step's latest draw was handed. */
interface StepDrawn {
  readonly value: string
  readonly completed: boolean
  readonly disabled: boolean
  readonly userRef: React.Ref<HTMLDivElement> | undefined
}

/** One step on screen, made for its `useId`: the box its draw writes, and its element's ref. */
interface StepPart {
  /** Writes the box, and asks for the settle when the step changed. Nothing else is written during the draw. */
  readonly draw: (drawn: StepDrawn) => void
  /** Files the step with its stepper while the element is on screen; the same function for as long as the part is. */
  readonly ref: React.RefCallback<HTMLDivElement>
}

/** A step's element, filed with its stepper while it is on screen, with the box its draws write. */
interface FiledStep {
  readonly element: HTMLElement
  readonly drawn: MutableRef.MutableRef<StepDrawn>
  readonly held: HeldRef<HTMLDivElement>
}

/** One stepper on screen. */
interface StepperInstance {
  /**
   * The stepper's state, made at its first draw with what that draw was given (as upstream's `useRefWithInit` and
   * `useValueAsRef` started), and the same atom after.
   */
  readonly begin: {
    (value: string | undefined): (initial: string) => Atom.Writable<StoreState>
    (initial: string, value: string | undefined): Atom.Writable<StoreState>
  }
  /**
   * Writes what this draw was handed into the box; when it is another `value` than the store took, or another ref,
   * asks for the microtask in which the store takes it (and says so to `onValueChange`, as upstream's layout effect
   * did) and the element moves to the ref. The callbacks the store calls are the latest draw's.
   */
  readonly draw: (drawn: RootDrawn) => void
  readonly store: Store
  /** The stepper's element's ref, the same function for as long as the stepper is on screen. */
  readonly rootRef: React.RefCallback<HTMLDivElement>
  /** One step's part, for the step's `useId`. */
  readonly stepOf: (part: string) => Atom.Atom<StepPart>
}

const noCallbacks: Callbacks = {
  onValueChange: undefined,
  onValueComplete: undefined,
  onValueAdd: undefined,
  onValueRemove: undefined,
  onValidate: undefined
}

function makeStepper(registry: AtomRegistry.AtomRegistry): StepperInstance {
  let state: Atom.Writable<StoreState> | null = null
  const drawn = MutableRef.make<RootDrawn>({ value: undefined, userRef: undefined, callbacks: noCallbacks })
  const callbacks = (): Callbacks => MutableRef.get(drawn).callbacks
  // The `value` the stepper was last drawn with, which its store has taken.
  let followed: string | undefined
  // Keyed by the step's part (its `useId`), never by its element: Effect hashes an object by its fields, and an
  // element's reach React's whole tree (the page froze on the first draw).
  const filed = MutableHashMap.empty<string, FiledStep>()
  const rootHeld = holdRef<HTMLDivElement>()

  const stateAtom = (initial: string): Atom.Writable<StoreState> => {
    if (state !== null) return state
    const made = Atom.make<StoreState>({ steps: [], value: initial }).pipe(Atom.setIdleTTL("1 second"))
    state = made
    return made
  }

  const apply = (value: string): void => {
    if (state === null) return
    const current = registry.get(state)
    if (Object.is(current.value, value)) return
    registry.set(state, { ...current, value })
    callbacks().onValueChange?.(value)
  }
  // Local change: the latest step the person asked for wins. Each ask takes the next number, and a check that answers
  // after a newer ask moves nothing: a slow check of an earlier click never undoes a later one.
  const asked = MutableRef.make(0)

  const store: Store = {
    setValue: (value) => {
      MutableRef.incrementAndGet(asked)
      apply(value)
    },
    // Local change: a validation failure refuses the step and leaves a Debug record.
    setStateWithValidation: dual(2, (value: string, direction: NavigationDirection): Effect.Effect<boolean> =>
      Effect.suspend(() => {
        const mine = MutableRef.incrementAndGet(asked)
        const { onValidate } = callbacks()
        if (onValidate === undefined) {
          apply(value)
          return Effect.succeed(true)
        }

        const checked = Effect.gen(function* () {
          const validation = yield* Effect.try({
            try: () => onValidate(value, direction),
            catch: (cause) => new Cause.UnknownError(cause)
          })
          const isValid = Effect.isEffect(validation) ? yield* validation : validation
          // A validator used to defer the step change even when its answer was immediate.
          yield* Effect.callback<void>((resume) => queueMicrotask(() => resume(Effect.void)))
          const latest = MutableRef.get(asked) === mine
          if ((isValid ?? true) && latest) {
            yield* Effect.try({ try: () => apply(value), catch: (cause) => new Cause.UnknownError(cause) })
          }
          return (isValid ?? true) && latest
        })
        return checked.pipe(Effect.catch(() => Effect.as(Effect.logDebug("Stepper validation failed"), false)))
      })
    ),
    hasValidation: () => callbacks().onValidate !== undefined
  }

  // The stepper takes the value it was last drawn with, and its element moves to the caller's latest ref.
  const follow = settleOnce(() => {
    const latest = MutableRef.get(drawn)
    if (latest.value !== undefined && latest.value !== followed) {
      followed = latest.value
      store.setValue(latest.value)
    }
    rootHeld.follow(latest.userRef)
  })

  // The steps as their elements stand on the page, written only when they differ from what the store holds: a step
  // that is the same keeps its object, so a part that reads one step is drawn again only when that step changes.
  const settle = settleOnce(() => {
    if (state === null) return
    // Each element moves to the caller's latest ref before the store is read: a ref that sets the value (a click on a
    // trigger) is kept, never written over with what the store held before it ran.
    for (const entry of MutableHashMap.values(filed)) {
      entry.held.follow(MutableRef.get(entry.drawn).userRef)
    }
    const before = registry.get(state)
    const steps: StepState[] = []
    for (const entry of filed.pipe(MutableHashMap.values, byPosition)) {
      const step = MutableRef.get(entry.drawn)
      const known = stepOf(before.steps, step.value)
      const next =
        known !== undefined && known.completed === step.completed && known.disabled === step.disabled
          ? known
          : { value: step.value, completed: step.completed, disabled: step.disabled }
      // A value drawn twice keeps the place it first took, as a Map's key did.
      const at = indexOfStep(steps, step.value)
      if (at >= 0) steps[at] = next
      else steps.push(next)
    }
    const same = before.steps.length === steps.length && A.every(before.steps, (step, index) => steps[index] === step)
    if (same) return
    registry.set(state, { ...before, steps })
    const told = callbacks()
    for (const step of before.steps) {
      if (stepOf(steps, step.value) === undefined) told.onValueRemove?.(step.value)
    }
    for (const step of steps) {
      const known = stepOf(before.steps, step.value)
      if (known === undefined) told.onValueAdd?.(step.value)
      else if (known.completed !== step.completed) told.onValueComplete?.(step.value, step.completed)
    }
  })

  const makeStep = (part: string): StepPart => {
    const stepDrawn = MutableRef.make<StepDrawn>({ value: "", completed: false, disabled: false, userRef: undefined })
    const held = holdRef<HTMLDivElement>()
    return {
      // Every draw asks for the settle, which writes only what differs: a caller that moves keyed steps without
      // changing them draws them again, and React moves their elements without calling their refs.
      draw: (next) => {
        MutableRef.set(stepDrawn, next)
        settle()
      },
      ref: (element) => {
        if (element === null) return undefined
        held.attach(MutableRef.get(stepDrawn).userRef, element)
        MutableHashMap.set(filed, part, { element, drawn: stepDrawn, held })
        settle()
        return () => {
          held.detach()
          if (O.exists(MutableHashMap.get(filed, part), (entry) => entry.element === element)) {
            MutableHashMap.remove(filed, part)
            settle()
          }
        }
      }
    }
  }

  const rootRef: React.RefCallback<HTMLDivElement> = (element) => {
    if (element === null) return undefined
    rootHeld.attach(MutableRef.get(drawn).userRef, element)
    follow()
    return () => rootHeld.detach()
  }

  return {
    begin: dual(2, (initial: string, value: string | undefined): Atom.Writable<StoreState> => {
      if (state === null) {
        followed = value
      }
      return stateAtom(initial)
    }),
    draw: (next) => {
      const before = MutableRef.get(drawn)
      MutableRef.set(drawn, next)
      if ((next.value !== undefined && next.value !== followed) || next.userRef !== before.userRef) {
        follow()
      }
    },
    store,
    rootRef,
    stepOf: Atom.family((part: string) =>
      Atom.readable((): StepPart => makeStep(part)).pipe(Atom.setIdleTTL("1 second"))
    )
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

/** What a trigger's latest draw was handed. */
interface TriggerDrawn {
  readonly id: string
  readonly value: string
  readonly active: boolean
  readonly disabled: boolean
  readonly userRef: React.Ref<TriggerElement> | undefined
}

/** One trigger on screen, made for its `useId`: the box its draw writes, and its element's ref. */
interface TriggerPart {
  /** Writes the box, and asks for the settle when the trigger changed. Nothing else is written during the draw. */
  readonly draw: (drawn: TriggerDrawn) => void
  /** Files the trigger with its list while the element is on screen; the same function for as long as the part is. */
  readonly ref: React.RefCallback<TriggerElement>
}

/** A trigger's element, filed with its list while it is on screen, with the box its draws write. */
interface FiledTrigger {
  readonly element: TriggerElement
  readonly drawn: MutableRef.MutableRef<TriggerDrawn>
  readonly held: HeldRef<TriggerElement>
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
  /** One trigger's part, for the trigger's `useId`. */
  readonly triggerOf: (part: string) => Atom.Atom<TriggerPart>
}

function makeList(registry: AtomRegistry.AtomRegistry): ListInstance {
  const focusableItemCount = Atom.make(0).pipe(Atom.setIdleTTL("1 second"))
  // Keyed by the trigger's part (its `useId`), never by its element (as the stepper's steps are).
  const filed = MutableHashMap.empty<string, FiledTrigger>()
  const pressedWithMouse = MutableHashSet.empty<string>()
  let isClickFocus = false

  const settle = settleOnce(() => {
    let count = 0
    for (const entry of MutableHashMap.values(filed)) {
      const trigger = MutableRef.get(entry.drawn)
      entry.held.follow(trigger.userRef)
      if (!trigger.disabled) count++
    }
    if (registry.get(focusableItemCount) !== count) registry.set(focusableItemCount, count)
  })

  const makeTrigger = (part: string): TriggerPart => {
    const triggerDrawn = MutableRef.make<TriggerDrawn>({
      id: "",
      value: "",
      active: false,
      disabled: false,
      userRef: undefined
    })
    const held = holdRef<TriggerElement>()
    return {
      draw: (next) => {
        const before = MutableRef.get(triggerDrawn)
        MutableRef.set(triggerDrawn, next)
        if (before.disabled !== next.disabled || before.userRef !== next.userRef) {
          settle()
        }
      },
      ref: (element) => {
        if (element === null) return undefined
        held.attach(MutableRef.get(triggerDrawn).userRef, element)
        MutableHashMap.set(filed, part, { element, drawn: triggerDrawn, held })
        settle()
        return () => {
          held.detach()
          if (O.exists(MutableHashMap.get(filed, part), (entry) => entry.element === element)) {
            MutableHashMap.remove(filed, part)
            settle()
          }
        }
      }
    }
  }

  return {
    registry,
    tabStopId: Atom.make<string | null>(null).pipe(Atom.setIdleTTL("1 second")),
    tabbingBackOut: Atom.make(false).pipe(Atom.setIdleTTL("1 second")),
    focusableItemCount,
    getItems: () =>
      A.map(filed.pipe(MutableHashMap.values, byPosition), (entry) => {
        const trigger = MutableRef.get(entry.drawn)
        return {
          id: trigger.id,
          element: entry.element,
          value: trigger.value,
          active: trigger.active,
          disabled: trigger.disabled
        }
      }),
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
    triggerOf: Atom.family((part: string) =>
      Atom.readable((): TriggerPart => makeTrigger(part)).pipe(Atom.setIdleTTL("1 second"))
    )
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

const ScopeContext = React.createContext<StepperScope>({ root: null, list: null, item: null })

function useScope(): StepperScope {
  // oxlint-disable-next-line no-restricted-properties -- each part reads what its stepper, list and item were drawn with (file header)
  return React.useContext(ScopeContext)
}

const rootOf: {
  (consumerName: string): (scope: StepperScope) => RootScope
  (scope: StepperScope, consumerName: string): RootScope
} = dual(2, (scope: StepperScope, consumerName: string): RootScope =>
  // Local change: report a misplaced part with an Effect error.
  O.getOrThrowWith(
    O.fromNullishOr(scope.root),
    () => new Cause.IllegalArgumentError(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  )
)

const listOfScope: {
  (consumerName: string): (scope: StepperScope) => ListInstance
  (scope: StepperScope, consumerName: string): ListInstance
} = dual(2, (scope: StepperScope, consumerName: string): ListInstance =>
  // Local change: report a misplaced part with an Effect error.
  O.getOrThrowWith(
    O.fromNullishOr(scope.list),
    () => new Cause.IllegalArgumentError(`\`${consumerName}\` must be used within \`FocusProvider\``)
  )
)

const itemOf: {
  (consumerName: string): (scope: StepperScope) => string
  (scope: StepperScope, consumerName: string): string
} = dual(2, (scope: StepperScope, consumerName: string): string =>
  // Local change: report a misplaced part with an Effect error.
  O.getOrThrowWith(
    O.fromNullishOr(scope.item),
    () => new Cause.IllegalArgumentError(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``)
  )
)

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
  onValueComplete?: {
    (completed: boolean): (value: string) => void
    (value: string, completed: boolean): void
  }
  onValueAdd?: (value: string) => void
  onValueRemove?: (value: string) => void
  // Local change: a validator may answer inline or return an Effect, whose failure is a typed error.
  onValidate?: {
    (direction: NavigationDirection): (value: string) => boolean | Effect.Effect<boolean, Cause.YieldableError>
    (value: string, direction: NavigationDirection): boolean | Effect.Effect<boolean, Cause.YieldableError>
  }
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

  const instanceId = React.useId()
  const instance = useAtomValue(stepperOf(instanceId))
  const callbacks: Callbacks = { onValueChange, onValueComplete, onValueAdd, onValueRemove, onValidate }
  const state = instance.begin(value ?? defaultValue ?? "", value)
  instance.draw({ value, userRef: ref, callbacks })
  useAtomMount(state)

  const dir = DirectionPrimitive.useDirection(dirProp)

  const rootId = id ?? instanceId

  const scope: StepperScope = {
    root: { rootId, dir, orientation, activationMode, disabled, nonInteractive, loop, instance, state },
    list: null,
    item: null
  }

  const RootPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ScopeContext.Provider value={scope}>
      <RootPrimitive
        id={rootId}
        data-disabled={disabled ? "" : undefined}
        data-orientation={orientation}
        data-slot="stepper"
        dir={dir}
        {...rootProps}
        ref={instance.rootRef}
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
  const list = useAtomValue(listOf(React.useId()))
  const currentValue = useAtomValue(context.state, valueOf)
  const tabStopId = useAtomValue(list.tabStopId)
  const isTabbingBackOut = useAtomValue(list.tabbingBackOut)
  const focusableItemCount = useAtomValue(list.focusableItemCount)

  const onBlur = (event: React.FocusEvent<ListElement>) => {
    onBlurProp?.(event)
    if (event.defaultPrevented) return

    list.registry.set(list.tabbingBackOut, false)
  }

  const onFocus = (event: React.FocusEvent<ListElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    const isKeyboardFocus = !list.clickFocus.take()
    if (event.target === event.currentTarget && isKeyboardFocus && !isTabbingBackOut) {
      const entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS)
      event.currentTarget.dispatchEvent(entryFocusEvent)

      if (!entryFocusEvent.defaultPrevented) {
        const items = A.filter(list.getItems(), (item) => !item.disabled)
        const selectedItem = Str.isNonEmpty(currentValue)
          ? O.getOrUndefined(A.findFirst(items, (item) => item.value === currentValue))
          : undefined
        const activeItem = O.getOrUndefined(A.findFirst(items, (item) => item.active))
        const currentItem = O.getOrUndefined(A.findFirst(items, (item) => item.id === tabStopId))

        const candidateItems = A.filter([selectedItem, activeItem, currentItem, ...items], P.isNotUndefined)
        focusFirst(
          A.map(candidateItems, (item) => item.element),
          { preventScroll: false }
        )
      }
    }
  }

  const onMouseDown = (event: React.MouseEvent<ListElement>) => {
    onMouseDownProp?.(event)

    if (event.defaultPrevented) return

    list.clickFocus.press()
  }

  const ListPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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
  const step = useAtomValue(context.instance.stepOf(React.useId()))
  step.draw({ value: itemValue, completed, disabled, userRef: ref })

  const stepState = stepOf(steps, itemValue)
  const dataState = getDataState(steps, value, itemValue, stepState, {})

  const ItemPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ScopeContext.Provider value={{ ...scope, item: itemValue }}>
      <ItemPrimitive
        data-disabled={stepState?.disabled === true ? "" : undefined}
        data-orientation={orientation}
        data-state={dataState}
        data-slot="stepper-item"
        dir={context.dir}
        {...itemProps}
        ref={step.ref}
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
  const trigger = useAtomValue(list.triggerOf(React.useId()))
  const stepState = stepOf(steps, itemValue)

  const activationMode = context.activationMode
  const orientation = context.orientation
  const loop = context.loop

  const stepIndex = indexOfStep(steps, itemValue)

  const stepPosition = stepIndex + 1
  const stepCount = steps.length

  const triggerId = getId(context.rootId, "trigger", itemValue)
  const contentId = getId(context.rootId, "content", itemValue)
  const titleId = getId(context.rootId, "title", itemValue)
  const descriptionId = getId(context.rootId, "description", itemValue)

  const isDisabled = disabled || stepState?.disabled || context.disabled
  const isActive = value === itemValue
  const isTabStop = tabStopId === triggerId
  const dataState = getDataState(steps, value, itemValue, stepState, {})
  trigger.draw({ id: triggerId, value: itemValue, active: isTabStop, disabled: !!isDisabled, userRef: ref })

  // Local change: start validation in the click event.
  const onClick = (event: React.MouseEvent<TriggerElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    if (!isDisabled && !context.nonInteractive) {
      const currentStepIndex = indexOfStep(steps, value ?? "")
      const targetStepIndex = indexOfStep(steps, itemValue)
      const direction = targetStepIndex > currentStepIndex ? "next" : "prev"

      pageRuntime().runFork(store.setStateWithValidation(itemValue, direction))
    }
  }

  // Local change: release the mouse marker after validation, as before.
  const onFocus = (event: React.FocusEvent<TriggerElement>) => {
    onFocusProp?.(event)
    if (event.defaultPrevented) return

    list.registry.set(list.tabStopId, triggerId)

    const isKeyboardFocus = !list.mouse.pressed(triggerId)

    if (!isActive && !isDisabled && activationMode !== "manual" && !context.nonInteractive && isKeyboardFocus) {
      const currentStepIndex = indexOfStep(steps, value || "")
      const targetStepIndex = indexOfStep(steps, itemValue)
      const direction = targetStepIndex > currentStepIndex ? "next" : "prev"

      pageRuntime().runFork(
        store
          .setStateWithValidation(itemValue, direction)
          .pipe(Effect.map(() => queueMicrotask(() => list.mouse.release(triggerId))))
      )
      return
    }

    list.mouse.release(triggerId)
  }

  // Local change: move forward only after validation accepts the step.
  const onKeyDown = (event: React.KeyboardEvent<TriggerElement>) => {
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

    const focusIntent = getFocusIntent(event, { dir: context.dir, orientation })

    if (focusIntent !== undefined) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      event.preventDefault()

      const items = A.filter(list.getItems(), (item) => !item.disabled)
      let candidates = A.map(items, (item) => item.element)

      if (focusIntent === "last") {
        candidates = A.reverse(candidates)
      } else if (focusIntent === "prev" || focusIntent === "next") {
        if (focusIntent === "prev") candidates = A.reverse(candidates)
        const currentIndex = O.getOrElse(
          A.findFirstIndex(candidates, (element) => element === event.currentTarget),
          () => -1
        )
        candidates = loop ? wrapArray(candidates, currentIndex + 1) : A.drop(candidates, currentIndex + 1)
      }

      if (store.hasValidation() && A.isReadonlyArrayNonEmpty(candidates)) {
        const nextElement = candidates[0]
        const nextItem = O.getOrUndefined(A.findFirst(items, (item) => item.element === nextElement))

        if (nextItem !== undefined && nextItem.value !== itemValue) {
          const currentStepIndex = indexOfStep(steps, value || "")
          const targetStepIndex = indexOfStep(steps, nextItem.value)
          const direction: NavigationDirection = targetStepIndex > currentStepIndex ? "next" : "prev"

          if (direction === "next") {
            pageRuntime().runFork(
              store.setStateWithValidation(nextItem.value, direction).pipe(
                Effect.map((isValid) => {
                  if (isValid) queueMicrotask(() => nextElement?.focus())
                })
              )
            )
            return
          }

          store.setValue(nextItem.value)
          queueMicrotask(() => nextElement?.focus())
          return
        }
      }

      queueMicrotask(() => focusFirst(candidates, {}))
    }
  }

  const onMouseDown = (event: React.MouseEvent<TriggerElement>) => {
    onMouseDownProp?.(event)
    if (event.defaultPrevented) return

    list.mouse.press(triggerId)

    if (isDisabled) {
      event.preventDefault()
    } else {
      list.registry.set(list.tabStopId, triggerId)
    }
  }

  const TriggerPrimitive = asChild === true ? SlotPrimitive.Slot : "button"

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
      ref={trigger.ref}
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
  children?: React.ReactNode | ((dataState: DataState) => React.ReactNode)
}

function StepperIndicator(props: StepperIndicatorProps) {
  const { className, children, asChild, ref, ...indicatorProps } = props

  const scope = useScope()
  const context = rootOf(scope, INDICATOR_NAME)
  const itemValue = itemOf(scope, INDICATOR_NAME)

  const { value, steps } = useAtomValue(context.state)
  const stepState = stepOf(steps, itemValue)

  const stepPosition = indexOfStep(steps, itemValue) + 1

  const dataState = getDataState(steps, value, itemValue, stepState, {})

  const IndicatorPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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
      ) : P.isTruthy(children) ? (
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

  const stepIndex = indexOfStep(steps, itemValue)

  const isLastStep = stepIndex === steps.length - 1

  if (isLastStep && !forceMount) return null

  const dataState = getDataState(steps, value, itemValue, stepOf(steps, itemValue), { variant: "separator" })

  const SeparatorPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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

interface StepperTitleProps extends React.ComponentProps<"span"> {
  asChild?: boolean
}

function StepperTitle(props: StepperTitleProps) {
  const { className, asChild, ref, ...titleProps } = props

  const scope = useScope()
  const context = rootOf(scope, TITLE_NAME)
  const itemValue = itemOf(scope, TITLE_NAME)

  const titleId = getId(context.rootId, "title", itemValue)

  const TitlePrimitive = asChild === true ? SlotPrimitive.Slot : "span"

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

interface StepperDescriptionProps extends React.ComponentProps<"span"> {
  asChild?: boolean
}

function StepperDescription(props: StepperDescriptionProps) {
  const { className, asChild, ref, ...descriptionProps } = props

  const scope = useScope()
  const context = rootOf(scope, DESCRIPTION_NAME)
  const itemValue = itemOf(scope, DESCRIPTION_NAME)

  const descriptionId = getId(context.rootId, "description", itemValue)

  const DescriptionPrimitive = asChild === true ? SlotPrimitive.Slot : "span"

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

  const ContentPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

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

  const stepKeys = A.map(steps, (step) => step.value)
  const currentIndex = Str.isNonEmpty(value)
    ? O.getOrElse(
        A.findFirstIndex(stepKeys, (key) => key === value),
        () => -1
      )
    : -1
  const isDisabled = disabled || currentIndex <= 0

  // Local change: the previous step needs no asynchronous validation.
  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented || isDisabled) return

    const prevIndex = Math.max(currentIndex - 1, 0)
    const prevStepValue = stepKeys[prevIndex]

    if (prevStepValue !== undefined && Str.isNonEmpty(prevStepValue)) {
      store.setValue(prevStepValue)
    }
  }

  const PrevPrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return <PrevPrimitive type="button" data-slot="stepper-prev" disabled={isDisabled} {...prevProps} onClick={onClick} />
}

function StepperNext(props: ButtonProps) {
  const { asChild, onClick: onClickProp, disabled, ...nextProps } = props

  const context = rootOf(useScope(), NEXT_NAME)
  const store = context.instance.store
  const { value, steps } = useAtomValue(context.state)

  const stepKeys = A.map(steps, (step) => step.value)
  const currentIndex = Str.isNonEmpty(value)
    ? O.getOrElse(
        A.findFirstIndex(stepKeys, (key) => key === value),
        () => -1
      )
    : -1
  const isDisabled = disabled || currentIndex >= stepKeys.length - 1

  // Local change: run forward validation when Next is pressed.
  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented || isDisabled) return

    const nextIndex = Math.min(currentIndex + 1, stepKeys.length - 1)
    const nextStepValue = stepKeys[nextIndex]

    if (nextStepValue !== undefined && Str.isNonEmpty(nextStepValue)) {
      pageRuntime().runFork(store.setStateWithValidation(nextStepValue, "next"))
    }
  }

  const NextPrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return <NextPrimitive type="button" data-slot="stepper-next" disabled={isDisabled} {...nextProps} onClick={onClick} />
}

export {
  /**
   * Move through an ordered workflow one step at a time.
   *
   * @category constructors
   */
  Stepper,
  /**
   * Read the content associated with the current step.
   *
   * @category constructors
   */
  StepperContent,
  /**
   * Read the instructions or context for a step.
   *
   * @category constructors
   */
  StepperDescription,
  /**
   * Recognize a step’s position or completion state.
   *
   * @category constructors
   */
  StepperIndicator,
  /**
   * Keep one step’s trigger, label and indicator together.
   *
   * @category constructors
   */
  StepperItem,
  /**
   * Navigate the sequence of available steps.
   *
   * @category constructors
   */
  StepperList,
  /**
   * Advance to the next available step.
   *
   * @category constructors
   */
  StepperNext,
  /**
   * Return to the preceding available step.
   *
   * @category constructors
   */
  StepperPrev,
  /**
   * Configures step selection, orientation and callbacks for the workflow.
   *
   * @category models
   */
  type StepperProps,
  /**
   * See the connection between adjacent steps.
   *
   * @category constructors
   */
  StepperSeparator,
  /**
   * Identify a step from its label.
   *
   * @category constructors
   */
  StepperTitle,
  /**
   * Select an available step from the step list.
   *
   * @category constructors
   */
  StepperTrigger,
  /**
   * Subscribe to a selected part of the surrounding stepper’s state.
   *
   * @category getters
   */
  useStore as useStepper
}
