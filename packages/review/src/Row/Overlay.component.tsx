/**
 * One-click-away detail: a popover that points at its trigger on a wide screen, a sheet that rises from the bottom on a phone.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"

import { renderElement } from "@ui-sdk/react/primitive"
import { XIcon } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger
} from "@inventory/ui/components/popover"

import { PhoneDrawerLazy } from "../Region/PhoneDrawerLazy.component.tsx"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { regionLayout } from "../Region/RegionLayout.atoms.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import { Layout } from "../Region/values/Layout.value.ts"
import { OverlayScope } from "./Overlay.atoms.ts"

/**
 * The trigger, accessible description and detail content for one review overlay.
 *
 * @category models
 */
export type OverlayProps = {
  readonly trigger: React.ReactNode
  readonly title: string
  /** For the bottom sheet's hidden description. */
  readonly about: string
  /** Width only (`w-80`): the popover's look is the design system's. */
  readonly children: React.ReactNode | ((close: () => void) => React.ReactNode)
  // literal-case: the popover's own align words
  readonly align?: "start" | "center" | "end"
  // literal-case: the popover's own side words
  readonly side?: "top" | "bottom" | "left" | "right"
  readonly className?: string
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  /**
   * Also opens when a mouse rests on the trigger (after a short delay) and closes when it leaves both. It stays a
   * popover: a click, Enter or a tap opens it as before and keeps it open, and a screen reader meets it as a dialog.
   * Opened by hover it does not take the focus.
   */
  readonly hover?: boolean
  /**
   * Drawn as the hover card is: the bordered card alone, with no arrow and no close button (Escape, a click outside
   * or the pointer leaving closes it). For a card that explains; a panel that holds a form keeps its close button.
   */
  readonly card?: boolean
}

/**
 * One-click-away detail. The same content points at its trigger on a wide screen and rises from the bottom on a phone.
 *
 * @category constructors
 */
export function Overlay(props: OverlayProps) {
  return (
    <OverlayScope.Provider>
      <OverlayBody {...props} />
    </OverlayScope.Provider>
  )
}

/** What `OverlaySheet` draws: the trigger, the sheet's title and description, its open state and its body. */
type OverlaySheetProps = {
  readonly trigger: React.ReactNode
  readonly title: string
  readonly about: string
  readonly open: boolean
  readonly setOpen: (next: boolean) => void
  readonly opened: boolean
  readonly setOpened: (next: boolean) => void
  readonly body: React.ReactNode
}

/** On a phone: a sheet that rises from the bottom, loaded the first time it opens, and hands focus back on closing. */
function OverlaySheet(props: OverlaySheetProps) {
  const { open, setOpen } = props
  const trigger = React.useRef<HTMLElement>(null)
  // The trigger is drawn as the element it is (a button, a cell's value) with these props merged onto it; the
  // drawer's own trigger would sit inside the lazy chunk, which is fetched only once the trigger is pressed.
  const opener = {
    ref: trigger,
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    onClick: () => {
      props.setOpened(true)
      setOpen(true)
    }
  }
  return (
    <>
      {React.isValidElement(props.trigger)
        ? renderElement("button", opener, props.trigger)
        : renderElement("button", { ...opener, type: "button", children: props.trigger })}
      {props.opened || open ? (
        <React.Suspense fallback={null}>
          <PhoneDrawerLazy
            open={open}
            onOpenChange={setOpen}
            finalFocus={() => trigger.current}
            title={props.title}
            description={props.about}
            quietDescription
          >
            <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-6 text-sm">{props.body}</div>
          </PhoneDrawerLazy>
        </React.Suspense>
      ) : null}
    </>
  )
}

/** What `OverlayTitle` draws: the title, and whether the overlay is drawn as a card. */
type OverlayTitleProps = { readonly title: string; readonly card: boolean }

/** The popover's title; a panel that is not a card has a close button beside it. */
function OverlayTitle(props: OverlayTitleProps) {
  const say = useControls()
  if (props.card) return <PopoverTitle>{props.title}</PopoverTitle>
  return (
    <div className="flex items-start justify-between gap-3">
      <PopoverTitle>{props.title}</PopoverTitle>
      <PopoverClose
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            className="-mt-1 -mr-1.5"
            aria-label={say(RegionControl.cases.Close.make({}))}
          />
        }
      >
        <XIcon aria-hidden />
      </PopoverClose>
    </div>
  )
}

