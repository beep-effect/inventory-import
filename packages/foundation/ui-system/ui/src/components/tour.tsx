/**
 * A guided tour that positions each step beside its target and restores focus when the tour closes.
 *
 * **Details**
 *
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4); no longer as its registry has it.
 * One tour on screen is one instance, made for its `useId` (`tourInstance`): whether it is open and its step when the
 * tour set them itself, its steps in the order they mounted, and the spotlight's cut-out are its atoms. An `open` or a
 * `value` the caller holds wins from the draw in which it changes until the tour changes it (`resolve`), as upstream's
 * layout effects pushed each change of the prop into its store. Each step is an instance of its own (`stepInstance`),
 * listed in its tour while it is mounted (`registration`, which also holds the focus guards upstream added per step).
 * What upstream did while the tour is open (Escape, the scroll lock, the element focused before) is an atom read while
 * it is open, whose finalizer is the close; what it did while a step is on screen (the focus trap, a press or a focus
 * outside) starts when React attaches the step's element (`onScreenRef`) and stops when React takes it back; the
 * spotlight follows its target from floating-ui's own `whileElementsMounted`, beside `autoUpdate`, so it starts and
 * stops with the position and follows a new target. The handlers and listeners read the props of the latest draw
 * (`drawn`), as upstream's refs did. The parts read what the tour and their step were drawn with from one React context,
 * the one hook left that is not a `useId` or a library's own.
 *
 * The rule this file protects: a listener started while the tour is open or a step is on screen is removed when it
 * closes or the step leaves, never left behind, and the ref handed to each element is one object for the element's
 * life, so React attaches it once and not after every draw.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Middleware, Placement, UseFloatingOptions } from "@floating-ui/react-dom"
import {
  autoUpdate,
  flip,
  hide,
  limitShift,
  offset,
  arrow as onArrow,
  shift,
  useFloating
} from "@floating-ui/react-dom"
import { cn } from "cn"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import * as React from "react"
import * as ReactDOM from "react-dom"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { Button } from "@inventory/ui/components/button"
import type { Keep } from "@inventory/ui/components/data-grid/data-grid-state"
import { drawnRefs, keepOne, onScreenRef, refKey } from "@inventory/ui/components/data-grid/data-grid-state"

const ROOT_NAME = "Tour"
const PORTAL_NAME = "TourPortal"
const STEP_NAME = "TourStep"
const SPOTLIGHT_NAME = "TourSpotlight"
const SPOTLIGHT_RING_NAME = "TourSpotlightRing"
const ARROW_NAME = "TourArrow"
const HEADER_NAME = "TourHeader"
const TITLE_NAME = "TourTitle"
const DESCRIPTION_NAME = "TourDescription"
const CLOSE_NAME = "TourClose"
const PREV_NAME = "TourPrev"
const NEXT_NAME = "TourNext"
const SKIP_NAME = "TourSkip"
const STEP_COUNTER_NAME = "TourStepCounter"
const FOOTER_NAME = "TourFooter"

const POINTER_DOWN_OUTSIDE = "tour.pointerDownOutside"
const INTERACT_OUTSIDE = "tour.interactOutside"
const OPEN_AUTO_FOCUS = "tour.openAutoFocus"
const CLOSE_AUTO_FOCUS = "tour.closeAutoFocus"
const EVENT_OPTIONS = { bubbles: false, cancelable: true }

const SIDE_OPTIONS = ["top", "right", "bottom", "left"] as const
const ALIGN_OPTIONS = ["start", "center", "end"] as const

const DEFAULT_ALIGN_OFFSET = 0
const DEFAULT_SIDE_OFFSET = 16
const DEFAULT_SPOTLIGHT_PADDING = 4

type Side = (typeof SIDE_OPTIONS)[number]
type Align = (typeof ALIGN_OPTIONS)[number]
type Direction = "ltr" | "rtl"

interface ScrollOffset {
  top?: number
  bottom?: number
  left?: number
  right?: number
}

type Boundary = Element | null

interface DivProps extends React.ComponentProps<"div"> {
  asChild?: boolean
}

type StepElement = React.ComponentRef<typeof TourStep>
type CloseElement = React.ComponentRef<typeof TourClose>
type PrevElement = React.ComponentRef<typeof TourPrev>
type NextElement = React.ComponentRef<typeof TourNext>
type SkipElement = React.ComponentRef<typeof TourSkip>

/** An element focus can be moved to: what the focus trap records and moves to. */
type FocusableElement = HTMLElement | SVGElement

const OPPOSITE_SIDE: Record<Side, Side> = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right"
}

/**
 * @see https://github.com/radix-ui/primitives/blob/main/packages/react/focus-guards/src/focus-guards.tsx
 */
let focusGuardCount = 0

function createFocusGuard() {
  const element = document.createElement("span")
  element.setAttribute("data-tour-focus-guard", "")
  element.tabIndex = 0
  element.style.outline = "none"
  element.style.opacity = "0"
  element.style.position = "fixed"
  element.style.pointerEvents = "none"
  return element
}

/** Upstream's `useFocusGuards` mount: the guards at the body's edges, counted per step mounted. */
function addFocusGuards() {
  if (typeof document === "undefined") return
  const edgeGuards = document.querySelectorAll("[data-tour-focus-guard]")
  document.body.insertAdjacentElement("afterbegin", edgeGuards[0] ?? createFocusGuard())
  document.body.insertAdjacentElement("beforeend", edgeGuards[1] ?? createFocusGuard())
  focusGuardCount++
}

/** Upstream's `useFocusGuards` cleanup: the last step to go takes the guards with it. */
function removeFocusGuards() {
  if (typeof document === "undefined") return
  if (focusGuardCount === 1) {
    const guards = document.querySelectorAll("[data-tour-focus-guard]")
    for (const node of guards) {
      node.remove()
    }
  }
  focusGuardCount--
}

function getDataState(open: boolean) {
  return open ? "open" : "closed"
}

interface StepData {
  target: string | React.RefObject<HTMLElement> | HTMLElement
  align?: Align | undefined
  alignOffset?: number | undefined
  side?: Side | undefined
  sideOffset?: number | undefined
  collisionBoundary?: Boundary | Boundary[] | undefined
  collisionPadding?: number | Partial<Record<Side, number>> | undefined
  arrowPadding?: number | undefined
  sticky?: "partial" | "always" | undefined
  hideWhenDetached?: boolean | undefined
  avoidCollisions?: boolean | undefined
  onStepEnter?: (() => void) | undefined
  onStepLeave?: (() => void) | undefined
  required?: boolean | undefined
}

type PointerDownOutsideEvent = CustomEvent<{ originalEvent: PointerEvent }>
type InteractOutsideEvent = CustomEvent<{
  originalEvent: PointerEvent | FocusEvent
}>
type OpenAutoFocusEvent = CustomEvent<Record<string, never>>
type CloseAutoFocusEvent = CustomEvent<Record<string, never>>

/** A value the tour set itself, with the caller's prop as it stood then (`token`): it stands until that prop changes. */
interface Stored<A> {
  readonly value: A
  readonly token: object
}

interface SpotlightRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** The spotlight's cut-out: the backdrop's clip path and the ring's box. */
interface Mask {
  readonly path: string
  readonly rect: SpotlightRect | null
}

const noMask: Mask = { path: "", rect: null }

