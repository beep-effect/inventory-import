/**
 * A stepper on ui-sdk's Tabs: each step is a tab, and each step's content is a panel.
 *
 * **Details**
 *
 * Tabs owns the selection, the focus and the arrow keys. The stepper keeps what Tabs does not: the steps in the order
 * they stand on the page (for each indicator's number, the separators, and Prev and Next), each step's status, and
 * `onValidate`, which can refuse a step before Tabs moves to it. Prev, Next and `useStepper` select through the Tabs
 * controller, so every change reaches `onValueChange` with ui-sdk's details.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ChangeDetails } from "@ui-sdk/core"
import type { TabsController, TabsValueChangeReason } from "@ui-sdk/react/tabs"
import {
  Tabs as TabsPart,
  TabsList as TabsListPart,
  TabsPanel as TabsPanelPart,
  TabsTab as TabsTabPart,
  createTabsController
} from "@ui-sdk/react/tabs"
import { cn } from "cn"
import { Check } from "lucide-react"
import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { Button } from "@inventory/ui/components/button"

type Orientation = "horizontal" | "vertical"
type NavigationDirection = "next" | "prev"
type StepStatus = "inactive" | "active" | "completed"
type StepperChangeDetails = ChangeDetails<TabsValueChangeReason>

interface StepState {
  readonly value: string
  readonly completed: boolean
  readonly disabled: boolean
}

const byDocumentPosition = Order.make<{ readonly element: HTMLElement }>((a, b) => {
  const position = a.element.compareDocumentPosition(b.element)
  if ((position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) return -1
  if ((position & Node.DOCUMENT_POSITION_PRECEDING) !== 0) return 1
  return 0
})

/** Where the step whose value is `value` stands, from 0, or -1 when there is none. */
function indexIn(input: { readonly steps: ReadonlyArray<StepState>; readonly value: string }): number {
  return O.getOrElse(
    A.findFirstIndex(input.steps, (step) => step.value === input.value),
    () => -1
  )
}

/**
 * A step's status: completed when it says so or stands before the current step, active when it is the current step
 * (a separator counts the current step as inactive), inactive otherwise.
 */
function statusOf(input: {
  readonly steps: ReadonlyArray<StepState>
  readonly value: string
  readonly step: string
  readonly separator: boolean
}): StepStatus {
  const own = A.findFirst(input.steps, (step) => step.value === input.step)
  if (O.exists(own, (step) => step.completed)) return "completed"
  if (input.value === input.step) return input.separator ? "inactive" : "active"
  if (Str.isNonEmpty(input.value)) {
    const current = indexIn({ steps: input.steps, value: input.value })
    if (current > indexIn({ steps: input.steps, value: input.step })) return "completed"
  }
  return "inactive"
}

/**
 * Gives `element` to a caller's ref, and returns what takes it back: the cleanup a callback ref returned, or the ref
 * set to null, as React does for a ref it holds itself.
 */
