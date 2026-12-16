/**
 * Text in one line that may be cut short, whole in a hover card once it is.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { cn } from "cn"
import * as React from "react"

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@inventory/ui/components/hover-card"

import { CutScope } from "./CutText.atoms.ts"

/**
 * The full text to reveal and the content to display when space is limited.
 *
 * @category models
 */
export type CutTextProps = {
  /** The whole text, for the card. */
  readonly text: string
  /** What is drawn, when it is more than the text (a code in its face, hidden words for a screen reader). */
  readonly children?: React.ReactNode
  /** What the card shows, when it is more than the text (an old and a new value). */
  readonly card?: React.ReactNode
  readonly className?: string
}

/**
 * Text in one line that may be cut short. Once it is cut (measured after it is drawn, again when its cell changes
 * width), the whole text is in a hover card: on hover, on keyboard focus (the cut text joins the tab order) and on a
 * tap, for a touch screen has no hover. Text that fits is plain, and not a tab stop.
 *
 * @category constructors
 */
export function CutText(props: CutTextProps) {
  return (
    <CutScope.Provider>
      <CutBody {...props} />
    </CutScope.Provider>
  )
}

function CutBody(props: CutTextProps) {
  const scope = useAtomValue(CutScope.use())
  const [{ cut, open }, setHeld] = useAtom(scope.held)
  const setOpen = (next: boolean | ((before: boolean) => boolean)) =>
    setHeld((before) => ({ ...before, open: P.isFunction(next) ? next(before.open) : next }))
  const shown = O.match(O.fromNullishOr(props.children), { onNone: () => props.text, onSome: identity })
  // ui-sdk names a trigger from its text only when its role is one a button or a link has. A span's words
  // do not count, so every cell logged "the trigger has no accessible name". Text that fits is not a trigger.
  // Cut text is a button: the name is the words on screen, including a screen-reader prefix in the children.
  const face = (
    <span
      ref={scope.measured}
      className={cn("block truncate", cut && "cursor-default", props.className)}
      {...(cut
        ? {
            role: "button" as const,
            tabIndex: 0,
            onClick: () => setOpen((before) => !before),
            onKeyDown: (event: React.KeyboardEvent<HTMLSpanElement>) => {
              if (event.key !== "Enter" && event.key !== " ") return
              event.preventDefault()
              setOpen((before) => !before)
            }
          }
        : {})}
    >
      {shown}
    </span>
  )
  if (!cut) return face
  return (
    <HoverCard delay={350} closeDelay={100} open={open} onOpenChange={setOpen}>
      <HoverCardTrigger variant="text" render={face} />
      <HoverCardContent align="start" className="w-auto max-w-sm">
        <div className="text-sm break-words whitespace-normal">
          {O.match(O.fromNullishOr(props.card), { onNone: () => props.text, onSome: identity })}
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}
