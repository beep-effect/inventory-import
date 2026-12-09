/**
 * A guided tour on ui-sdk's Popover: one popover stays open while the tour moves from step to step, and each step is
 * its content, anchored to the step's target in the browser's top layer.
 *
 * **Details**
 *
 * The popover places the step beside its target (flipping and shifting at the edges), and owns Escape and outside
 * presses, the focus trap and the scroll lock of a modal tour, and giving the focus back when it closes. The tour
 * keeps the steps in the order they mounted, the current step, the spotlight's cut-out around the target, and
 * scrolling the target into view.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ChangeDetails } from "@ui-sdk/core"
import type { PopoverController, PopoverOpenChangeReason } from "@ui-sdk/react/popover"
import {
  Popover as PopoverPart,
  PopoverArrow as PopoverArrowPart,
  PopoverClose as PopoverClosePart,
  PopoverContent as PopoverContentPart,
  PopoverDescription as PopoverDescriptionPart,
  PopoverTitle as PopoverTitlePart,
  createPopoverController
} from "@ui-sdk/react/popover"
import { cn } from "cn"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import type { Direction } from "@inventory/ui/components/direction"
import { useDirection } from "@inventory/ui/components/direction"

const DEFAULT_ALIGN_OFFSET = 0
const DEFAULT_SIDE_OFFSET = 16
const DEFAULT_SPOTLIGHT_PADDING = 4

type PopoverRootProps = React.ComponentProps<typeof PopoverPart>
type ContentPartProps = React.ComponentProps<typeof PopoverContentPart>
/** What a step points at, as the popover's `anchor` takes it: an element, a CSS selector, a point or a rectangle. */
type Target = NonNullable<ContentPartProps["anchor"]>
type TourChangeDetails = ChangeDetails<PopoverOpenChangeReason>

interface ScrollOffset {
  readonly top?: number | undefined
  readonly bottom?: number | undefined
  readonly left?: number | undefined
  readonly right?: number | undefined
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
  readonly rect: O.Option<SpotlightRect>
}

const noMask: Mask = { path: "", rect: O.none() }

/** What a step's latest draw was handed. */
interface StepDrawn {
  readonly target: Target
  readonly required: boolean
  readonly onStepEnter: (() => void) | undefined
  readonly onStepLeave: (() => void) | undefined
  readonly userRef: React.Ref<HTMLDivElement> | undefined
}

/** A step as the tour lists it while it is mounted, in the order the steps mounted. */
interface StepEntry {
  readonly drawn: MutableRef.MutableRef<StepDrawn>
}

/** One step on screen, made for its `useId`. */
interface StepPart {
  readonly entry: StepEntry
  /** Whether the step holds its own `TourFooter`, in place of the tour's `stepFooter`. */
  readonly hasFooter: Atom.Writable<boolean>
  /** Writes what the step was drawn with. */
  readonly draw: (drawn: StepDrawn) => void
  /** The step's content while it is on screen: the step was entered, so its target is scrolled to and lit. */
  readonly content: React.RefCallback<HTMLDivElement>
}

/** What the tour's latest draw was handed, which its handlers read when they run. */
interface TourDrawn {
  readonly value: number
  readonly openControlled: boolean
  readonly valueControlled: boolean
  readonly onOpenChange: PopoverRootProps["onOpenChange"]
  readonly onValueChange: ((step: number) => void) | undefined
  readonly onComplete: (() => void) | undefined
  readonly onSkip: (() => void) | undefined
  readonly autoScroll: boolean
  readonly scrollBehavior: ScrollBehavior
  readonly scrollOffset: ScrollOffset | undefined
  readonly spotlightPadding: number
}

/** One tour on screen. */
interface TourInstance {
  /** The open state an uncontrolled tour holds, once it opened or closed. */
  readonly heldOpen: Atom.Writable<O.Option<boolean>>
  /** The step an uncontrolled tour holds, once it moved. */
  readonly heldValue: Atom.Writable<O.Option<number>>
  readonly steps: Atom.Writable<ReadonlyArray<StepEntry>>
  readonly mask: Atom.Writable<Mask>
  /** What Skip and the finish close the popover through. */
  readonly controller: PopoverController
  readonly draw: (drawn: TourDrawn) => void
  /** Takes the popover's open or close, unless `onOpenChange` cancelled it. */
  readonly openChange: (change: { readonly open: boolean; readonly details: TourChangeDetails }) => void
  /** Moves to step `next`; past the last step the tour completes and closes. */
  readonly go: (next: number) => void
  /** While the tour is open: the spotlight follows the target as the page scrolls or resizes. */
  readonly follow: Atom.Atom<void>
  /** One step's part, for the step's `useId`, listed with the tour while it is read. */
  readonly stepOf: (part: string) => Atom.Atom<StepPart>
}

