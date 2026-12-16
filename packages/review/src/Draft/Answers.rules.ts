/**
 * A row's own answer, the one button (or set of buttons) that settles the problem the person can answer there, and
 * the caller's other answers on a row.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RowAction } from "../Region/ReviewRegion.rules.ts"
import type { Choice } from "../Region/values/Choice.value.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import { ProblemAnswer } from "../Region/values/ProblemAnswer.value.ts"
import { choicesOf, rowName, weakGuess } from "./DraftWords.rules.ts"
import { RowView, proposedMark } from "./values/RowView.value.ts"

// ---------------------------------------------------------------------------------------------------------------
// The person's actions. Each is one undo step.
// ---------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------
// A row's own answer: the one button (or set of buttons) that settles the problem the person can answer here, worked
// out once from the problem and the proposal in its cell. The table, the phone's card and the width of the actions
// column all draw from it, so the three can never disagree on which answer a row offers.
// ---------------------------------------------------------------------------------------------------------------

export type RowAnswer = Data.TaggedEnum<{
  readonly Pick: { readonly column: string; readonly choices: ReadonlyArray<Choice> }
  readonly Guess: { readonly column: string; readonly fix: Fix }
  readonly Choose: { readonly fix: Fix; readonly choices: ReadonlyArray<string> }
  readonly Accept: { readonly fix: Fix }
  readonly Type: { readonly column: string }
  readonly None: {}
}>
/**
 * Builds and tells apart a row's own answers.
 *
 * **Details**
 *
 * A row's own answer. `Pick`: a pick with no default, equal buttons for the caller's choices. `Guess`: a model's
 * guess its guard rated low, so the row asks for a typed value and offers the guess beside the box. `Choose`: a
 * proposal with alternatives, one button per value. `Accept`: a proposal taken in one press. `Type`: a value to type.
 * `None`: nothing on this screen. Made and read in memory only, so a `Data.TaggedEnum` (SF-6); branch with
 * `RowAnswer.$match`.
 *
 * @category constructors
 */
export const RowAnswer = Data.taggedEnum<RowAnswer>()

/**
 * The answer a row offers for `problem`: the caller's pick first, then a weak guess (typed, with the guess beside the
 * box), a proposal with alternatives, a proposal alone, and a value to type into the problem's cell.
 *
 * @category getters
 */
export const answerOf: {
  /**
   * Data-last. Leaving a problem with no actionable cell unanswered.
   *
   * **Example** (Leaving a problem with no actionable cell unanswered)
   *
   * ```ts
   * import { answerOf } from "@inventory/review/Draft/Answers.rules"
   * import { type RowView } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   * import { Problem } from "@inventory/review/Region/values/Problem.value"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * const issue = Problem.make({ kind: "other" })
   * answerOf(view)(issue)._tag // => "None"
   * ```
   */
  (view: RowView): (problem: Problem) => RowAnswer
  /**
   * Data-first. Offering a typed correction for the named cell.
   *
   * **Example** (Offering a typed correction for the named cell)
   *
   * ```ts
   * import { answerOf } from "@inventory/review/Draft/Answers.rules"
   * import { type RowView } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   * import { Problem } from "@inventory/review/Region/values/Problem.value"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * const issue = Problem.make({ kind: "missing", answer: { kind: "Type", column: "sku" } })
   * answerOf(issue, view)._tag // => "Type"
   * ```
   */
  (problem: Problem, view: RowView): RowAnswer
} = dual(2, (problem: Problem, view: RowView): RowAnswer => {
  if (ProblemAnswer.guards.Pick(problem.answer))
    return RowAnswer.Pick({ column: problem.answer.column, choices: problem.answer.choices })
  const subject = Problem.columnOf(problem)
  // The proposal in the problem's own cell: a row whose problem names no cell has none to offer.
  const proposed = O.map(proposedMark(view, subject), (mark) => mark.fix)
  if (O.isSome(subject) && O.isSome(proposed) && weakGuess(proposed.value))
    return RowAnswer.Guess({ column: subject.value, fix: proposed.value })
  if (O.isSome(proposed))
    return O.match(choicesOf(proposed.value), {
      onNone: () => RowAnswer.Accept({ fix: proposed.value }),
      onSome: (choices) => RowAnswer.Choose({ fix: proposed.value, choices })
    })
  return O.match(subject, {
    onNone: () => RowAnswer.None(),
    onSome: (column) => RowAnswer.Type({ column })
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Picks with no default, group words, and the caller's own answer on a row
// ---------------------------------------------------------------------------------------------------------------

export type OtherAnswer = Data.TaggedEnum<{
  /** Type a value instead of taking the proposal. */
  readonly Type: {}
  readonly LeaveOut: { readonly label: string }
  /** The caller's own answer for the row (`rowAction`). */
  readonly Extra: { readonly label: string }
}>
/**
 * Builds and tells apart the entries of "Other answers".
 *
 * **Details**
 *
 * One entry of "Other answers": typing a value, leaving the row out, or the caller's own answer.
 *
 * @category constructors
 */
export const OtherAnswer = Data.taggedEnum<OtherAnswer>()

/**
 * What "Other answers" holds on a row that needs the person when the caller has an answer of its own for it
 * (`rowAction`): typing a value when the row's own answer is a proposal (typing is the row's own answer when there is
 * none, and a pick has none), leaving the row out, then the caller's answer, each in full. Undefined when the caller
 * has none for this row: the row then shows "Leave out" as any row does.
 *
 * @category getters
 */
export function otherAnswers(input: {
  readonly view: RowView
  readonly extra: O.Option<RowAction>
}): O.Option<ReadonlyArray<OtherAnswer>> {
  const { view, extra } = input
  if (!RowView.guards.Needs(view) || O.isNone(extra)) return O.none()
  const typing =
    !ProblemAnswer.guards.Pick(view.problem.answer) && O.isSome(proposedMark(view, Problem.columnOf(view.problem)))
  return O.some([
    ...(typing ? [OtherAnswer.Type()] : []),
    OtherAnswer.LeaveOut({ label: `Leave row ${rowName(view.row)} out` }),
    OtherAnswer.Extra({ label: extra.value.label })
  ])
}