/** What the tour's latest draw was given: the handlers and listeners read it when they run, as upstream's refs. */
interface TourDraw {
  readonly openProp: boolean | undefined
  readonly defaultOpen: boolean
  readonly openToken: object
  readonly valueProp: number | undefined
  readonly defaultValue: number
  readonly valueToken: object
  readonly onOpenChange: ((open: boolean) => void) | undefined
  readonly onValueChange: ((step: number) => void) | undefined
  readonly onComplete: (() => void) | undefined
  readonly onSkip: (() => void) | undefined
  readonly onEscapeKeyDown: ((event: KeyboardEvent) => void) | undefined
  readonly onPointerDownOutside: ((event: PointerDownOutsideEvent) => void) | undefined
  readonly onInteractOutside: ((event: InteractOutsideEvent) => void) | undefined
  readonly onOpenAutoFocus: ((event: OpenAutoFocusEvent) => void) | undefined
  readonly onCloseAutoFocus: ((event: CloseAutoFocusEvent) => void) | undefined
  readonly autoScroll: boolean
  readonly scrollBehavior: ScrollBehavior
  readonly scrollOffset: ScrollOffset | undefined
  readonly spotlightPadding: number
  readonly dismissible: boolean
}

/** What a step was drawn with, for the parts drawn inside it. */
interface StepParts {
  readonly stepId: string
  // Local patch: ids so the step is announced as a dialog named by its title.
  readonly titleId: string
  readonly descriptionId: string
  readonly arrowX: number | undefined
  readonly arrowY: number | undefined
  readonly placedAlign: Align
  readonly placedSide: Side
  readonly shouldHideArrow: boolean
}

/** What the parts read in the draw: the tour, its open and step as drawn, its layout props, and the step around them. */
interface PartsDraw {
  readonly tour: TourInstance
  readonly open: boolean
  readonly value: number
  readonly dir: Direction
  readonly alignOffset: number
  readonly sideOffset: number
  readonly modal: boolean
  readonly stepFooter: React.ReactElement | undefined
  readonly step: StepParts | null
  /** Inside the footer the tour gives every step (`stepFooter`): a `TourFooter` there is not the step's own. */
  readonly defaultFooter: boolean
}

/** One tour on screen: its atoms, the props of its latest draw, and the slots that keep what upstream memoized. */
interface TourInstance {
  readonly registry: AtomRegistry.AtomRegistry
  readonly storedOpen: Atom.Writable<Stored<boolean> | null>
  readonly storedValue: Atom.Writable<Stored<number> | null>
  readonly steps: Atom.Writable<ReadonlyArray<StepInstance>>
  readonly mask: Atom.Writable<Mask>
  readonly drawn: React.RefObject<TourDraw | null>
  readonly portal: React.RefObject<HTMLElement | null>
  /** The element focused before the tour opened, given the focus back when it closes. */
  readonly opener: React.RefObject<HTMLElement | null>
  /**
   * Local change: this opening of the tour, a new token each time it opens. Focus work a close deferred belongs to the
   * opening that closed, and does nothing once a newer opening has started.
   */
  readonly opening: React.RefObject<object>
  /** Whether this open ended by the tour's own close (and its `onSkip` was already called). */
  readonly closedByTour: React.RefObject<boolean>
  readonly registration: (stepId: string) => Atom.Atom<StepInstance>
  readonly whileOpen: Atom.Atom<void>
  readonly scrollLock: Atom.Atom<void>
  readonly keep: {
    readonly openToken: Keep<object>
    readonly valueToken: Keep<object>
    readonly parts: Keep<PartsDraw>
  }
}

/** What a step's latest draw was given. */
interface StepDraw {
  readonly tour: TourInstance
  readonly options: StepData
}

/** One step on screen: its atoms, its refs (one object each, for the step's life), and what its listeners share. */
interface StepInstance {
  readonly arrow: Atom.Writable<HTMLSpanElement | null>
  readonly footer: Atom.Writable<HTMLElement | null>
  readonly drawn: React.RefObject<StepDraw | null>
  /** floating-ui's own setter for the floating element (one function for the step's life). */
  readonly setFloating: React.RefObject<((node: HTMLElement | null) => void) | null>
  readonly elementRef: React.RefObject<HTMLDivElement | null>
  readonly arrowRef: React.RefObject<HTMLSpanElement | null>
  /** floating-ui's `whileElementsMounted`, whose order floating-ui sets. */
  readonly whileOnScreen: NonNullable<UseFloatingOptions["whileElementsMounted"]>
  readonly pointerInside: React.RefObject<boolean>
  readonly focusInside: React.RefObject<boolean>
  readonly lastFocused: React.RefObject<FocusableElement | null>
  readonly keep: {
    readonly parts: Keep<PartsDraw>
    readonly defaultFooter: Keep<PartsDraw>
  }
}

/** What a footer's latest draw was given. */
interface FooterDraw {
  readonly userRef: React.Ref<HTMLDivElement> | undefined
  readonly step: StepInstance
  readonly isDefault: boolean
}

/** One footer on screen: what attaches its element, as the latest draw has it. */
interface FooterInstance {
  readonly attach: (draw: FooterDraw) => React.RefCallback<HTMLDivElement>
}

/** A token for a prop as it stands: `keepOne` makes a new one in the draw in which the prop changes. */
const newToken = (): object => ({})

/** The open or the step as it stands: the tour's own since the prop last changed, else the prop, else the start. */
const resolve: {
  <A>(token: object, prop: A | undefined, fallback: A): (stored: Stored<A> | null) => A
  <A>(stored: Stored<A> | null, token: object, prop: A | undefined, fallback: A): A
} = dual(4, <A,>(stored: Stored<A> | null, token: object, prop: A | undefined, fallback: A): A => {
  if (stored !== null && stored.token === token) return stored.value
  if (prop !== undefined) return prop
  return stored === null ? fallback : stored.value
})

function openNow(tour: TourInstance): boolean {
  const draw = tour.drawn.current
  if (draw === null) return false
  return resolve(tour.registry.get(tour.storedOpen), draw.openToken, draw.openProp, draw.defaultOpen)
}

function valueNow(tour: TourInstance): number {
  const draw = tour.drawn.current
  if (draw === null) return 0
  return resolve(tour.registry.get(tour.storedValue), draw.valueToken, draw.valueProp, draw.defaultValue)
}

/** Upstream's `store.setState("open", false)`. */
function closeTour(tour: TourInstance): void {
  const draw = tour.drawn.current
  if (draw === null || !openNow(tour)) return
  tour.registry.set(tour.storedOpen, { value: false, token: draw.openToken })
  tour.closedByTour.current = true
  draw.onOpenChange?.(false)
  if (valueNow(tour) < tour.registry.get(tour.steps).length - 1) {
    draw.onSkip?.()
  }
}

/** Upstream's `store.setState("value", next)`. */
const setValue: {
  (next: number): (tour: TourInstance) => void
  (tour: TourInstance, next: number): void
} = dual(2, (tour: TourInstance, next: number): void => {
  const draw = tour.drawn.current
  if (draw === null || Object.is(valueNow(tour), next)) return
  const { registry } = tour
  registry.set(tour.storedValue, { value: next, token: draw.valueToken })

  const steps = registry.get(tour.steps)
  // As upstream: it read the steps after the value was set, so both calls go to the step being entered.
  const prevStep = steps[next]?.drawn.current?.options
  const nextStep = steps[next]?.drawn.current?.options

  prevStep?.onStepLeave?.()
  nextStep?.onStepEnter?.()

  if (next >= steps.length) {
    draw.onComplete?.()

    if (draw.valueProp !== undefined) {
      draw.onValueChange?.(next)
    }

    closeTour(tour)
    return
  }

  if (draw.valueProp !== undefined) {
    draw.onValueChange?.(next)
    return
  }

  draw.onValueChange?.(next)

  if (nextStep !== undefined && draw.autoScroll) {
    const targetElement = getTargetElement(nextStep.target)
    if (targetElement !== null) {
      onScrollToElement(targetElement, { scrollBehavior: draw.scrollBehavior, scrollOffset: draw.scrollOffset })
    }
  }
})