function attachRef<T>(input: { readonly ref: React.Ref<T> | undefined; readonly element: T }): () => void {
  const { ref, element } = input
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

/** Runs `settle` once in a microtask, however many times it is asked for before then: after the commit. */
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

/** What the stepper's latest draw was handed, which its asks read. */
interface RootDrawn {
  readonly value: string
  readonly controlled: boolean
  readonly onValueChange: StepperProps["onValueChange"]
  readonly onValueComplete: StepperProps["onValueComplete"]
  readonly onValidate: StepperProps["onValidate"]
}

/** What a step's latest draw was handed. */
interface StepDrawn {
  readonly step: StepState
  readonly userRef: React.Ref<HTMLDivElement> | undefined
}

/** A step's element, filed with its stepper while it is on screen, with the box its draws write. */
interface FiledStep {
  readonly element: HTMLElement
  readonly drawn: MutableRef.MutableRef<StepDrawn>
}

/** One step on screen, made for its `useId`. */
interface StepPart {
  /** Writes what the step was drawn with, and asks for the settle. */
  readonly draw: (drawn: StepDrawn) => void
  /** Files the step with its stepper while the element is on screen; the same function for as long as the part is. */
  readonly ref: React.RefCallback<HTMLDivElement>
}

/** One stepper on screen. */
interface StepperInstance {
  /** The steps in the order they stand on the page, each value once. */
  readonly steps: Atom.Writable<ReadonlyArray<StepState>>
  /** The step an uncontrolled stepper holds, once a step was chosen. */
  readonly held: Atom.Writable<O.Option<string>>
  /** What Prev, Next and `useStepper` select through. */
  readonly controller: TabsController
  /** Writes what the stepper was drawn with. */
  readonly draw: (drawn: RootDrawn) => void
  /** Takes the step Tabs asks for, after `onValidate` agrees. */
  readonly ask: (asked: { readonly value: string; readonly details: StepperChangeDetails }) => void
  /** One step's part, for the step's `useId`. */
  readonly stepOf: (part: string) => Atom.Atom<StepPart>
}

function makeStepper(registry: AtomRegistry.AtomRegistry): StepperInstance {
  const steps = Atom.make<ReadonlyArray<StepState>>([]).pipe(Atom.setIdleTTL("1 second"))
  const held = Atom.make<O.Option<string>>(O.none()).pipe(Atom.setIdleTTL("1 second"))
  const controller = createTabsController()
  const drawn = MutableRef.make<RootDrawn>({
    value: "",
    controlled: false,
    onValueChange: undefined,
    onValueComplete: undefined,
    onValidate: undefined
  })
  // Keyed by the step's part (its `useId`), never by its element: Effect hashes an object by its fields.
  const filed = MutableHashMap.empty<string, FiledStep>()
  // The latest step the person asked for wins: a slow check of an earlier ask never undoes a later one.
  const asked = MutableRef.make(0)

  const commit = (change: { readonly value: string; readonly details: StepperChangeDetails }): void => {
    const latest = MutableRef.get(drawn)
    if (!latest.controlled) registry.set(held, O.some(change.value))
    latest.onValueChange?.(change.value, change.details)
  }

  const validated = Effect.fnUntraced(function* (check: {
    readonly value: string
    readonly direction: NavigationDirection
    readonly mine: number
    readonly details: StepperChangeDetails
    readonly onValidate: NonNullable<StepperProps["onValidate"]>
  }): Effect.fn.Return<void> {
    const answer = yield* Effect.try({
      try: () => check.onValidate(check.value, check.direction),
      catch: (cause) => new Cause.UnknownError(cause)
    }).pipe(
      Effect.flatMap(
        (validation): Effect.Effect<boolean, Cause.YieldableError | Cause.UnknownError> =>
          Effect.isEffect(validation) ? validation : Effect.succeed(validation)
      ),
      Effect.catch(() => Effect.as(Effect.logDebug("Stepper validation failed"), false))
    )
    if (answer && MutableRef.get(asked) === check.mine) {
      commit({ value: check.value, details: check.details })
    }
  })

  const ask: StepperInstance["ask"] = ({ value, details }) => {
    const mine = MutableRef.incrementAndGet(asked)
    const latest = MutableRef.get(drawn)
    const onValidate = latest.onValidate
    if (onValidate === undefined) {
      commit({ value, details })
      return
    }
    // Tabs waits for the answer: the stepper is controlled, and the check commits the step when it agrees.
    details.cancel()
    const all = registry.get(steps)
    const direction: NavigationDirection =
      indexIn({ steps: all, value }) > indexIn({ steps: all, value: latest.value }) ? "next" : "prev"
    pageRuntime().runFork(validated({ value, direction, mine, details, onValidate }))
  }

  // The steps as their elements stand on the page, written only when they differ: a step that is the same keeps its
  // object, so a part that reads it is drawn again only when it changes.
  const settle = settleOnce(() => {
    const before = registry.get(steps)
    const next: StepState[] = []
    for (const entry of A.sort(MutableHashMap.values(filed), byDocumentPosition)) {
      const step = MutableRef.get(entry.drawn).step
      const known = A.findFirst(before, (old) => old.value === step.value)
      const kept = O.filter(known, (old) => old.completed === step.completed && old.disabled === step.disabled)
      // A value drawn twice keeps the place it first took.
      if (indexIn({ steps: next, value: step.value }) < 0) next.push(O.getOrElse(kept, () => step))
    }
    const same = before.length === next.length && A.every(before, (step, index) => next[index] === step)
    if (same) return
    registry.set(steps, next)
    const told = MutableRef.get(drawn)
    for (const step of next) {
      const known = A.findFirst(before, (old) => old.value === step.value)
      if (O.exists(known, (old) => old.completed !== step.completed)) {
        told.onValueComplete?.(step.value, step.completed)
      }
    }
  })

  const makeStep = (part: string): StepPart => {
    const stepDrawn = MutableRef.make<StepDrawn>({
      step: { value: "", completed: false, disabled: false },
      userRef: undefined
    })
    return {
      draw: (next) => {
        MutableRef.set(stepDrawn, next)
        settle()
      },
      ref: (element) => {
        if (element === null) return undefined
        const release = attachRef({ ref: MutableRef.get(stepDrawn).userRef, element })
        MutableHashMap.set(filed, part, { element, drawn: stepDrawn })
        settle()
        return () => {
          release()
          MutableHashMap.remove(filed, part)
          settle()
        }
      }
    }
  }

  return {
    steps,
    held,
    controller,
    draw: (next) => MutableRef.set(drawn, next),
    ask,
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

interface RootScope {
  readonly rootId: string
  readonly orientation: Orientation
  readonly disabled: boolean
  readonly instance: StepperInstance
  readonly value: string
}

interface ItemScope {
  readonly value: string
  readonly disabled: boolean
}

const RootContext = React.createContext<O.Option<RootScope>>(O.none())
const ItemContext = React.createContext<O.Option<ItemScope>>(O.none())

// React's context is the one way a part reaches its stepper across a portal (the step list is drawn into the page's
// bar), and it is read in the draw; an atom would need it written during the draw.
function useRoot(): O.Option<RootScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given above
  return React.useContext(RootContext)
}

function useItem(): O.Option<ItemScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given in useRoot
  return React.useContext(ItemContext)
}

/** What a part drawn outside a stepper reads: no steps. */
const noSteps = Atom.make<ReadonlyArray<StepState>>([]).pipe(Atom.keepAlive)

/** The steps of the stepper around, in page order, read from its atom. */
function useSteps(root: O.Option<RootScope>): ReadonlyArray<StepState> {
  return useAtomValue(O.match(root, { onNone: () => noSteps, onSome: (scope) => scope.instance.steps }))
}

const idOf = (input: { readonly rootId: string; readonly part: "title" | "description"; readonly value: string }) =>
  `${input.rootId}-${input.part}-${input.value}`

type StepperProps = Omit<
  React.ComponentProps<typeof TabsPart>,
  "className" | "value" | "defaultValue" | "onValueChange" | "controller" | "activation" | "orientation"
> & {
  readonly className?: string
  readonly value?: string
  readonly defaultValue?: string
  /** Runs when the step changes, with ui-sdk's details; a step `onValidate` refused never reaches it. */
  readonly onValueChange?: ((value: string, details: StepperChangeDetails) => void) | undefined
  /** Runs when a step's `completed` changes, after it first stood on the page. */
  readonly onValueComplete?: {
    (completed: boolean): (value: string) => void
    (value: string, completed: boolean): void
  }
  /** Asked before a step changes; `false`, a failure or a later ask keeps the step where it is. */
  readonly onValidate?: {
    (direction: NavigationDirection): (value: string) => boolean | Effect.Effect<boolean, Cause.YieldableError>
    (value: string, direction: NavigationDirection): boolean | Effect.Effect<boolean, Cause.YieldableError>
  }
  /** `"automatic"` moves to a step as the arrow keys focus it; `"manual"` waits for Enter or Space. */
  readonly activation?: "automatic" | "manual"
  readonly orientation?: Orientation
  readonly disabled?: boolean
}

function Stepper(props: StepperProps) {
  const {
    value: valueProp,
    defaultValue,
    onValueChange,
    onValueComplete,
    onValidate,
    orientation = "horizontal",
    activation = "automatic",
    disabled = false,
    loop = false,
    className,
    id,
    ...rootProps
  } = props

  const instanceId = React.useId()
  const instance = useAtomValue(stepperOf(instanceId))
  const held = useAtomValue(instance.held)
  const value = valueProp ?? O.getOrElse(held, () => defaultValue ?? "")
  instance.draw({ value, controlled: valueProp !== undefined, onValueChange, onValueComplete, onValidate })

  const rootId = id ?? instanceId
  const scope: RootScope = { rootId, orientation, disabled, instance, value }

  return (
    <RootContext.Provider value={O.some(scope)}>
      <TabsPart
        id={rootId}
        value={Str.isEmpty(value) ? null : value}
        onValueChange={(next, details) => {
          // A stepper always has a step: Tabs' "nothing selected" is refused.
          if (next === null) {
            details.cancel()
            return
          }
          instance.ask({ value: next, details })
        }}
        controller={instance.controller}
        activation={activation}
        orientation={orientation}
        loop={loop}
        data-disabled={disabled ? "" : undefined}
        className={cn("flex gap-6", orientation === "horizontal" ? "w-full flex-col" : "flex-row", className)}
        {...rootProps}
      />
    </RootContext.Provider>
  )
}

function StepperList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsListPart>, "className"> & { readonly className?: string }) {
  const orientation = O.match(useRoot(), {
    onNone: (): Orientation => "horizontal",
    onSome: (root) => root.orientation
  })
  return (
    <TabsListPart
      className={cn(
        "flex outline-none",
        orientation === "horizontal" ? "flex-row items-center" : "flex-col items-start",
        className
      )}
      {...props}
    />
  )
}