function defaultScrollBehavior(): ScrollBehavior {
  if (typeof window === "undefined") return "smooth"
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
}

/** The element a target names, when it names one on the page. */
function elementOf(target: Target): O.Option<HTMLElement> {
  if (P.isString(target)) {
    if (typeof document === "undefined") return O.none()
    return O.fromNullishOr(document.querySelector<HTMLElement>(target))
  }
  if (target instanceof HTMLElement) return O.some(target)
  return O.none()
}

/** Where a target stands in the viewport, when it can be found. */
function rectOf(target: Target): O.Option<SpotlightRect> {
  if (P.isString(target) || target instanceof HTMLElement) {
    return O.map(elementOf(target), (element) => element.getBoundingClientRect())
  }
  if ("getBoundingClientRect" in target) return O.some(target.getBoundingClientRect())
  return O.some({ x: target.x, y: target.y, width: 0, height: 0 })
}

/** The backdrop's clip path with a hole around `rect`, grown by `padding` and kept inside the viewport. */
function maskOf(input: { readonly rect: SpotlightRect; readonly padding: number }): Mask {
  const { rect, padding } = input
  const x = Math.max(0, rect.x - padding)
  const y = Math.max(0, rect.y - padding)
  const width = Math.min(window.innerWidth - x, rect.width + padding * 2)
  const height = Math.min(window.innerHeight - y, rect.height + padding * 2)
  const path = `polygon(0% 0%, 0% 100%, ${x}px 100%, ${x}px ${y}px, ${x + width}px ${y}px, ${x + width}px ${y + height}px, ${x}px ${y + height}px, ${x}px 100%, 100% 100%, 100% 0%)`
  return { path, rect: O.some({ x, y, width, height }) }
}