/** Runs `run` once the current task is done, as upstream's `setTimeout(run, 0)`. */
function afterThisTask(run: () => void): void {
  pageRuntime().runFork(Duration.zero.pipe(Effect.sleep, Effect.andThen(Effect.sync(run))))
}

/** A handler of a tour event as a listener for it. */
function asListener(handler: ((event: CustomEvent<Record<string, never>>) => void) | undefined) {
  if (handler === undefined) return undefined
  const listener: EventListener = (event) => {
    if (event instanceof CustomEvent) handler(event)
  }
  return listener
}

function activeElementOf(document: Document): HTMLElement | null {
  const element = document.activeElement
  return element instanceof HTMLElement ? element : null
}

/**
 * While the tour is open (upstream's Escape listener and its layout effect on `open`): the element focused before it
 * opened is kept, a tour finished before starts again at its first step, Escape closes it, and when it closes the
 * focus goes back.
 */
const whileOpen: {
  (get: Atom.AtomContext): (tour: TourInstance) => void
  (tour: TourInstance, get: Atom.AtomContext): void
} = dual(2, (tour: TourInstance, get: Atom.AtomContext): void => {
  if (typeof document === "undefined") return
  const { registry } = tour
  tour.opener.current = activeElementOf(document)
  tour.opening.current = {}
  tour.closedByTour.current = false

  // A microtask after the draw that opened it, before the browser paints.
  queueMicrotask(() => {
    if (!openNow(tour)) return
    const count = registry.get(tour.steps).length
    if (count > 0 && valueNow(tour) >= count) {
      setValue(tour, 0)
    }
  })

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !openNow(tour)) return
    const onEscapeKeyDown = tour.drawn.current?.onEscapeKeyDown
    if (onEscapeKeyDown !== undefined) {
      onEscapeKeyDown(event)
      if (event.defaultPrevented) return
    }
    closeTour(tour)
  }

  document.addEventListener("keydown", onKeyDown)
  get.addFinalizer(() => {
    document.removeEventListener("keydown", onKeyDown)
    afterClose(tour)
  })
})

/** When the tour has closed: what upstream did when `open` went false. Nothing when it left the screen while open. */
function afterClose(tour: TourInstance): void {
  const draw = tour.drawn.current
  if (draw === null || openNow(tour)) return

  // Closed by the caller's prop rather than by the tour: upstream's push of the prop called `onSkip` then.
  if (!tour.closedByTour.current && valueNow(tour) < tour.registry.get(tour.steps).length - 1) {
    draw.onSkip?.()
  }

  const closing = tour.opening.current
  const opener = tour.opener.current
  afterThisTask(() => {
    // Reopened meanwhile: the focus and the opener are the newer opening's.
    if (tour.opening.current !== closing || openNow(tour)) return
    const container = tour.portal.current ?? document.body
    const closeAutoFocusEvent = new CustomEvent(CLOSE_AUTO_FOCUS, EVENT_OPTIONS)
    const onCloseAutoFocus = asListener(tour.drawn.current?.onCloseAutoFocus)

    if (onCloseAutoFocus !== undefined) {
      container.addEventListener(CLOSE_AUTO_FOCUS, onCloseAutoFocus, { once: true })
    }
    container.dispatchEvent(closeAutoFocusEvent)

    if (!closeAutoFocusEvent.defaultPrevented && opener !== null && document.body.contains(opener)) {
      opener.focus({ preventScroll: true })
    }

    tour.opener.current = null
  })
}

/**
 * Upstream's `useScrollLock`, while a modal tour is open. Local change: the body's own inline declarations (value and
 * priority) are kept before the lock and put back exactly after it; a property the body did not have is removed, so
 * neither its stylesheet nor its own padding is overridden once the tour closes.
 */