/** What a step drawn outside a stepper files: nothing. */
const noStep = Atom.readable(
  (): StepPart => ({
    draw: () => undefined,
    ref: () => undefined
  })
).pipe(Atom.keepAlive)

interface StepperItemProps extends React.ComponentProps<"div"> {
  value: string
  completed?: boolean
  disabled?: boolean
}

function StepperItem(props: StepperItemProps) {
  const { value: itemValue, completed = false, disabled = false, className, children, ref, ...itemProps } = props

  const root = useRoot()
  const steps = useSteps(root)
  const part = React.useId()
  const step = useAtomValue(
    O.match(root, { onNone: () => noStep, onSome: (scope) => scope.instance.stepOf(part) })
  )
  step.draw({ step: { value: itemValue, completed, disabled }, userRef: ref })

  return O.match(root, {
    onNone: () => null,
    onSome: (scope) => (
      <ItemContext.Provider value={O.some({ value: itemValue, disabled: disabled || scope.disabled })}>
        <div
          data-disabled={disabled || scope.disabled ? "" : undefined}
          data-orientation={scope.orientation}
          data-status={statusOf({ steps, value: scope.value, step: itemValue, separator: false })}
          data-slot="stepper-item"
          {...itemProps}
          ref={step.ref}
          className={cn(
            "relative flex items-center not-last:flex-1",
            scope.orientation === "horizontal" ? "flex-row" : "flex-col",
            className
          )}
        >
          {children}
        </div>
      </ItemContext.Provider>
    )
  })
}