/** Scrolls the window so `element` stands inside the viewport less `offset`, when it does not already. */
function scrollToTarget(input: {
  readonly element: HTMLElement
  readonly behavior: ScrollBehavior
  readonly offset: ScrollOffset | undefined
}): void {
  const offset = input.offset ?? {}
  const top = offset.top ?? 100
  const bottom = offset.bottom ?? 100
  const left = offset.left ?? 0
  const right = offset.right ?? 0
  const rect = input.element.getBoundingClientRect()
  const inView =
    rect.top >= top &&
    rect.bottom <= window.innerHeight - bottom &&
    rect.left >= left &&
    rect.right <= window.innerWidth - right
  if (inView) return
  window.scrollTo({ top: Math.max(0, rect.top + window.scrollY - top), behavior: input.behavior })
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

function makeTour(registry: AtomRegistry.AtomRegistry): TourInstance {
  const heldOpen = Atom.make<O.Option<boolean>>(O.none()).pipe(Atom.setIdleTTL("1 second"))
  const heldValue = Atom.make<O.Option<number>>(O.none()).pipe(Atom.setIdleTTL("1 second"))
  const steps = Atom.make<ReadonlyArray<StepEntry>>([]).pipe(Atom.setIdleTTL("1 second"))
  const mask = Atom.make<Mask>(noMask).pipe(Atom.setIdleTTL("1 second"))
  const controller = createPopoverController()
  const drawn = MutableRef.make<TourDrawn>({
    value: 0,
    openControlled: false,
    valueControlled: false,
    onOpenChange: undefined,
    onValueChange: undefined,
    onComplete: undefined,
    onSkip: undefined,
    autoScroll: true,
    scrollBehavior: "smooth",
    scrollOffset: undefined,
    spotlightPadding: DEFAULT_SPOTLIGHT_PADDING
  })
  // The tour ran past its last step: its next opening starts again at the first.
  const completed = MutableRef.make(false)

  const stepAt = (index: number): O.Option<StepDrawn> =>
    O.map(A.get(registry.get(steps), index), (entry) => MutableRef.get(entry.drawn))

  const refresh = (): void => {
    const latest = MutableRef.get(drawn)
    const next = stepAt(latest.value).pipe(
      O.flatMap((step) => rectOf(step.target)),
      O.match({
        onNone: () => noMask,
        onSome: (rect) => maskOf({ rect, padding: latest.spotlightPadding })
      })
    )
    if (registry.get(mask).path !== next.path) registry.set(mask, next)
  }

  const moveTo = (next: number): void => {
    const latest = MutableRef.get(drawn)
    if (!latest.valueControlled) registry.set(heldValue, O.some(next))
    latest.onValueChange?.(next)
  }

  const go: TourInstance["go"] = (next) => {
    const latest = MutableRef.get(drawn)
    if (next === latest.value || next < 0) return
    O.map(stepAt(latest.value), (step) => step.onStepLeave?.())
    if (next >= registry.get(steps).length) {
      MutableRef.set(completed, true)
      latest.onComplete?.()
      controller.close()
      return
    }
    O.map(stepAt(next), (step) => step.onStepEnter?.())
    moveTo(next)
  }

  const openChange: TourInstance["openChange"] = ({ open, details }) => {
    const latest = MutableRef.get(drawn)
    latest.onOpenChange?.(open, details)
    if (details.canceled) {
      MutableRef.set(completed, false)
      return
    }
    if (!latest.openControlled) registry.set(heldOpen, O.some(open))
    if (!open && !MutableRef.get(completed) && latest.value < registry.get(steps).length - 1) latest.onSkip?.()
  }

  const follow = Atom.readable((get): void => {
    if (typeof window === "undefined") return
    let frame: number | null = null
    const schedule = (): void => {
      if (frame !== null) return
      frame = requestAnimationFrame(() => {
        frame = null
        refresh()
      })
    }
    window.addEventListener("resize", schedule)
    window.addEventListener("scroll", schedule, { capture: true, passive: true })
    schedule()
    // After the draw that opened it: a tour that ran to its end starts again at its first step.
    queueMicrotask(() => {
      if (!MutableRef.get(completed)) return
      MutableRef.set(completed, false)
      if (MutableRef.get(drawn).value === 0) return
      O.map(stepAt(0), (step) => step.onStepEnter?.())
      moveTo(0)
    })
    get.addFinalizer(() => {
      window.removeEventListener("resize", schedule)
      window.removeEventListener("scroll", schedule, { capture: true })
      if (frame !== null) cancelAnimationFrame(frame)
      registry.set(mask, noMask)
    })
  }).pipe(Atom.setIdleTTL(0))

  const makeStep = (): StepPart => {
    const stepDrawn = MutableRef.make<StepDrawn>({
      target: "",
      required: false,
      onStepEnter: undefined,
      onStepLeave: undefined,
      userRef: undefined
    })
    return {
      entry: { drawn: stepDrawn },
      hasFooter: Atom.make(false).pipe(Atom.setIdleTTL("1 second")),
      draw: (next) => MutableRef.set(stepDrawn, next),
      content: (element) => {
        if (element === null) return undefined
        const release = attachRef({ ref: MutableRef.get(stepDrawn).userRef, element })
        const latest = MutableRef.get(drawn)
        if (latest.autoScroll) {
          O.map(elementOf(MutableRef.get(stepDrawn).target), (target) =>
            scrollToTarget({ element: target, behavior: latest.scrollBehavior, offset: latest.scrollOffset })
          )
        }
        refresh()
        return release
      }
    }
  }

  return {
    heldOpen,
    heldValue,
    steps,
    mask,
    controller,
    draw: (next) => MutableRef.set(drawn, next),
    openChange,
    go,
    follow,
    // A step is listed while it is mounted, in the order the steps mounted, and let go as soon as it leaves.
    stepOf: Atom.family((_part: string) =>
      Atom.readable((get): StepPart => {
        const part = makeStep()
        get.set(steps, [...get.once(steps), part.entry])
        get.addFinalizer(() => {
          registry.update(
            steps,
            A.filter((entry) => entry !== part.entry)
          )
        })
        return part
      }).pipe(Atom.setIdleTTL(0))
    )
  }
}

/**
 * One tour on screen, made for its `useId`, and let go a second after nothing reads it: long enough that the time
 * between a draw and its commit never makes it anew.
 */
const tourOf = Atom.family((_instance: string) =>
  Atom.readable((get): TourInstance => makeTour(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

/** Read where the tour is closed, in place of what only runs while it is open. */
const whileClosed: Atom.Atom<void> = Atom.readable(() => undefined)

/** What a part drawn outside a tour reads: no steps, no cut-out. */
const noSteps = Atom.make<ReadonlyArray<StepEntry>>([]).pipe(Atom.keepAlive)
const noMaskAtom = Atom.make<Mask>(noMask).pipe(Atom.keepAlive)

interface TourScope {
  readonly instance: TourInstance
  readonly open: boolean
  readonly value: number
  readonly alignOffset: number
  readonly sideOffset: number
  readonly stepFooter: React.ReactElement | undefined
}

const RootContext = React.createContext<O.Option<TourScope>>(O.none())
const StepContext = React.createContext<O.Option<StepPart>>(O.none())
/** Inside the footer the tour gives every step (`stepFooter`): a `TourFooter` there is not the step's own. */
const DefaultFooterContext = React.createContext(false)

// React's context is how a part reaches its tour and its step, read in the draw; an atom would need it written
// during the draw.
function useRoot(): O.Option<TourScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given above
  return React.useContext(RootContext)
}

function useStep(): O.Option<StepPart> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given in useRoot
  return React.useContext(StepContext)
}

function useInDefaultFooter(): boolean {
  // oxlint-disable-next-line no-restricted-properties -- the reason given in useRoot
  return React.useContext(DefaultFooterContext)
}

/** The steps of the tour around, in the order they mounted. */
function useSteps(root: O.Option<TourScope>): ReadonlyArray<StepEntry> {
  return useAtomValue(O.match(root, { onNone: () => noSteps, onSome: (scope) => scope.instance.steps }))
}

type TourProps = Omit<React.ComponentProps<"div">, "dir" | "defaultValue"> & {
  readonly open?: boolean
  readonly defaultOpen?: boolean
  /** Runs when the popover opens or closes, with ui-sdk's details (`escape-key`, `outside-press`, ...); `details.cancel()` refuses it. */
  readonly onOpenChange?: PopoverRootProps["onOpenChange"]
  readonly value?: number
  readonly defaultValue?: number
  readonly onValueChange?: (step: number) => void
  readonly onComplete?: () => void
  /** Runs when the tour closes before its last step. */
  readonly onSkip?: () => void
  readonly dir?: Direction
  readonly alignOffset?: number
  readonly sideOffset?: number
  readonly spotlightPadding?: number
  readonly autoScroll?: boolean
  readonly scrollBehavior?: ScrollBehavior
  readonly scrollOffset?: ScrollOffset
  /** Whether Escape and an outside press close the tour. */
  readonly dismissible?: boolean
  /** `true` makes the page inert, locks its scroll and traps the focus; `"trap-focus"` traps the focus only. */
  readonly modal?: PopoverRootProps["modal"]
  /** The footer of every step that has no `TourFooter` of its own. */
  readonly stepFooter?: React.ReactElement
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
    scrollBehavior = defaultScrollBehavior(),
    scrollOffset,
    dir: dirProp,
    alignOffset = DEFAULT_ALIGN_OFFSET,
    sideOffset = DEFAULT_SIDE_OFFSET,
    spotlightPadding = DEFAULT_SPOTLIGHT_PADDING,
    dismissible = true,
    modal = true,
    stepFooter,
    children,
    ...rootProps
  } = props

  const dir = useDirection(dirProp)
  const instance = useAtomValue(tourOf(React.useId()))
  const heldOpen = useAtomValue(instance.heldOpen)
  const heldValue = useAtomValue(instance.heldValue)
  const open = openProp ?? O.getOrElse(heldOpen, () => defaultOpen)
  const value = valueProp ?? O.getOrElse(heldValue, () => defaultValue)
  instance.draw({
    value,
    openControlled: openProp !== undefined,
    valueControlled: valueProp !== undefined,
    onOpenChange,
    onValueChange,
    onComplete,
    onSkip,
    autoScroll,
    scrollBehavior,
    scrollOffset,
    spotlightPadding
  })
  useAtomValue(open ? instance.follow : whileClosed)

  const scope: TourScope = { instance, open, value, alignOffset, sideOffset, stepFooter }

  return (
    <RootContext.Provider value={O.some(scope)}>
      <div data-slot="tour" dir={dir} {...rootProps}>
        <PopoverPart
          open={open}
          onOpenChange={(next, details) => instance.openChange({ open: next, details })}
          modal={modal}
          dismissible={dismissible}
          controller={instance.controller}
        >
          {children}
        </PopoverPart>
      </div>
    </RootContext.Provider>
  )
}

type TourStepProps = Omit<ContentPartProps, "className" | "anchor" | "keepMounted" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  /** What the step points at: an element, a CSS selector, a point or a rectangle, as the popover's `anchor`. */
  readonly target: Target
  readonly required?: boolean
  /** Keeps the step's content in the page, hidden, while the tour is closed. */
  readonly forceMount?: boolean
  readonly onStepEnter?: () => void
  readonly onStepLeave?: () => void
}

