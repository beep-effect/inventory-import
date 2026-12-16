/**
 * Shows a changed value beside its original, with its status and source when supplied.
 * Keep the old and new values distinguishable to screen readers and name only the source the caller supplies.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { cn } from "cn"
import { ArrowRightIcon, CheckIcon, CircleHelpIcon, SparklesIcon } from "lucide-react"
import type * as React from "react"

import { sourceWordsFor } from "./ProposalSource.rules.ts"
import { changeStateWords } from "./ProposedValue.data.ts"
import { screenParts } from "./ScreenParts.data.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./components/tooltip.tsx"
import { ChangeState } from "./values/ChangeState.value.ts"
import { ProposalSource } from "./values/ProposalSource.value.ts"

/**
 * What `ProposedValueSource` takes: an optional source and overrides for the screen-reader text and hover tip.
 *
 * @category models
 */
export type ProposedValueSourceProps = {
  readonly source: ProposalSource | undefined
  readonly words?: { readonly hidden: string; readonly tip?: string } | undefined
}

/**
 * The mark beside a proposed value that says who is behind it, with the words on hover and for a screen reader: a
 * sparkle for a model, a question mark for a suggestion whose source the caller did not name, and screen-reader text alone for a
 * fixed rule or a person's proposal. The caller can replace the default screen-reader text and optionally the hover tip.
 *
 * @category constructors
 */
export function ProposedValueSource(props: ProposedValueSourceProps) {
  const source = O.fromUndefinedOr(props.source)
  const words = sourceWordsFor(source)
  const copy = O.match(O.fromUndefinedOr(props.words), {
    onNone: () => words,
    onSome: ({ hidden, tip }) =>
      O.match(O.fromUndefinedOr(tip), {
        onNone: () => ({ hidden, tip: words.tip }),
        onSome: (translatedTip) => ({ hidden, tip: translatedTip })
      })
  })
  const hidden = <span className={screenParts.ProposedValueSource.className}> ({copy.hidden})</span>
  const shown = (icon: React.ReactNode) => (
    // The hidden words name the mark; the tip adds to them, from the first server-rendered HTML on.
    <Tooltip type="description">
      <TooltipTrigger render={<span className="inline-flex shrink-0 items-center" />}>
        {icon}
        {hidden}
      </TooltipTrigger>
      <TooltipContent>{copy.tip}</TooltipContent>
    </Tooltip>
  )
  return O.match(source, {
    onNone: () => shown(<CircleHelpIcon aria-hidden className="size-3" />),
    onSome: ProposalSource.match({
      Rule: () => hidden,
      Person: () => hidden,
      Model: () => shown(<SparklesIcon aria-hidden className="size-3" />)
    })
  })
}

/**
 * What `ProposedValueChip` takes: the new value, and whether it waits for the person or was taken.
 *
 * @category models
 */
export type ProposedValueChipProps = {
  readonly children: React.ReactNode
  readonly state?: Exclude<ChangeState, "Applied">
}

/**
 * The new value of a change, in one of its states. `Proposed` is not applied yet: an outlined chip, no colour.
 * `Accepted` is what the person took: green with a tick. Never colour alone: the outline, the tick and the hidden
 * word differ too.
 *
 * @category constructors
 */
export function ProposedValueChip(props: ProposedValueChipProps) {
  return O.exists(O.fromUndefinedOr(props.state), ChangeState.is.Accepted) ? (
    <span className={screenParts.ProposedValueChip.className}>
      <span className="truncate">{props.children}</span>
      <CheckIcon aria-hidden className="size-3 shrink-0" />
    </span>
  ) : (
    // In a cell too narrow for it the chip ends in an ellipsis instead of being cut through its outline.
    <span className="inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-chip border border-input bg-background px-1.5 font-medium">
      <span className="truncate">{props.children}</span>
    </span>
  )
}

/**
 * What `ProposedValue` takes: the file's value, the value that would be imported, and how the change stands.
 *
 * @category models
 */
export type ProposedValueProps = {
  readonly from: React.ReactNode
  readonly to: React.ReactNode
  /**
   * Who prepared the change, as the caller knows it. Without `state`: a small label after the new value. With it: the
   * source's mark. Left out, nothing is said about who made it.
   */
  readonly source?: ProposalSource
  /** `Proposed` waits for the person, `Accepted` is what they took, `Applied` is what a rule did by itself. */
  readonly state?: ChangeState
  readonly className?: string
}

/**
 * A change shown in place: the file's value struck through and the value that would be imported beside it. Real
 * `<del>` and `<ins>`, with hidden "was" and "now" because most screen readers do not announce those elements.
 * It only shows the change; accepting or rejecting happens in a row action or a group heading.
 *
 * **Details**
 *
 * `state` picks the look a review table uses: `Proposed` waits for the person (an outlined chip after an arrow),
 * `Applied` is in force (plain, with a check). With `state`, the value carries its source's mark (`ProposedValueSource`): a
 * sparkle only when the caller says a model made it.
 *
 * @category constructors
 */
export function ProposedValue(props: ProposedValueProps) {
  const mark = props.source === undefined ? null : <ProposedValueSource source={props.source} />
  const chip = (state: Exclude<ChangeState, "Applied">) => (
    <>
      <ArrowRightIcon aria-hidden className={screenParts.ProposedValue.className} />
      <ins className="shrink-0 no-underline">
        <span className="sr-only">{changeStateWords[state]} </span>
        <ProposedValueChip state={state}>
          {props.to}
          {mark}
        </ProposedValueChip>
      </ins>
    </>
  )
  return (
    <span className={cn("inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5", props.className)}>
      {/* Short of room, the old value is the part that is cut; the new one stays whole. */}
      <del
        className="min-w-0 truncate text-muted-foreground decoration-muted-foreground/70"
        // Cut short in a narrow cell, the old value is still one hover away.
        title={P.isString(props.from) ? props.from : undefined}
      >
        <span className="sr-only">was </span>
        {props.from}
      </del>
      {O.match(O.fromUndefinedOr(props.state), {
        onNone: () => (
          <ins className="underline decoration-foreground/40 underline-offset-2">
            <span className="sr-only">now </span>
            {props.to}
          </ins>
        ),
        onSome: ChangeState.match({
          Applied: () => (
            <ins className="inline-flex items-center gap-1 no-underline">
              <span className="sr-only">now </span>
              {props.to}
              <CheckIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              {mark}
            </ins>
          ),
          Proposed: () => chip(ChangeState.Enum.Proposed),
          Accepted: () => chip(ChangeState.Enum.Accepted)
        })
      })}
      {props.source === undefined || props.state !== undefined ? null : (
        <span className="text-xs text-muted-foreground">{sourceWordsFor(O.fromUndefinedOr(props.source)).tag}</span>
      )}
    </span>
  )
}