function StepperTrigger({
  className,
  disabled,
  ...props
}: Omit<React.ComponentProps<typeof TabsTabPart>, "className" | "value"> & { readonly className?: string }) {
  const item = useItem()
  return O.match(item, {
    onNone: () => null,
    onSome: (scope) => (
      <TabsTabPart
        value={scope.value}
        disabled={disabled === true || scope.disabled}
        className={cn(
          "inline-flex items-center justify-center gap-3 rounded-md text-left transition-all outline-none not-has-data-[slot=description]:rounded-full not-has-data-[slot=title]:rounded-full focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className
        )}
        {...props}
      />
    )
  })
}

interface StepperIndicatorProps extends Omit<React.ComponentProps<"div">, "children"> {
  children?: React.ReactNode | ((status: StepStatus) => React.ReactNode)
}

function StepperIndicator(props: StepperIndicatorProps) {
  const { className, children, ...indicatorProps } = props
  const root = useRoot()
  const item = useItem()
  const steps = useSteps(root)

  return O.match(O.all({ root, item }), {
    onNone: () => null,
    onSome: (scope) => {
      const status = statusOf({ steps, value: scope.root.value, step: scope.item.value, separator: false })
      const position = indexIn({ steps, value: scope.item.value }) + 1
      // Only the current step is filled; done steps are outlined ticks (a row of filled icon circles read as
      // decoration and failed the taste inspector in dark).
      return (
        <div
          data-status={status}
          data-slot="stepper-indicator"
          {...indicatorProps}
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border border-input bg-background text-sm font-medium text-muted-foreground tabular-nums transition-colors data-[status=active]:border-primary data-[status=active]:bg-primary data-[status=active]:text-primary-foreground data-[status=completed]:border-foreground/40 data-[status=completed]:bg-transparent data-[status=completed]:text-foreground",
            className
          )}
        >
          {typeof children === "function" ? (
            children(status)
          ) : P.isTruthy(children) ? (
            children
          ) : status === "completed" ? (
            <Check className="size-4" />
          ) : (
            position
          )}
        </div>
      )
    }
  })
}