function TourStep(props: TourStepProps) {
  return O.match(useRoot(), {
    onNone: () => null,
    onSome: (scope) => <StepOnTour scope={scope} {...props} />
  })
}

function StepOnTour(props: TourStepProps & { readonly scope: TourScope }) {
  const {
    scope,
    target,
    side = "bottom",
    align = "center",
    sideOffset,
    alignOffset,
    required = false,
    forceMount = false,
    onStepEnter,
    onStepLeave,
    className,
    children,
    ref,
    ...contentProps
  } = props

  const part = useAtomValue(scope.instance.stepOf(React.useId()))
  const steps = useAtomValue(scope.instance.steps)
  const hasFooter = useAtomValue(part.hasFooter)
  part.draw({ target, required, onStepEnter, onStepLeave, userRef: ref })

  const index = O.getOrElse(
    A.findFirstIndex(steps, (entry) => entry === part.entry),
    () => -1
  )
  // One popover for the tour: only the current step draws its content, so one anchored content is live.
  if (index !== scope.value) return null

  return (
    <StepContext.Provider value={O.some(part)}>
      <PopoverContentPart
        ref={part.content}
        anchor={target}
        side={side}
        align={align}
        sideOffset={sideOffset ?? scope.sideOffset}
        alignOffset={alignOffset ?? scope.alignOffset}
        keepMounted={forceMount}
        className={cn(
          "flex w-80 origin-(--transform-origin) flex-col gap-4 rounded-lg border bg-popover p-4 text-popover-foreground shadow-md outline-none transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
          className
        )}
        {...contentProps}
      >
        {children}
        {!hasFooter && scope.stepFooter !== undefined && (
          <DefaultFooterContext.Provider value={true}>{scope.stepFooter}</DefaultFooterContext.Provider>
        )}
      </PopoverContentPart>
    </StepContext.Provider>
  )
}