function lockScroll(get: Atom.AtomContext): void {
  if (typeof document === "undefined") return
  const { style } = document.body
  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
  const kept = A.map(
    ["overflow", "padding-right"],
    (name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const
  )

  style.setProperty("overflow", "hidden")
  if (scrollbarWidth > 0) {
    style.setProperty("padding-right", `${scrollbarWidth}px`)
  }

  get.addFinalizer(() => {
    for (const [name, value, priority] of kept) {
      if (Str.isEmpty(value)) style.removeProperty(name)
      else style.setProperty(name, value, priority)
    }
  })
}

function makeTour(registry: AtomRegistry.AtomRegistry): TourInstance {
  const tour: TourInstance = {
    registry,
    storedOpen: Atom.make<Stored<boolean> | null>(null),
    storedValue: Atom.make<Stored<number> | null>(null),
    steps: Atom.make<ReadonlyArray<StepInstance>>([]),
    mask: Atom.make<Mask>(noMask),
    drawn: { current: null },
    portal: { current: null },
    opener: { current: null },
    opening: { current: {} },
    closedByTour: { current: false },
    // A step is listed while it is mounted, in the order the steps mounted, as upstream's `addStep` and `removeStep`.
    registration: Atom.family((stepId: string) =>
      Atom.readable((get): StepInstance => {
        const step = get(stepInstance(stepId))
        get.set(tour.steps, [...get.once(tour.steps), step])
        addFocusGuards()
        get.addFinalizer(() => {
          removeFocusGuards()
          registry.update(
            tour.steps,
            A.filter((each) => each !== step)
          )
        })
        return step
      }).pipe(Atom.setIdleTTL(0))
    ),
    whileOpen: Atom.readable((get) => whileOpen(tour, get)).pipe(Atom.setIdleTTL(0)),
    scrollLock: Atom.readable((get) => lockScroll(get)).pipe(Atom.setIdleTTL(0)),
    keep: { openToken: keepOne(), valueToken: keepOne(), parts: keepOne() }
  }
  return tour
}

/**
 * One tour on screen, made for its `useId`, and let go a second after nothing reads it: long enough that the time
 * between a draw and its commit never makes it anew.
 */
const tourInstance = Atom.family((_instance: string) =>
  Atom.readable((get): TourInstance => makeTour(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

/** Read where the tour is closed, in place of what only runs while it is open. */
const whileClosed: Atom.Atom<void> = Atom.readable(() => undefined)

function getTargetElement(target: string | React.RefObject<HTMLElement> | HTMLElement): HTMLElement | null {
  if (typeof target === "string") {
    return document.querySelector<HTMLElement>(target)
  }
  if (target instanceof HTMLElement) {
    return target
  }
  return target.current
}

function getDefaultScrollBehavior(): ScrollBehavior {
  if (typeof window === "undefined") return "smooth"
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
}

type ScrollOptions = {
  readonly scrollBehavior?: ScrollBehavior | undefined
  readonly scrollOffset?: ScrollOffset | undefined
}

const onScrollToElement: {
  (options: ScrollOptions): (element: HTMLElement) => void
  (element: HTMLElement, options: ScrollOptions): void
} = dual(
  2,
  (element: HTMLElement, { scrollBehavior = getDefaultScrollBehavior(), scrollOffset }: ScrollOptions): void => {
    const offset: Required<ScrollOffset> = {
      top: 100,
      bottom: 100,
      left: 0,
      right: 0,
      ...scrollOffset
    }
    const rect = element.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const viewportWidth = window.innerWidth

    const isInViewport =
      rect.top >= offset.top &&
      rect.bottom <= viewportHeight - offset.bottom &&
      rect.left >= offset.left &&
      rect.right <= viewportWidth - offset.right

    if (!isInViewport) {
      const elementTop = rect.top + window.scrollY
      const scrollTop = elementTop - offset.top

      window.scrollTo({
        top: Math.max(0, scrollTop),
        behavior: scrollBehavior
      })
    }
  }
)

function getSideAndAlignFromPlacement(placement: Placement): readonly [Side, Align] {
  const [side, align = "center"] = Str.split(placement, "-")
  return [
    O.getOrElse(
      A.findFirst(SIDE_OPTIONS, (option) => option === side),
      (): Side => "bottom"
    ),
    O.getOrElse(
      A.findFirst(ALIGN_OPTIONS, (option) => option === align),
      (): Align => "center"
    )
  ]
}

const getPlacement: {
  (align: Align): (side: Side) => Placement
  (side: Side, align: Align): Placement
} = dual(2, (side: Side, align: Align): Placement => {
  if (align === "center") {
    return side
  }
  return `${side}-${align}`
})

type MaskOptions = { readonly padding?: number | undefined }

const updateMask: {
  (targetElement: HTMLElement, options: MaskOptions): (tour: TourInstance) => void
  (tour: TourInstance, targetElement: HTMLElement, options: MaskOptions): void
} = dual(
  3,
  (tour: TourInstance, targetElement: HTMLElement, { padding = DEFAULT_SPOTLIGHT_PADDING }: MaskOptions): void => {
    const clientRect = targetElement.getBoundingClientRect()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight

    const x = Math.max(0, clientRect.left - padding)
    const y = Math.max(0, clientRect.top - padding)
    const width = Math.min(viewportWidth - x, clientRect.width + padding * 2)
    const height = Math.min(viewportHeight - y, clientRect.height + padding * 2)

    const path = `polygon(0% 0%, 0% 100%, ${x}px 100%, ${x}px ${y}px, ${x + width}px ${y}px, ${x + width}px ${y + height}px, ${x}px ${y + height}px, ${x}px 100%, 100% 100%, 100% 0%)`
    if (tour.registry.get(tour.mask).path === path) return
    tour.registry.set(tour.mask, { path, rect: { x, y, width, height } })
  }
)

function maskPathOf(mask: Mask) {
  return mask.path
}

function maskRectOf(mask: Mask) {
  return mask.rect
}

/**
 * While a step's target and element are both on screen (upstream's effects on the target): the spotlight follows the
 * target as the page scrolls or resizes, and a press or focus on the target counts as inside the step.
 */
const followTarget: {
  (step: StepInstance, targetElement: HTMLElement): (tour: TourInstance) => () => void
  (tour: TourInstance, step: StepInstance, targetElement: HTMLElement): () => void
} = dual(3, (tour: TourInstance, step: StepInstance, targetElement: HTMLElement): (() => void) => {
  const padding = () => tour.drawn.current?.spotlightPadding ?? DEFAULT_SPOTLIGHT_PADDING

  updateMask(tour, targetElement, { padding: padding() })

  let rafId: number | null = null

  function onResize() {
    updateMask(tour, targetElement, { padding: padding() })
  }

  function onScroll() {
    if (rafId !== null) return
    rafId = requestAnimationFrame(() => {
      updateMask(tour, targetElement, { padding: padding() })
      rafId = null
    })
  }

  function onTargetPointerDownCapture() {
    step.pointerInside.current = true
  }

  function onTargetFocusCapture() {
    step.focusInside.current = true
  }

  function onTargetBlurCapture() {
    step.focusInside.current = false
  }

  window.addEventListener("resize", onResize)
  window.addEventListener("scroll", onScroll, { passive: true })
  targetElement.addEventListener("pointerdown", onTargetPointerDownCapture, true)
  targetElement.addEventListener("focus", onTargetFocusCapture, true)
  targetElement.addEventListener("blur", onTargetBlurCapture, true)

  return () => {
    window.removeEventListener("resize", onResize)
    window.removeEventListener("scroll", onScroll)
    targetElement.removeEventListener("pointerdown", onTargetPointerDownCapture, true)
    targetElement.removeEventListener("focus", onTargetFocusCapture, true)
    targetElement.removeEventListener("blur", onTargetBlurCapture, true)
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
    }
  }
})

/** Upstream's `useFocusTrap`, from when the step's element is attached until it is taken back. */
const startFocusTrap: {
  (step: StepInstance, container: HTMLElement): (tour: TourInstance) => () => void
  (tour: TourInstance, step: StepInstance, container: HTMLElement): () => void
} = dual(3, (tour: TourInstance, step: StepInstance, container: HTMLElement): (() => void) => {
  const previouslyFocusedElement = activeElementOf(document)

  function getTabbableCandidates() {
    const nodes: FocusableElement[] = []
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node: Node) => {
        if (!(node instanceof HTMLElement || node instanceof SVGElement)) return NodeFilter.FILTER_SKIP
        const isHidden = node instanceof HTMLElement && node.hidden !== false
        const isHiddenInput = node instanceof HTMLInputElement && node.type === "hidden"
        if (isHidden || isHiddenInput) return NodeFilter.FILTER_SKIP
        return node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      }
    })
    while (walker.nextNode() !== null) {
      const node = walker.currentNode
      if (node instanceof HTMLElement || node instanceof SVGElement) nodes.push(node)
    }
    return nodes
  }

  function getTabbableEdges() {
    const candidates = getTabbableCandidates()
    const first = candidates[0]
    const last = candidates[candidates.length - 1]
    return [first, last] as const
  }

  function onFocusIn(event: FocusEvent) {
    const target = event.target instanceof Node ? event.target : null
    if (container.contains(target)) {
      if (target instanceof HTMLElement || target instanceof SVGElement) step.lastFocused.current = target
    } else {
      const elementToFocus = step.lastFocused.current ?? getTabbableCandidates()[0]
      elementToFocus?.focus({ preventScroll: true })
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return

    const [first, last] = getTabbableEdges()
    if (first === undefined || last === undefined) {
      if (document.activeElement === container) event.preventDefault()
      return
    }

    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus({ preventScroll: true })
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus({ preventScroll: true })
    }
  }

  const openAutoFocusEvent = new CustomEvent(OPEN_AUTO_FOCUS, EVENT_OPTIONS)
  const onOpenAutoFocus = asListener(tour.drawn.current?.onOpenAutoFocus)
  if (onOpenAutoFocus !== undefined) {
    container.addEventListener(OPEN_AUTO_FOCUS, onOpenAutoFocus, { once: true })
  }
  container.dispatchEvent(openAutoFocusEvent)

  if (!openAutoFocusEvent.defaultPrevented) {
    const tabbableCandidates = getTabbableCandidates()
    if (A.isReadonlyArrayNonEmpty(tabbableCandidates)) {
      tabbableCandidates[0]?.focus({ preventScroll: true })
    } else {
      container.focus({ preventScroll: true })
    }
  }

  document.addEventListener("focusin", onFocusIn)
  container.addEventListener("keydown", onKeyDown)

  return () => {
    document.removeEventListener("focusin", onFocusIn)
    container.removeEventListener("keydown", onKeyDown)

    if (openNow(tour)) return

    const closing = tour.opening.current
    afterThisTask(() => {
      // Local change: a tour reopened meanwhile keeps its focus; this close's work belongs to the opening that closed.
      if (tour.opening.current !== closing || openNow(tour)) return
      const onCloseAutoFocus = asListener(tour.drawn.current?.onCloseAutoFocus)
      const closeAutoFocusEvent = new CustomEvent(CLOSE_AUTO_FOCUS, EVENT_OPTIONS)
      if (onCloseAutoFocus !== undefined) {
        container.addEventListener(CLOSE_AUTO_FOCUS, onCloseAutoFocus, { once: true })
      }
      container.dispatchEvent(closeAutoFocusEvent)

      if (
        !closeAutoFocusEvent.defaultPrevented &&
        previouslyFocusedElement !== null &&
        document.body.contains(previouslyFocusedElement)
      ) {
        previouslyFocusedElement.focus({ preventScroll: true })
      }

      if (onCloseAutoFocus !== undefined) {
        container.removeEventListener(CLOSE_AUTO_FOCUS, onCloseAutoFocus)
      }
    })
  }
})

