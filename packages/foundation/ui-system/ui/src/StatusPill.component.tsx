/**
 * A small status label with optional icon and a tone from the theme.
 * Keep the status in words so it can be read without colour.
 *
 * @packageDocumentation
 */

import { cn } from "cn"
import type * as React from "react"

const tones = {
  Success: "bg-success text-success-foreground",
  Warning: "bg-warning text-warning-foreground",
  Danger: "bg-danger text-danger-foreground",
  Info: "bg-info text-info-foreground",
  Neutral: "bg-secondary text-secondary-foreground",
  // For "Draft" and anything not yet decided: outlined, no fill.
  Outline: "border border-input bg-transparent text-foreground"
} as const

/**
 * The visual treatment available for a status pill.
 *
 * @category models
 */
export type Tone = keyof typeof tones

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

/**
 * A small status label. Colour is never the only signal: always pass words, and an icon where it helps.
 *
 * @category constructors
 */
export function StatusPill(props: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-chip px-1.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3",
        tones[props.tone],
        props.className
      )}
    >
      {props.icon}
      {props.children}
    </span>
  )
}
