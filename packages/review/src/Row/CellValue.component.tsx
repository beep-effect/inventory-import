/**
 * A value with its change, or the plain value.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ArrowRightIcon, CheckIcon } from "lucide-react"
import * as React from "react"

import { ProposedValueChip } from "@inventory/ui/ProposedValue.component"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

import { choicesOf } from "../Draft/DraftWords.rules.ts"
import { spellingOf } from "../Draft/Groups.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import { CellMark, isTypedMark, markSourceOf } from "../Draft/values/CellMark.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import { longValue } from "./CellValue.data.ts"
import { CutText } from "./CutText.component.tsx"
import { FixMark } from "./FixMark.component.tsx"

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkApplied = CellMark.guards.Applied
const isCellMarkProposed = CellMark.guards.Proposed

/**
 * What `CellValue` is given.
 *
 * @category models
 */
export type CellValueProps = {
  readonly value: string
  readonly mark: O.Option<CellMark>
  /** How the column shows a value (`ReviewColumn.display`): money as the app shows it. */
  readonly display?: ((value: string) => string) | undefined
  readonly accepted?: boolean
  readonly empty?: React.ReactNode
  /** The row sits under a group heading that already says what its empty cell becomes ("empty → Foot"). */
  readonly stated?: boolean
}

/**
 * Whether a value only loses the spaces around it and is too long to be shown twice: it then stands alone, with the
 * change in its hover.
 */
const isAlone = (mark: { readonly from: string; readonly to: string }): boolean =>
  Str.isNonEmpty(mark.from) && ReviewText.comparison(mark.from) === mark.to && mark.to.length > longValue

/**
 * Nothing to strike through that a person could see: an empty cell under a heading that says "empty", or a long value
 * that only loses the spaces around it. A short value that loses its spaces is shown in quotation marks beside the new
 * one (“Foot ” → Foot), so the change can be seen.
 */
const standsAlone = (cell: { readonly from: string; readonly to: string; readonly stated: boolean }): boolean =>
  (Str.isEmpty(cell.from) && cell.stated) || isAlone(cell)

/** A proposed change with choices to pick from: a question, not a change. */
const questionOf = (mark: CellMark): O.Option<CellMark.Proposed> =>
  isCellMarkProposed(mark) && O.isSome(choicesOf(mark.fix)) ? O.some(mark) : O.none()

/** What `CellValueQuestion` draws: a proposed mark, its values as the column shows them. */
type CellValueQuestionProps = { readonly mark: CellMark.Proposed }

/** A question, marked with who asks it: a sparkle only when the caller says a model made it. */
function CellValueQuestion(props: CellValueQuestionProps) {
  const say = useControls()
  const { mark } = props
  return (
    <span className="inline-flex items-center gap-1.5">
      {Str.isEmpty(mark.from) ? say(RegionControl.cases.EmptyValue.make({})) : mark.from}
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <FixMark by={mark.by} />
        {mark.to}?
      </span>
    </span>
  )
}

/** What `CellValueTyped` draws: the value typed into an empty cell. */
type CellValueTypedProps = { readonly to: string }

/** A value typed into an empty cell has nothing to strike through: the value and a check say it changed. */
function CellValueTyped(props: CellValueTypedProps) {
  const say = useControls()
  return (
    <span className="inline-flex items-center gap-1">
      {props.to}
      <CheckIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
      <span className="sr-only">{` (${say(RegionControl.cases.WasEmpty.make({}))})`}</span>
    </span>
  )
}

/** What `CellValueAlone` draws: a proposed mark, its values as the column shows them. */
type CellValueAloneProps = { readonly mark: CellMark.Proposed }