/**
 * While a step's element is on screen (upstream's effects on `open` and the current step): a press or a focus outside
 * the step and its target closes the tour when it is dismissible, and the focus is trapped in the step.
 */
const startStep: {
  (step: StepInstance, stepElement: HTMLElement): (tour: TourInstance) => () => void
  (tour: TourInstance, step: StepInstance, stepElement: HTMLElement): () => void
} = dual(3, (tour: TourInstance, step: StepInstance, stepElement: HTMLElement): (() => void) => {
  const ownerDocument = stepElement.ownerDocument

  function onPointerDown(event: PointerEvent) {
    const draw = tour.drawn.current
    if (draw !== null && event.target !== null && !step.pointerInside.current) {
      const pointerDownOutsideEvent = new CustomEvent(POINTER_DOWN_OUTSIDE, {
        ...EVENT_OPTIONS,
        detail: { originalEvent: event }
      })

      draw.onPointerDownOutside?.(pointerDownOutsideEvent)

      const interactOutsideEvent = new CustomEvent(INTERACT_OUTSIDE, {
        ...EVENT_OPTIONS,
        detail: { originalEvent: event }
      })
      draw.onInteractOutside?.(interactOutsideEvent)

      if (!pointerDownOutsideEvent.defaultPrevented && !interactOutsideEvent.defaultPrevented && draw.dismissible) {
        closeTour(tour)
      }
    }

    step.pointerInside.current = false
  }

  // Cross a browser task before listening so the event opening the step stays outside this listener.
  const timerId = window.setTimeout(() => {
    ownerDocument.addEventListener("pointerdown", onPointerDown)
  }, Duration.toMillis(Duration.zero))

  function onFocusIn(event: FocusEvent) {
    const target = event.target instanceof Node ? event.target : null
    const options = step.drawn.current?.options
    const targetElement = options !== undefined ? getTargetElement(options.target) : null

    const isFocusInStep = stepElement.contains(target)
    const isFocusInTarget = targetElement?.contains(target) === true

    const draw = tour.drawn.current
    if (draw !== null && event.target !== null && !step.focusInside.current && !isFocusInStep && !isFocusInTarget) {
      const interactOutsideEvent = new CustomEvent(INTERACT_OUTSIDE, {
        ...EVENT_OPTIONS,
        detail: { originalEvent: event }
      })

      draw.onInteractOutside?.(interactOutsideEvent)

      if (!interactOutsideEvent.defaultPrevented && draw.dismissible) {
        closeTour(tour)
      }
    }
  }

  ownerDocument.addEventListener("focusin", onFocusIn)
  const stopFocusTrap = startFocusTrap(tour, step, stepElement)

  return () => {
    window.clearTimeout(timerId)
    ownerDocument.removeEventListener("pointerdown", onPointerDown)
    ownerDocument.removeEventListener("focusin", onFocusIn)
    stopFocusTrap()
  }
})

function makeStep(registry: AtomRegistry.AtomRegistry): StepInstance {
  const arrow = Atom.make<HTMLSpanElement | null>(null)
  const footer = Atom.make<HTMLElement | null>(null)
  const step: StepInstance = {
    arrow,
    footer,
    drawn: { current: null },
    setFloating: { current: null },
    // As upstream's composed ref: floating-ui's setter, then what runs while the element is on screen.
    elementRef: onScreenRef((node: HTMLDivElement) => {
      step.setFloating.current?.(node)
      const tour = step.drawn.current?.tour
      const stop = tour === undefined ? () => undefined : startStep(tour, step, node)
      return () => {
        step.setFloating.current?.(null)
        stop()
      }
    }),
    arrowRef: onScreenRef((node: HTMLSpanElement) => {
      registry.set(arrow, node)
      return () => registry.set(arrow, null)
    }),
    whileOnScreen: (reference, floating, update) => {
      const stopAutoUpdate = autoUpdate(reference, floating, update)
      const tour = step.drawn.current?.tour
      if (!(reference instanceof HTMLElement) || tour === undefined) return stopAutoUpdate
      const stopFollowing = followTarget(tour, step, reference)
      return () => {
        stopAutoUpdate()
        stopFollowing()
      }
    },
    pointerInside: { current: false },
    focusInside: { current: false },
    lastFocused: { current: null },
    keep: { parts: keepOne(), defaultFooter: keepOne() }
  }
  return step
}

