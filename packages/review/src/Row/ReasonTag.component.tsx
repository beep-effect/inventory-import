/**
 * The reason a row needs the person: an icon and three words at most.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react"

import { StatusPill } from "@inventory/ui/StatusPill.component"

import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"

/**
 * What `ReasonTag` is given.
 *
 * @category models
 */
export type ReasonTagProps = {
  readonly kind: O.Option<ProblemKind>
  /** The problem's own tone, over its kind's (`Problem.tone`). */
  readonly tone: O.Option<ProblemKind["tone"]>
  readonly fallback: string
}

/**
 * The reason a row needs the person: an icon and three words at most. Never colour alone.
 *
 * @category constructors
 */
export function ReasonTag(props: ReasonTagProps) {
  const blocker = props.tone.pipe(
    O.orElse(() => O.map(props.kind, (kind) => kind.tone)),
    O.contains("Blocker")
  )
  return (
    <StatusPill
      tone={blocker ? "Danger" : "Warning"}
      icon={blocker ? <CircleAlertIcon aria-hidden /> : <TriangleAlertIcon aria-hidden />}
      className="flex-none"
    >
      {O.match(props.kind, { onNone: () => props.fallback, onSome: (kind) => kind.label })}
    </StatusPill>
  )
}