type SpotlightProps = React.ComponentProps<"div"> & {
  /** Keeps the backdrop in the page, faded out, while the tour is closed. */
  readonly forceMount?: boolean
}

function TourSpotlight(props: SpotlightProps) {
  const { className, style, forceMount = false, ...spotlightProps } = props
  const root = useRoot()
  const mask = useAtomValue(O.match(root, { onNone: () => noMaskAtom, onSome: (scope) => scope.instance.mask }))

  return O.match(root, {
    onNone: () => null,
    onSome: (scope) =>
      !scope.open && !forceMount ? null : (
        <div
          data-slot="tour-spotlight"
          data-open={scope.open ? "" : undefined}
          data-closed={scope.open ? undefined : ""}
          {...spotlightProps}
          className={cn(
            "fixed inset-0 z-50 bg-black/80 transition-opacity starting:opacity-0 data-closed:pointer-events-none data-closed:opacity-0",
            className
          )}
          style={{ clipPath: mask.path, ...style }}
        />
      )
  })
}

function TourSpotlightRing(props: SpotlightProps) {
  const { className, style, forceMount = false, ...ringProps } = props
  const root = useRoot()
  const mask = useAtomValue(O.match(root, { onNone: () => noMaskAtom, onSome: (scope) => scope.instance.mask }))

  return O.match(O.all({ scope: root, rect: mask.rect }), {
    onNone: () => null,
    onSome: ({ scope, rect }) =>
      !scope.open && !forceMount ? null : (
        <div
          data-slot="tour-spotlight-ring"
          data-open={scope.open ? "" : undefined}
          data-closed={scope.open ? undefined : ""}
          {...ringProps}
          className={cn(
            "pointer-events-none fixed z-50 border-ring ring-[3px] ring-ring/50 transition-opacity starting:opacity-0 data-closed:opacity-0",
            className
          )}
          style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, ...style }}
        />
      )
  })
}

// The popover places the arrow on the edge that faces the target and writes that side on it; the square is turned so
// its two bordered edges face outward.
function TourArrow({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverArrowPart>, "className"> & { readonly className?: string }) {
  return (
    <PopoverArrowPart
      className={cn(
        "size-2.5 rotate-45 border-border bg-popover side-bottom:border-t side-bottom:border-l side-left:border-t side-left:border-r side-right:border-b side-right:border-l side-top:border-r side-top:border-b",
        className
      )}
      {...props}
    />
  )
}

function TourHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="tour-header" {...props} className={cn("flex flex-col gap-1.5 pe-6 text-start", className)} />
}

function TourTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverTitlePart>, "className"> & { readonly className?: string }) {
  return (
    <PopoverTitlePart className={cn("text-base leading-snug font-semibold tracking-tight", className)} {...props} />
  )
}

function TourDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PopoverDescriptionPart>, "className"> & { readonly className?: string }) {
  return <PopoverDescriptionPart className={cn("text-sm text-muted-foreground", className)} {...props} />
}

function TourClose({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof PopoverClosePart>, "className"> & { readonly className?: string }) {
  return (
    <PopoverClosePart
      aria-label="Close tour"
      className={cn(
        "absolute end-4 top-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children ?? <X className="size-4" />}
    </PopoverClosePart>
  )
}

function TourPrev(props: React.ComponentProps<typeof Button>) {
  const { children, onClick: onClickProp, disabled, ...prevProps } = props
  const root = useRoot()
  const atStart = O.match(root, { onNone: () => true, onSome: (scope) => scope.value <= 0 })

  return (
    <Button
      aria-label="Previous step"
      variant="outline"
      disabled={disabled === true || atStart}
      {...prevProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.instance.go(scope.value - 1))
      }}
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
  const { children, onClick: onClickProp, ...nextProps } = props
  const root = useRoot()
  const steps = useSteps(root)
  const isLastStep = O.exists(root, (scope) => scope.value === steps.length - 1)

  return (
    <Button
      aria-label="Next step"
      {...nextProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.instance.go(scope.value + 1))
      }}
    >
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
  const { children, onClick: onClickProp, ...skipProps } = props
  const root = useRoot()

  return (
    <Button
      aria-label="Skip tour"
      variant="outline"
      {...skipProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.instance.controller.close())
      }}
    >
      {children ?? "Skip"}
    </Button>
  )
}

/** The counter's words when the caller gives none: "2 / 5". */
const countedSteps: {
  (total: number): (current: number) => string
  (current: number, total: number): string
} = dual(2, (current: number, total: number): string => `${current} / ${total}`)

type TourStepCounterProps = React.ComponentProps<"div"> & {
  readonly format?: {
    (total: number): (current: number) => string
    (current: number, total: number): string
  }
}

function TourStepCounter(props: TourStepCounterProps) {
  const { format = countedSteps, className, children, ...counterProps } = props
  const root = useRoot()
  const steps = useSteps(root)
  const value = O.match(root, { onNone: () => 0, onSome: (scope) => scope.value })

  return (
    <div data-slot="tour-step-counter" {...counterProps} className={cn("text-sm text-muted-foreground", className)}>
      {children ?? format(value + 1, steps.length)}
    </div>
  )
}

/** What a footer's latest draw was handed. */
interface FooterDrawn {
  readonly userRef: React.Ref<HTMLDivElement> | undefined
  /** The step whose own footer this is; none inside the tour's `stepFooter`. */
  readonly step: O.Option<StepPart>
}

interface FooterPart {
  readonly draw: (drawn: FooterDrawn) => void
  /** Tells the step it has its own footer while the element is on screen. */
  readonly ref: React.RefCallback<HTMLDivElement>
}

function makeFooter(registry: AtomRegistry.AtomRegistry): FooterPart {
  const footerDrawn = MutableRef.make<FooterDrawn>({ userRef: undefined, step: O.none() })
  return {
    draw: (next) => MutableRef.set(footerDrawn, next),
    ref: (element) => {
      if (element === null) return undefined
      const { userRef, step } = MutableRef.get(footerDrawn)
      const release = attachRef({ ref: userRef, element })
      O.map(step, (part) => registry.set(part.hasFooter, true))
      return () => {
        release()
        O.map(step, (part) => registry.set(part.hasFooter, false))
      }
    }
  }
}

/** One footer on screen, made for its `useId`. */
const footerOf = Atom.family((_instance: string) =>
  Atom.readable((get): FooterPart => makeFooter(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

function TourFooter({ className, ref, ...props }: React.ComponentProps<"div">) {
  const step = useStep()
  const inDefault = useInDefaultFooter()
  const footer = useAtomValue(footerOf(React.useId()))
  footer.draw({ userRef: ref, step: inDefault ? O.none() : step })

  return (
    <div
      data-slot="tour-footer"
      {...props}
      ref={footer.ref}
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