/** One step on screen, made for its `useId`, and let go a second after nothing reads it. */
const stepInstance = Atom.family((_instance: string) =>
  Atom.readable((get): StepInstance => makeStep(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

/** Hands `node` to a ref the caller gave, and returns what lets it go (the ref's own cleanup when it returned one). */
const attachRef: {
  <T>(node: T): (ref: React.Ref<T> | undefined) => () => void
  <T>(ref: React.Ref<T> | undefined, node: T): () => void
} = dual(2, <T,>(ref: React.Ref<T> | undefined, node: T): (() => void) => {
  if (typeof ref === "function") {
    const cleanup = ref(node)
    if (typeof cleanup === "function") return cleanup
    return () => {
      ref(null)
    }
  }
  if (ref !== null && ref !== undefined) {
    ref.current = node
    return () => {
      ref.current = null
    }
  }
  return () => undefined
})

function makeFooter(registry: AtomRegistry.AtomRegistry): FooterInstance {
  return {
    // As upstream's composed ref: the caller's ref, then the step's footer unless this is the tour's default footer.
    attach: (draw) => (node) => {
      if (node === null) return undefined
      const release = attachRef(draw.userRef, node)
      if (!draw.isDefault) registry.set(draw.step.footer, node)
      return () => {
        release()
        if (!draw.isDefault && registry.get(draw.step.footer) === node) registry.set(draw.step.footer, null)
      }
    }
  }
}

/**
 * A footer's ref callback, held by an atom for the footer (its `useId`) and what it closes over (`refKey`: the caller's
 * ref, the step, whether this is the default footer), as upstream's `useComposedRefs`: a new ref gets the node.
 */
const footerRefs = drawnRefs<HTMLDivElement>("1 second")

/** One footer on screen, made for its `useId`. */
const footerInstance = Atom.family((_instance: string) =>
  Atom.readable((get): FooterInstance => makeFooter(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

const TourPartsContext = React.createContext<PartsDraw | null>(null)

function useTourParts(consumerName: string) {
  // oxlint-disable-next-line no-restricted-properties -- the parts read what the tour and their step were drawn with (file header)
  const parts = React.useContext(TourPartsContext)
  if (parts === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  }
  return parts
}

const stepPartsOf: {
  (consumerName: string): (parts: PartsDraw) => StepParts
  (parts: PartsDraw, consumerName: string): StepParts
} = dual(2, (parts: PartsDraw, consumerName: string): StepParts => {
  if (parts.step === null) {
    throw new Error(`\`${consumerName}\` must be used within \`${STEP_NAME}\``)
  }
  return parts.step
})

interface TourProps extends DivProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  value?: number
  defaultValue?: number
  onValueChange?: (step: number) => void
  onComplete?: () => void
  onSkip?: () => void
  onEscapeKeyDown?: (event: KeyboardEvent) => void
  onPointerDownOutside?: (event: PointerDownOutsideEvent) => void
  onInteractOutside?: (event: InteractOutsideEvent) => void
  onOpenAutoFocus?: (event: OpenAutoFocusEvent) => void
  onCloseAutoFocus?: (event: CloseAutoFocusEvent) => void
  dir?: Direction
  alignOffset?: number
  sideOffset?: number
  spotlightPadding?: number
  autoScroll?: boolean
  scrollBehavior?: ScrollBehavior
  scrollOffset?: ScrollOffset
  dismissible?: boolean
  modal?: boolean
  stepFooter?: React.ReactElement
}

function Tour(props: TourProps) {
  const {
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    value: valueProp,
    defaultValue = 0,
    onValueChange,
    onComplete,
    onSkip,
    autoScroll = true,
    scrollBehavior = getDefaultScrollBehavior(),
    scrollOffset,
    onEscapeKeyDown,
    onPointerDownOutside,
    onInteractOutside,
    onOpenAutoFocus,
    onCloseAutoFocus,
    dir: dirProp,
    alignOffset = DEFAULT_ALIGN_OFFSET,
    sideOffset = DEFAULT_SIDE_OFFSET,
    spotlightPadding = DEFAULT_SPOTLIGHT_PADDING,
    dismissible = true,
    modal = true,
    stepFooter,
    asChild,
    ...rootProps
  } = props

  const dir = DirectionPrimitive.useDirection(dirProp)

  const tour = useAtomValue(tourInstance(React.useId()))
  const storedOpen = useAtomValue(tour.storedOpen)
  const storedValue = useAtomValue(tour.storedValue)

  const openToken = tour.keep.openToken([openProp], newToken)
  const valueToken = tour.keep.valueToken([valueProp], newToken)
  const open = resolve(storedOpen, openToken, openProp, defaultOpen)
  const value = resolve(storedValue, valueToken, valueProp, defaultValue)

  tour.drawn.current = {
    openProp,
    defaultOpen,
    openToken,
    valueProp,
    defaultValue,
    valueToken,
    onOpenChange,
    onValueChange,
    onComplete,
    onSkip,
    onEscapeKeyDown,
    onPointerDownOutside,
    onInteractOutside,
    onOpenAutoFocus,
    onCloseAutoFocus,
    autoScroll,
    scrollBehavior,
    scrollOffset,
    spotlightPadding,
    dismissible
  }

  useAtomValue(open ? tour.whileOpen : whileClosed)
  useAtomValue(open && modal ? tour.scrollLock : whileClosed)

  const parts = tour.keep.parts([tour, open, value, dir, alignOffset, sideOffset, modal, stepFooter], () => ({
    tour,
    open,
    value,
    dir,
    alignOffset,
    sideOffset,
    modal,
    stepFooter,
    step: null,
    defaultFooter: false
  }))

  const RootPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <TourPartsContext.Provider value={parts}>
      <RootPrimitive data-slot="tour" dir={dir} {...rootProps} />
    </TourPartsContext.Provider>
  )
}

interface TourStepProps extends DivProps {
  target: string | React.RefObject<HTMLElement> | HTMLElement
  side?: Side
  sideOffset?: number
  align?: Align
  alignOffset?: number
  collisionBoundary?: Boundary | Boundary[]
  collisionPadding?: number | Partial<Record<Side, number>>
  arrowPadding?: number
  sticky?: "partial" | "always"
  hideWhenDetached?: boolean
  avoidCollisions?: boolean
  required?: boolean
  forceMount?: boolean
  onStepEnter?: () => void
  onStepLeave?: () => void
}

const NO_MIDDLEWARE: Middleware[] = []

const getMiddleware: {
  (
    resolvedSideOffset: number,
    resolvedAlignOffset: number,
    arrow: HTMLSpanElement | null
  ): (stepData: StepData) => Middleware[]
  (
    stepData: StepData,
    resolvedSideOffset: number,
    resolvedAlignOffset: number,
    arrow: HTMLSpanElement | null
  ): Middleware[]
} = dual(
  4,
  (
    stepData: StepData,
    resolvedSideOffset: number,
    resolvedAlignOffset: number,
    arrow: HTMLSpanElement | null
  ): Middleware[] => {
    const mainAxisOffset = stepData.sideOffset ?? resolvedSideOffset
    const crossAxisOffset = stepData.alignOffset ?? resolvedAlignOffset

    const padding =
      typeof stepData.collisionPadding === "number"
        ? stepData.collisionPadding
        : {
            top: stepData.collisionPadding?.top ?? 0,
            right: stepData.collisionPadding?.right ?? 0,
            bottom: stepData.collisionPadding?.bottom ?? 0,
            left: stepData.collisionPadding?.left ?? 0
          }

    const boundary = A.isArray(stepData.collisionBoundary)
      ? stepData.collisionBoundary
      : P.isNotNullish(stepData.collisionBoundary)
        ? [stepData.collisionBoundary]
        : []
    const hasExplicitBoundaries = A.isReadonlyArrayNonEmpty(boundary)

    const detectOverflowOptions = {
      padding,
      boundary: A.filter(boundary, (b): b is Element => b !== null),
      altBoundary: hasExplicitBoundaries
    }

    const middleware: Middleware[] = [
      offset({
        mainAxis: mainAxisOffset,
        alignmentAxis: crossAxisOffset
      })
    ]
    if (stepData.avoidCollisions === true) {
      middleware.push(
        shift({
          mainAxis: true,
          crossAxis: false,
          limiter: stepData.sticky === "partial" ? limitShift() : undefined,
          ...detectOverflowOptions
        }),
        flip({ ...detectOverflowOptions })
      )
    }
    if (arrow !== null) {
      middleware.push(onArrow({ element: arrow, padding: stepData.arrowPadding }))
    }
    if (stepData.hideWhenDetached === true) {
      middleware.push(
        hide({
          strategy: "referenceHidden",
          ...detectOverflowOptions
        })
      )
    }
    return middleware
  }
)

function TourStep(props: TourStepProps) {
  const {
    target,
    side = "bottom",
    sideOffset,
    align = "center",
    alignOffset,
    collisionBoundary = [],
    collisionPadding = 0,
    arrowPadding = 0,
    sticky = "partial",
    hideWhenDetached = false,
    avoidCollisions = true,
    required = false,
    forceMount = false,
    onStepEnter,
    onStepLeave,
    onPointerDownCapture: onPointerDownCaptureProp,
    onFocusCapture: onFocusCaptureProp,
    onBlurCapture: onBlurCaptureProp,
    children,
    className,
    style,
    asChild,
    ...stepProps
  } = props

  const parts = useTourParts(STEP_NAME)
  const { tour, open, value } = parts

  const stepId = React.useId()
  const step = useAtomValue(tour.registration(stepId))
  const steps = useAtomValue(tour.steps)
  const arrow = useAtomValue(step.arrow)
  const footer = useAtomValue(step.footer)

  const resolvedSideOffset = sideOffset ?? parts.sideOffset
  const resolvedAlignOffset = alignOffset ?? parts.alignOffset

  const stepOptions: StepData = {
    target,
    align,
    alignOffset: resolvedAlignOffset,
    side,
    sideOffset: resolvedSideOffset,
    collisionBoundary,
    collisionPadding,
    arrowPadding,
    sticky,
    hideWhenDetached,
    avoidCollisions,
    onStepEnter,
    onStepLeave,
    required
  }
  step.drawn.current = { tour, options: stepOptions }

  const isCurrentStep =
    O.getOrElse(
      A.findFirstIndex(steps, (entry) => entry === step),
      () => -1
    ) === value
  // The current step's options: what upstream read as the steps' entry at the current value.
  const stepData = isCurrentStep ? stepOptions : undefined
  const targetElement = stepData !== undefined ? getTargetElement(stepData.target) : null

  const middleware =
    stepData !== undefined ? getMiddleware(stepData, resolvedSideOffset, resolvedAlignOffset, arrow) : NO_MIDDLEWARE

  const placement = getPlacement(stepData?.side ?? side, stepData?.align ?? align)

  const {
    refs,
    floatingStyles,
    placement: finalPlacement,
    middlewareData
  } = useFloating({
    placement,
    middleware,
    strategy: "fixed",
    whileElementsMounted: step.whileOnScreen,
    elements: {
      reference: targetElement
    }
  })
  step.setFloating.current = refs.setFloating

  const [placedSide, placedAlign] = getSideAndAlignFromPlacement(finalPlacement)

  const arrowX = middlewareData.arrow?.x
  const arrowY = middlewareData.arrow?.y
  const cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0
  const isHidden = hideWhenDetached && middlewareData.hide?.referenceHidden === true

  const stepParts = step.keep.parts(
    [parts, stepId, arrowX, arrowY, placedSide, placedAlign, cannotCenterArrow],
    () => ({
      ...parts,
      step: {
        stepId,
        titleId: `${stepId}-title`,
        descriptionId: `${stepId}-description`,
        arrowX,
        arrowY,
        placedAlign,
        placedSide,
        shouldHideArrow: cannotCenterArrow
      },
      defaultFooter: false
    })
  )
  const defaultFooterParts = step.keep.defaultFooter([stepParts], () => ({ ...stepParts, defaultFooter: true }))

  if (!open || stepData === undefined || (targetElement === null && !forceMount) || !isCurrentStep) {
    return null
  }

  const StepPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <TourPartsContext.Provider value={stepParts}>
      <StepPrimitive
        ref={step.elementRef}
        data-slot="tour-step"
        role="dialog"
        aria-modal={parts.modal || undefined}
        aria-labelledby={`${stepId}-title`}
        aria-describedby={`${stepId}-description`}
        data-side={placedSide}
        data-align={placedAlign}
        dir={parts.dir}
        tabIndex={-1}
        {...stepProps}
        onPointerDownCapture={(event: React.PointerEvent<StepElement>) => {
          onPointerDownCaptureProp?.(event)
          step.pointerInside.current = true
        }}
        onFocusCapture={(event: React.FocusEvent<StepElement>) => {
          onFocusCaptureProp?.(event)
          step.focusInside.current = true
        }}
        onBlurCapture={(event: React.FocusEvent<StepElement>) => {
          onBlurCaptureProp?.(event)
          step.focusInside.current = false
        }}
        className={cn(
          "fixed z-50 flex w-80 flex-col gap-4 rounded-lg border bg-popover p-4 text-popover-foreground shadow-md outline-none",
          className
        )}
        style={{
          ...style,
          ...floatingStyles,
          visibility: isHidden ? "hidden" : undefined,
          pointerEvents: isHidden ? "none" : undefined
        }}
      >
        {children}
        {footer === null && (
          <TourPartsContext.Provider value={defaultFooterParts}>{parts.stepFooter}</TourPartsContext.Provider>
        )}
      </StepPrimitive>
    </TourPartsContext.Provider>
  )
}

interface TourSpotlightProps extends DivProps {
  forceMount?: boolean
}

function TourSpotlight(props: TourSpotlightProps) {
  const { asChild, className, style, forceMount = false, ...backdropProps } = props

  const { tour, open } = useTourParts(SPOTLIGHT_NAME)
  const maskPath = useAtomValue(tour.mask, maskPathOf)

  if (!open && !forceMount) return null

  const SpotlightPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <SpotlightPrimitive
      data-slot="tour-spotlight"
      data-state={getDataState(open)}
      {...backdropProps}
      className={cn(
        "fixed inset-0 z-50 bg-black/80 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        className
      )}
      style={{
        clipPath: maskPath,
        ...style
      }}
    />
  )
}

interface TourSpotlightRingProps extends DivProps {
  forceMount?: boolean
}

function TourSpotlightRing(props: TourSpotlightRingProps) {
  const { asChild, className, style, forceMount = false, ...ringProps } = props

  const { tour, open } = useTourParts(SPOTLIGHT_RING_NAME)
  const spotlightRect = useAtomValue(tour.mask, maskRectOf)

  if (!open && !forceMount) return null
  if (spotlightRect === null) return null

  const RingPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <RingPrimitive
      data-slot="tour-spotlight-ring"
      data-state={getDataState(open)}
      {...ringProps}
      className={cn("pointer-events-none fixed z-50 border-ring ring-[3px] ring-ring/50", className)}
      style={{
        left: spotlightRect.x,
        top: spotlightRect.y,
        width: spotlightRect.width,
        height: spotlightRect.height,
        ...style
      }}
    />
  )
}

interface TourPortalProps {
  children?: React.ReactNode
  container?: HTMLElement | null
}

function TourPortal(props: TourPortalProps) {
  const { children, container } = props

  const { tour } = useTourParts(PORTAL_NAME)

  if (typeof document === "undefined") return null

  const portalContainer = container ?? document.body
  // Where the tour says its focus goes back on close, as upstream's portal state.
  tour.portal.current = portalContainer

  return ReactDOM.createPortal(children, portalContainer)
}

interface TourArrowProps extends React.ComponentProps<"svg"> {
  width?: number
  height?: number
  asChild?: boolean
}

function TourArrow(props: TourArrowProps) {
  const { width = 10, height = 5, className, children, asChild, ...arrowProps } = props

  const { placedSide, arrowX, arrowY, shouldHideArrow, stepId } = stepPartsOf(useTourParts(ARROW_NAME), ARROW_NAME)
  const step = useAtomValue(stepInstance(stepId))
  const baseSide = OPPOSITE_SIDE[placedSide]

  return (
    <span
      ref={step.arrowRef}
      data-slot="tour-arrow"
      style={{
        position: "absolute",
        left: arrowX != null ? `${arrowX}px` : undefined,
        top: arrowY != null ? `${arrowY}px` : undefined,
        [baseSide]: 0,
        transformOrigin: {
          top: "",
          right: "0 0",
          bottom: "center 0",
          left: "100% 0"
        }[placedSide],
        transform: {
          top: "translateY(100%)",
          right: "translateY(50%) rotate(90deg) translateX(-50%)",
          bottom: "rotate(180deg)",
          left: "translateY(50%) rotate(-90deg) translateX(50%)"
        }[placedSide],
        visibility: shouldHideArrow ? "hidden" : undefined
      }}
    >
      <svg
        viewBox="0 0 30 10"
        preserveAspectRatio="none"
        width={width}
        height={height}
        {...arrowProps}
        className={cn("block fill-popover stroke-border", className)}
      >
        {asChild === true ? children : <polygon points="0,0 30,0 15,10" />}
      </svg>
    </span>
  )
}

function TourHeader(props: DivProps) {
  const { asChild, className, ...headerProps } = props

  const { dir } = useTourParts(HEADER_NAME)

  const HeaderPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <HeaderPrimitive
      data-slot="tour-header"
      dir={dir}
      {...headerProps}
      className={cn("flex flex-col gap-1.5 pe-6 text-left", className)}
    />
  )
}