/** The proposed value standing alone, with what changed in its hover: spaces trimmed, or an empty cell filled. */
function CellValueAlone(props: CellValueAloneProps) {
  const say = useControls()
  const c = RegionControl.cases
  const { mark } = props
  const alone = isAlone(mark)
  return (
    <Tooltip type="description">
      {/* The insertion mark wraps the trigger, which owns no type style: the underline comes off here. */}
      <ins className="inline-flex max-w-full min-w-0 no-underline">
        <TooltipTrigger render={<span className="inline-flex max-w-full min-w-0" />}>
          <span className="sr-only">{`${say(alone ? c.SpacesProposed.make({}) : c.EmptyProposed.make({}))} `}</span>
          <ProposedValueChip>
            {mark.to}
            <FixMark by={mark.by} />
          </ProposedValueChip>
        </TooltipTrigger>
      </ins>
      <TooltipContent>
        {alone ? say(c.SpacesTrimmed.make({ value: spellingOf(mark.from) })) : say(c.WasEmpty.make({}))}
      </TooltipContent>
    </Tooltip>
  )
}

/** What `CellValueChange` draws: the mark as the column shows it, the mark as recorded, and whether it was accepted. */
type CellValueChangeProps = { readonly mark: CellMark; readonly raw: CellMark; readonly accepted: boolean }

/**
 * The file's value struck through and the value that would be imported beside it, as real `<del>` and `<ins>` with
 * hidden "was" and "now". Short of room the old value is the part that is cut; its whole spelling is then one hover or
 * tap away in a hover card, never in a native title.
 */
function CellValueChange(props: CellValueChangeProps) {
  const say = useControls()
  const c = RegionControl.cases
  const { mark, raw } = props
  const state = isCellMarkApplied(mark) ? (props.accepted && !isTypedMark(raw) ? "Accepted" : "Applied") : "Proposed"
  const source = O.match(markSourceOf(raw), { onNone: () => null, onSome: (by) => <FixMark by={by} /> })
  return (
    <span className="inline-flex max-w-full min-w-0 flex-nowrap items-center gap-x-1.5">
      <del className="min-w-0 text-muted-foreground decoration-muted-foreground/70">
        <CutText text={spellingOf(mark.from)}>
          <span className="sr-only">{`${say(c.Was.make({}))} `}</span>
          {spellingOf(mark.from)}
        </CutText>
      </del>
      {state === "Applied" ? (
        <ins className="inline-flex items-center gap-1 no-underline">
          <span className="sr-only">{`${say(c.Now.make({}))} `}</span>
          {mark.to}
          <CheckIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          {source}
        </ins>
      ) : (
        <>
          <ArrowRightIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          <ins className="shrink-0 no-underline">
            <span className="sr-only">
              {say(state === "Accepted" ? c.AcceptedValue.make({}) : c.ProposedValue.make({}))}{" "}
            </span>
            <ProposedValueChip state={state}>
              {mark.to}
              {source}
            </ProposedValueChip>
          </ins>
        </>
      )}
    </span>
  )
}

/**
 * A value with its change, or the plain value. A `low` reading is shown as a question, not as a change.
 *
 * @category constructors
 */
export function CellValue(props: CellValueProps) {
  const { empty = null, display = identity } = props
  const shown = (text: string): string => (Str.isEmpty(text) ? text : display(text))
  return O.match(props.mark, {
    onNone: () => (Str.isEmpty(props.value) ? empty : <>{shown(props.value)}</>),
    onSome: (raw) => {
      const mark = { ...raw, from: shown(raw.from), to: shown(raw.to) }
      if (mark.from === mark.to) return <>{mark.to}</>
      const question = questionOf(mark)
      if (O.isSome(question)) return <CellValueQuestion mark={question.value} />
      if (Str.isEmpty(mark.from) && isCellMarkApplied(mark)) return <CellValueTyped to={mark.to} />
      if (isCellMarkProposed(mark) && standsAlone({ from: mark.from, to: mark.to, stated: props.stated === true })) {
        return <CellValueAlone mark={mark} />
      }
      return <CellValueChange mark={mark} raw={raw} accepted={props.accepted === true} />
    }
  })
}
