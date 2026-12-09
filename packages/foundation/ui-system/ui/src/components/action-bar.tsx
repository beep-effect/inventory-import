/**
 * An action bar on ui-sdk's Toolbar, drawn at a fixed edge of the page while a selection is open.
 *
 * **Details**
 *
 * The toolbar is one tab stop with the arrow keys between its items, groups included; it owns the focus and the
 * disabled items. The bar keeps its place at the edge (portalled into `portalContainer`, the page's body by default)
 * and closes on Escape, on its close button and after an item's click unless the click prevented it.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import {
  ToolbarButton as ToolbarButtonPart,
  ToolbarGroup as ToolbarGroupPart,
  Toolbar as ToolbarPart,
  ToolbarSeparator as ToolbarSeparatorPart
} from "@ui-sdk/react/toolbar"
import { cn } from "cn"
import * as React from "react"
import * as ReactDOM from "react-dom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Button } from "@inventory/ui/components/button"
import type { Direction } from "@inventory/ui/components/direction"
import { useDirection } from "@inventory/ui/components/direction"

const Orientation = LiteralKit(["horizontal", "vertical"])
type Orientation = typeof Orientation.Type
const Side = LiteralKit(["top", "bottom"])
type Side = typeof Side.Type
const Align = LiteralKit(["start", "center", "end"])
type Align = typeof Align.Type
type ButtonProps = React.ComponentProps<typeof Button>

/** One bar on screen. */
interface BarInstance {
  /** Writes the `onOpenChange` the Escape listener calls. */
  readonly draw: (onOpenChange: ((open: boolean) => void) | undefined) => void
  /** While the bar is open: Escape anywhere on the page closes it. */
  readonly escape: Atom.Atom<void>
}

function makeBar(): BarInstance {
  const onOpenChange = MutableRef.make<((open: boolean) => void) | undefined>(undefined)
  return {
    draw: (next) => MutableRef.set(onOpenChange, next),
    escape: Atom.readable((get): void => {
      if (typeof document === "undefined") return
      const onKeyDown = (event: KeyboardEvent): void => {
        // An Escape a layer above the bar (a menu opened from it) already took is that layer's.
        if (event.key !== "Escape" || event.defaultPrevented) return
        MutableRef.get(onOpenChange)?.(false)
      }
      document.addEventListener("keydown", onKeyDown)
      get.addFinalizer(() => document.removeEventListener("keydown", onKeyDown))
    }).pipe(Atom.setIdleTTL(0))
  }
}

/** One bar on screen, made for its `useId`, and let go a second after nothing reads it. */
const barOf = Atom.family((_instance: string) =>
  Atom.readable((): BarInstance => makeBar()).pipe(Atom.setIdleTTL("1 second"))
)

/** Read where the bar is closed, in place of what only runs while it is open. */
const whileClosed: Atom.Atom<void> = Atom.readable(() => undefined)

interface BarScope {
  readonly orientation: Orientation
  readonly onOpenChange: ((open: boolean) => void) | undefined
}

const RootContext = React.createContext<O.Option<BarScope>>(O.none())

// React's context is how a part reaches its bar across the portal, read in the draw.
function useRoot(): O.Option<BarScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given above
  return React.useContext(RootContext)
}

function orientationOf(root: O.Option<BarScope>): Orientation {
  return O.match(root, { onNone: (): Orientation => "horizontal", onSome: (scope) => scope.orientation })
}

/** Where the bar stands along its edge: centred, or `alignOffset` from the start or the end. */
function placeOf(input: {
  readonly side: Side
  readonly sideOffset: number
  readonly align: Align
  readonly alignOffset: number
}): React.CSSProperties {
  const edge: React.CSSProperties = input.side === "top" ? { top: input.sideOffset } : { bottom: input.sideOffset }
  if (input.align === "start") return { ...edge, left: input.alignOffset }
  if (input.align === "end") return { ...edge, right: input.alignOffset }
  return edge
}

type ActionBarProps = Omit<React.ComponentProps<typeof ToolbarPart>, "className" | "style" | "dir"> & {
  readonly className?: string
  readonly style?: React.CSSProperties
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  readonly align?: Align
  readonly alignOffset?: number
  readonly side?: Side
  readonly sideOffset?: number
  readonly portalContainer?: Element | DocumentFragment | null
  readonly dir?: Direction
}