function TourTitle(props: DivProps) {
  const { asChild, className, ...titleProps } = props

  const { dir, step } = useTourParts(TITLE_NAME)

  const TitlePrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <TitlePrimitive
      data-slot="tour-title"
      id={step?.titleId}
      dir={dir}
      {...titleProps}
      className={cn("text-base leading-snug font-semibold tracking-tight", className)}
    />
  )
}

function TourDescription(props: DivProps) {
  const { asChild, className, ...descriptionProps } = props

  const { dir, step } = useTourParts(DESCRIPTION_NAME)

  const DescriptionPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <DescriptionPrimitive
      data-slot="tour-description"
      id={step?.descriptionId}
      dir={dir}
      {...descriptionProps}
      className={cn("text-sm text-muted-foreground", className)}
    />
  )
}

interface TourCloseProps extends React.ComponentProps<"button"> {
  asChild?: boolean
}

function TourClose(props: TourCloseProps) {
  const { asChild, className, onClick: onClickProp, ...closeButtonProps } = props

  const { tour } = useTourParts(CLOSE_NAME)

  const onClick = (event: React.MouseEvent<CloseElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    closeTour(tour)
  }

  const ClosePrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return (
    <ClosePrimitive
      type="button"
      aria-label="Close tour"
      className={cn(
        "absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      onClick={onClick}
      {...closeButtonProps}
    >
      <X className="size-4" />
    </ClosePrimitive>
  )
}

function TourPrev(props: React.ComponentProps<typeof Button>) {
  const { children, onClick: onClickProp, ...prevButtonProps } = props

  const { tour, value } = useTourParts(PREV_NAME)

  const onClick = (event: React.MouseEvent<PrevElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    const current = valueNow(tour)
    if (current > 0) {
      setValue(tour, current - 1)
    }
  }

  return (
    <Button
      type="button"
      aria-label="Previous step"
      data-slot="tour-prev"
      variant="outline"
      {...prevButtonProps}
      onClick={onClick}
      disabled={value === 0}
    >
      {children ?? (
        <>
          <ChevronLeft />
          Previous
        </>
      )}
    </Button>
  )
}

function TourNext(props: React.ComponentProps<typeof Button>) {
  const { children, onClick: onClickProp, ...nextButtonProps } = props
  const { tour, value } = useTourParts(NEXT_NAME)
  const steps = useAtomValue(tour.steps)

  const isLastStep = value === steps.length - 1

  const onClick = (event: React.MouseEvent<NextElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    setValue(tour, valueNow(tour) + 1)
  }

  return (
    <Button type="button" aria-label="Next step" data-slot="tour-next" {...nextButtonProps} onClick={onClick}>
      {children ?? (
        <>
          {isLastStep ? "Finish" : "Next"}
          {!isLastStep && <ChevronRight />}
        </>
      )}
    </Button>
  )
}

function TourSkip(props: React.ComponentProps<typeof Button>) {
  const { children, onClick: onClickProp, ...skipButtonProps } = props

  const { tour } = useTourParts(SKIP_NAME)

  const onClick = (event: React.MouseEvent<SkipElement>) => {
    onClickProp?.(event)
    if (event.defaultPrevented) return

    closeTour(tour)
  }

  return (
    <Button
      type="button"
      aria-label="Skip tour"
      data-slot="tour-skip"
      variant="outline"
      {...skipButtonProps}
      onClick={onClick}
    >
      {children ?? "Skip"}
    </Button>
  )
}

interface TourStepCounterProps extends DivProps {
  format?: {
    (total: number): (current: number) => string
    (current: number, total: number): string
  }
}

/** The counter's words when the caller gives none: "2 / 5". */
const countedSteps: {
  (total: number): (current: number) => string
  (current: number, total: number): string
} = dual(2, (current: number, total: number): string => `${current} / ${total}`)

function TourStepCounter(props: TourStepCounterProps) {
  const { format = countedSteps, asChild, className, children, ...stepCounterProps } = props

  const { tour, value } = useTourParts(STEP_COUNTER_NAME)
  const steps = useAtomValue(tour.steps)

  const StepCounterPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <StepCounterPrimitive
      data-slot="tour-step-counter"
      {...stepCounterProps}
      className={cn("text-sm text-muted-foreground", className)}
    >
      {children ?? format(value + 1, steps.length)}
    </StepCounterPrimitive>
  )
}

function TourFooter(props: DivProps) {
  const { asChild, className, ref, ...footerProps } = props

  const parts = useTourParts(FOOTER_NAME)
  const { stepId } = stepPartsOf(parts, FOOTER_NAME)
  const step = useAtomValue(stepInstance(stepId))
  const instance = React.useId()
  const footer = useAtomValue(footerInstance(instance))
  const footerRef = useAtomValue(footerRefs(refKey([instance, ref, step, parts.defaultFooter])))
  footerRef.draw(footer.attach({ userRef: ref, step, isDefault: parts.defaultFooter }))

  const FooterPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <FooterPrimitive
      data-slot="tour-footer"
      dir={parts.dir}
      {...footerProps}
      ref={footerRef.ref}
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
    />
  )
}