/** How the popover's trigger takes the overlay's: an element is drawn as itself, anything else is put inside it. */
function triggerProps(trigger: React.ReactNode) {
  return React.isValidElement(trigger) ? { render: trigger } : { children: trigger }
}

/** What the popover's look depends on: whether it is a card, whether a hover opened it, and the caller's class. */
type ContentLookInput = {
  readonly card: boolean
  readonly byHover: boolean
  readonly className: string | undefined
}

/**
 * The popover's offset, focus and class: a card sits closer to its trigger, an opening by hover leaves the focus
 * where it was, and the caller's class is passed only when there is one.
 */
function contentLook(look: ContentLookInput): {
  readonly sideOffset: number
  readonly initialFocus: "none" | "auto"
  readonly className?: string
} {
  return {
    sideOffset: look.card ? 4 : 6,
    initialFocus: look.byHover ? "none" : "auto",
    ...(P.isString(look.className) ? { className: look.className } : {})
  }
}

function OverlayBody(props: OverlayProps) {
  const layout = useAtomValue(regionLayout)
  const [held, setHeld] = useAtom(OverlayScope.use())
  const { timer, stopTimer, hoverTrigger } = held
  const { open = held.open, align = "start", side = "bottom" } = props
  const setOpen = (next: boolean) => {
    setHeld((before) => ({ ...before, open: next }))
    props.onOpenChange?.(next)
  }
  const body = P.isFunction(props.children) ? props.children(() => setOpen(false)) : props.children
  const opened = held.opened
  const setOpened = (next: boolean) => setHeld((before) => ({ ...before, opened: next }))
  const byHover = held.byHover
  const setByHover = (next: boolean) =>
    setHeld((before) => (before.byHover === next ? before : { ...before, byHover: next }))
  if (Layout.is.Narrow(layout)) {
    return (
      <OverlaySheet
        trigger={props.trigger}
        title={props.title}
        about={props.about}
        open={open}
        setOpen={setOpen}
        opened={opened}
        setOpened={setOpened}
        body={body}
      />
    )
  }
  const later: {
    (wait: Duration.Duration): (next: boolean) => void
    (next: boolean, wait: Duration.Duration): void
  } = dual(2, (next: boolean, wait: Duration.Duration): void => {
    stopTimer()
    MutableRef.set(
      timer,
      window.setTimeout(() => {
        setByHover(next)
        setOpen(next)
      }, Duration.toMillis(wait))
    )
  })
  const mouse = (event: React.PointerEvent) => props.hover === true && event.pointerType === "mouse"
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        stopTimer()
        setByHover(false)
        setOpen(next)
      }}
    >
      <PopoverTrigger
        {...triggerProps(props.trigger)}
        ref={hoverTrigger}
        onPointerEnter={(event) => {
          if (mouse(event) && !open) later(true, Duration.millis(450))
        }}
        onPointerLeave={(event) => {
          if (!mouse(event)) return
          if (open && byHover) later(false, Duration.millis(200))
          else stopTimer()
        }}
        onClick={(event) => {
          // Pressed while open from a hover: it stays open, now as if pressed, instead of closing under the click.
          if (open && byHover) {
            event.preventDefault()
            stopTimer()
            setByHover(false)
          }
        }}
      />
      <PopoverContent
        align={align}
        side={side}
        {...contentLook({ card: props.card === true, byHover, className: props.className })}
        onPointerEnter={(event) => {
          if (mouse(event) && byHover) stopTimer()
        }}
        onPointerLeave={(event) => {
          if (mouse(event) && byHover) later(false, Duration.millis(200))
        }}
      >
        <div className="flex flex-col gap-3 text-sm">
          <OverlayTitle title={props.title} card={props.card === true} />
          {body}
        </div>
        {props.card === true ? null : <PopoverArrow />}
      </PopoverContent>
    </Popover>
  )
}
