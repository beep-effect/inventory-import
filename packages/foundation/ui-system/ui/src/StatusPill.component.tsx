/**
 * The status pill keeps its localized text visible and lets the theme choose the colours.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { cn } from "cn"
import type * as React from "react"

import type { StatusTone } from "@beep/kit-description/StatusPill"
import { statusPill, statusPillWithLabel } from "@beep/kit-description/StatusPill"

import { pillClasses } from "./Theme.data.ts"

const common = A.map(statusPill.tokens, (token) => pillClasses[token])
const treatments = R.fromIterableWith(
  statusPill.states,
  ([tone, tokens]) => [tone, A.map(tokens, (token) => pillClasses[token])] as const
)

/**
 * The visual treatment available for a status pill.
 *
 * @category models
 */
export type Tone = StatusTone

/**
 * What `StatusPill` takes: its tone, an icon where it helps, and its words.
 *
 * @category models
 */
export type StatusPillProps = {
  readonly tone: Tone
  readonly icon?: React.ReactNode
  readonly children: React.ReactNode
  readonly className?: string
}

const visibleStatus = (children: React.ReactNode) => {
  if (!P.isString(children)) return children
  return statusPillWithLabel(children).pipe(
    O.flatMap((description) => A.head(description.words)),
    O.match({ onNone: () => children, onSome: ([, phrase]) => phrase })
  )
}

/**
 * Read a status in words, with colour and an optional icon as additional cues.
 *
 * @category constructors
 */
export function StatusPill(props: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1",
        common,
        "px-1.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3",
        treatments[props.tone],
        props.className
      )}
    >
      {props.icon}
      {visibleStatus(props.children)}
    </span>
  )
}