export {
  /**
   * Follow a guided sequence of explanations attached to features on the page.
   *
   * @category constructors
   */
  Tour,
  /**
   * See which part of the page the current explanation points to.
   *
   * @category constructors
   */
  TourArrow,
  /**
   * Dismiss the open tour.
   *
   * @category constructors
   */
  TourClose,
  /**
   * Read the explanation for the highlighted feature.
   *
   * @category constructors
   */
  TourDescription,
  /**
   * Find the navigation controls beneath a tour step.
   *
   * @category constructors
   */
  TourFooter,
  /**
   * Identify the current step from its heading and introduction.
   *
   * @category constructors
   */
  TourHeader,
  /**
   * Advance to the next step in the guided tour.
   *
   * @category constructors
   */
  TourNext,
  /**
   * Mount the tour overlay outside the target element’s layout container.
   *
   * @category constructors
   */
  TourPortal,
  /**
   * Revisit the previous feature in the tour.
   *
   * @category constructors
   */
  TourPrev,
  /**
   * Configures the tour’s open state, current step and navigation callbacks.
   *
   * @category models
   */
  type TourProps,
  /**
   * Leave the guided sequence before reaching its last step.
   *
   * @category constructors
   */
  TourSkip,
  /**
   * Locate the current target through a cutout in the page overlay.
   *
   * @category constructors
   */
  TourSpotlight,
  /**
   * See the outline around the target of the current step.
   *
   * @category constructors
   */
  TourSpotlightRing,
  /**
   * Read guidance positioned beside the feature it describes.
   *
   * @category constructors
   */
  TourStep,
  /**
   * See the current position within the tour.
   *
   * @category constructors
   */
  TourStepCounter,
  /**
   * Identify the feature or action introduced by the current step.
   *
   * @category constructors
   */
  TourTitle
}