function ActionBar(props: ActionBarProps) {
  const {
    open = false,
    onOpenChange,
    side = "bottom",
    align = "center",
    alignOffset = 0,
    sideOffset = 16,
    portalContainer: portalContainerProp,
    dir: dirProp,
    orientation = "horizontal",
    loop = true,
    className,
    style,
    ...rootProps
  } = props

  const bar = useAtomValue(barOf(React.useId()))
  bar.draw(onOpenChange)
  useAtomValue(open ? bar.escape : whileClosed)
  const dir = useDirection(dirProp)

  // This app is drawn only in the browser, so the page's body is there from the first draw.
  const portalContainer = portalContainerProp ?? globalThis.document?.body ?? null
  if (portalContainer === null || !open) return null

  const scope: BarScope = { orientation, onOpenChange }

  return (
    <RootContext.Provider value={O.some(scope)}>
      {ReactDOM.createPortal(
        <ToolbarPart
          orientation={orientation}
          loop={loop}
          data-edge={side}
          data-align={align}
          dir={dir}
          {...rootProps}
          className={cn(
            // Local patch: this project's radius, and on a phone the bar wraps inside the screen instead of running off it.
            "fixed z-50 max-w-[calc(100vw-1rem)] rounded-lg border bg-card outline-none transition-[opacity,translate] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] starting:opacity-0 motion-reduce:transition-none",
            side === "bottom" ? "starting:translate-y-4" : "starting:-translate-y-4",
            align === "center" && "left-1/2 -translate-x-1/2",
            orientation === "horizontal"
              ? "flex w-max flex-row flex-wrap items-center justify-center gap-2 px-2 py-1.5"
              : "flex flex-col items-start gap-2 px-1.5 py-2",
            className
          )}
          style={{ ...placeOf({ side, sideOffset, align, alignOffset }), ...style }}
        />,
        portalContainer
      )}
    </RootContext.Provider>
  )
}

function ActionBarSelection({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="action-bar-selection"
      {...props}
      className={cn("flex items-center gap-1 rounded-sm border px-2 py-1 text-sm font-medium tabular-nums", className)}
    />
  )
}

function ActionBarGroup({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ToolbarGroupPart>, "className"> & { readonly className?: string }) {
  const orientation = orientationOf(useRoot())
  return (
    <ToolbarGroupPart
      className={cn(
        "flex gap-2 outline-none",
        orientation === "horizontal" ? "flex-wrap items-center justify-center" : "w-full flex-col items-start",
        className
      )}
      {...props}
    />
  )
}

type ActionBarItemProps = Omit<React.ComponentProps<typeof ToolbarButtonPart>, "className" | "render"> & {
  readonly className?: string
  readonly variant?: ButtonProps["variant"]
  readonly size?: ButtonProps["size"]
}

function ActionBarItem(props: ActionBarItemProps) {
  const { variant = "secondary", size = "sm", className, onClick: onClickProp, ...itemProps } = props
  const root = useRoot()

  return (
    <ToolbarButtonPart
      render={<Button variant={variant} size={size} />}
      className={cn(orientationOf(root) === "vertical" && "w-full", className)}
      {...itemProps}
      onClick={(event) => {
        onClickProp?.(event)
        // An item whose click prevented the default keeps the bar open, as a confirm put in its place does.
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.onOpenChange?.(false))
      }}
    />
  )
}

function ActionBarClose(props: Omit<ActionBarItemProps, "variant" | "size">) {
  const { className, onClick: onClickProp, ...closeProps } = props
  const root = useRoot()

  return (
    <ToolbarButtonPart
      render={<Button variant="ghost" size="icon-xs" />}
      className={cn("opacity-70 hover:opacity-100 [&_svg:not([class*='size-'])]:size-3.5", className)}
      {...closeProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.onOpenChange?.(false))
      }}
    />
  )
}

function ActionBarSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ToolbarSeparatorPart>, "className"> & { readonly className?: string }) {
  const orientation = orientationOf(useRoot())
  return (
    <ToolbarSeparatorPart
      className={cn(
        "bg-border in-data-[slot=action-bar-selection]:ms-0.5 in-data-[slot=action-bar-selection]:h-4 in-data-[slot=action-bar-selection]:w-px",
        orientation === "horizontal" ? "h-6 w-px" : "h-px w-full",
        className
      )}
      {...props}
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
   * Keep related toolbar actions together.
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