function StepperSeparator(props: React.ComponentProps<"div">) {
  const { className, ...separatorProps } = props
  const root = useRoot()
  const item = useItem()
  const steps = useSteps(root)

  return O.match(O.all({ root, item }), {
    onNone: () => null,
    onSome: (scope) => {
      // The last step has no line after it.
      if (indexIn({ steps, value: scope.item.value }) === steps.length - 1) return null
      const orientation = scope.root.orientation
      return (
        <div
          role="separator"
          aria-hidden="true"
          aria-orientation={orientation}
          data-orientation={orientation}
          data-status={statusOf({ steps, value: scope.root.value, step: scope.item.value, separator: true })}
          data-slot="stepper-separator"
          {...separatorProps}
          className={cn(
            "bg-border transition-colors data-[status=active]:bg-primary data-[status=completed]:bg-primary",
            // `min-w-3`: a step with its name beside it squeezed its line to nothing on a phone, so the next step's
            // number sat against the name.
            orientation === "horizontal" ? "h-px min-w-3 flex-1" : "h-10 w-px",
            className
          )}
        />
      )
    }
  })
}

function StepperTitle(props: React.ComponentProps<"span">) {
  const { className, ...titleProps } = props
  const id = O.match(O.all({ root: useRoot(), item: useItem() }), {
    onNone: () => undefined,
    onSome: (scope) => idOf({ rootId: scope.root.rootId, part: "title", value: scope.item.value })
  })
  return <span id={id} data-slot="title" {...titleProps} className={cn("text-sm font-medium", className)} />
}

function StepperDescription(props: React.ComponentProps<"span">) {
  const { className, ...descriptionProps } = props
  const id = O.match(O.all({ root: useRoot(), item: useItem() }), {
    onNone: () => undefined,
    onSome: (scope) => idOf({ rootId: scope.root.rootId, part: "description", value: scope.item.value })
  })
  return (
    <span
      id={id}
      data-slot="description"
      {...descriptionProps}
      className={cn("text-xs text-muted-foreground", className)}
    />
  )
}

function StepperContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsPanelPart>, "className"> & { readonly className?: string }) {
  return <TabsPanelPart className={cn("flex-1 outline-none", className)} {...props} />
}

/** The step `offset` places from the current one, when there is one. */
function stepBeside(input: {
  readonly steps: ReadonlyArray<StepState>
  readonly value: string
  readonly offset: -1 | 1
}): O.Option<string> {
  const current = indexIn({ steps: input.steps, value: input.value })
  if (current < 0) return O.none()
  return O.map(A.get(input.steps, current + input.offset), (step) => step.value)
}

function StepperPrev(props: React.ComponentProps<typeof Button>) {
  const { onClick: onClickProp, disabled, ...prevProps } = props
  const root = useRoot()
  const steps = useSteps(root)
  const target = O.flatMap(root, (scope) => stepBeside({ steps, value: scope.value, offset: -1 }))

  return (
    <Button
      type="button"
      disabled={disabled === true || O.isNone(target)}
      {...prevProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(O.all({ root, target }), (scope) => scope.root.instance.controller.select(scope.target))
      }}
    />
  )
}

function StepperNext(props: React.ComponentProps<typeof Button>) {
  const { onClick: onClickProp, disabled, ...nextProps } = props
  const root = useRoot()
  const steps = useSteps(root)
  const target = O.flatMap(root, (scope) => stepBeside({ steps, value: scope.value, offset: 1 }))

  return (
    <Button
      type="button"
      disabled={disabled === true || O.isNone(target)}
      {...nextProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(O.all({ root, target }), (scope) => scope.root.instance.controller.select(scope.target))
      }}
    />
  )
}

/** What `useStepper` reads from the stepper around it. */
interface StepperView {
  /** The current step, or `""` before one is chosen. */
  readonly value: string
  /** Asks for a step, through `onValidate` as a click does; refused for a disabled step. */
  readonly setValue: (next: string) => void
  readonly orientation: Orientation
}

/** The stepper around: its current step, a way to ask for another, and its orientation. */
function useStepper(): O.Option<StepperView> {
  return O.map(useRoot(), (scope) => ({
    value: scope.value,
    setValue: (next: string) => {
      scope.instance.controller.select(next)
    },
    orientation: scope.orientation
  }))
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
   * Read the surrounding stepper’s current step and ask for another.
   *
   * @category getters
   */
  useStepper
}
