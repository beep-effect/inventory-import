/**
 * Rows waiting for an answer are grouped by the choice they need. After a refused import the first row takes focus.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { TriangleAlertIcon } from "lucide-react"
import type * as React from "react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { lineGroups, linesAskFor, linesDrawn, linesTitleFor } from "../Draft/LeftOver.rules.ts"
import type { LineGroup } from "../Draft/values/LineGroup.value.ts"
import { LinePick } from "../Draft/values/LinePick.value.ts"
import { liveReviewLinesOf } from "./LiveReview.atoms.ts"
import { importStoppedOf, reviewLinesOf } from "./ReviewDraft.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import { linesShownOf } from "./ReviewStep.atoms.ts"

/**
 * The rows that wait for the person, above the review, by what they ask (decided since by someone else or another tab,
 * otherwise in a closed tab of theirs, or not saved): every answer of a row said, and the person picks, row by row or
 * many at once. Nothing is sent, and nothing is imported, until they do; a press of Import says so and goes to the first
 * line. Only how many there are is read out as it changes.
 *
 * @category models
 */
export type ReviewLinesProps = {
  readonly id: ImportId
  readonly canDecide: boolean
  readonly modeled: boolean
  readonly waitingRef?: React.Ref<HTMLDivElement>
  readonly onGoToLine: (line: HTMLElement | null) => void
  readonly onSettle: (picks: ReadonlyArray<LinePick>) => void
}

/**
 * Show the review’s outstanding changes grouped by the request that produced them.
 *
 * @category constructors
 */
export function ReviewLines(props: ReviewLinesProps) {
  const narrow = useAtomValue(isNarrow)
  const lines = useAtomValue(props.modeled ? liveReviewLinesOf(props.id) : reviewLinesOf(props.id))
  const stopped = useAtomValue(importStoppedOf(props.id))
  const words = useAtomValue(readerWording)
  const say = words.say(reviewScreen)
  const groups = lineGroups({ lines, canDecide: props.canDecide, words })
  const title = linesTitleFor(words)(groups)
  if (!A.isReadonlyArrayNonEmpty(groups)) return null
  return (
    <Alert
      ref={props.waitingRef}
      tabIndex={-1}
      role="group"
      aria-label={say(ReviewScreen.cases.LinesLabel.make({}))}
      className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle role="status">{title}</AlertTitle>
      <AlertDescription>
        {stopped === 0 ? null : (
          <p key={stopped} className="text-foreground">
            {say(ReviewScreen.cases.ResolveFirst.make({ title }))}
          </p>
        )}
        <p>{linesAskFor(words)(groups)}</p>
        {A.map(groups, (group, at) => (
          <ReviewLinesGroup
            onGoToLine={props.onGoToLine}
            key={group.asked}
            id={props.id}
            group={group}
            stopped={at === 0 ? stopped : 0}
            onSettle={props.onSettle}
          />
        ))}
      </AlertDescription>
    </Alert>
  )
}

/**
 * The lines of one kind, the first few of them, with the presses that settle many.
 *
 * @category models
 */
export type ReviewLinesGroupProps = {
  readonly id: ImportId
  readonly group: LineGroup
  readonly stopped: number
  readonly onGoToLine: (line: HTMLElement | null) => void
  readonly onSettle: (picks: ReadonlyArray<LinePick>) => void
}

/**
 * Render one group of outstanding changes with controls to reveal more.
 *
 * @category constructors
 */
export function ReviewLinesGroup(props: ReviewLinesGroupProps) {
  const { group, stopped } = props
  const [drawn, draw] = useAtom(linesShownOf(`${props.id}:${group.asked}`))
  const words = useAtomValue(readerWording)
  const { more, shown } = linesDrawn({ lines: group.lines, drawn, words })
  return (
    <>
      {A.isReadonlyArrayEmpty(group.all) ? null : (
        <div className="flex flex-wrap gap-2 pt-1">
          {A.map(group.all, (all) => (
            <Button key={all.label} variant="outline" size="xs" onClick={() => props.onSettle(all.picks)}>
              {all.label}
            </Button>
          ))}
        </div>
      )}
      <ul className="flex flex-col gap-2 pt-1">
        {A.map(shown, (line, at) => (
          <li
            // Stopped here: the first line takes the focus at each press of Import, and the next one once it is settled.
            key={at === 0 && stopped > 0 ? `${line.rowId}:${stopped}` : line.rowId}
            {...(at === 0 && stopped > 0 ? { ref: props.onGoToLine } : {})}
            tabIndex={-1}
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <span className="min-w-0">{line.text}</span>
            <span className="flex flex-wrap gap-2">
              {A.map(line.actions, (action) => (
                <Button
                  key={action.label}
                  variant="outline"
                  size="xs"
                  onClick={() => props.onSettle([LinePick.make({ rowId: line.rowId, keep: action.keep })])}
                >
                  {action.label}
                </Button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {O.match(more, {
        onNone: () => null,
        onSome: (press) => (
          <Button variant="outline" size="xs" onClick={() => draw(press.drawn)}>
            {press.label}
          </Button>
        )
      })}
    </>
  )
}
