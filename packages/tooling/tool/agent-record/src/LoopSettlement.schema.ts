/**
 * A loop proposal's prediction and its own outcomes. Only the pull number, decision, measure,
 * date and outcome marks reach the report. A missing observation never becomes a negative.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Measure, loopPrediction } from "@beep/agent-record-model/LoopProposal"
import { CommitId, PullState } from "@beep/agent-record-model/Outcome"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const number = S.Int.check(S.isGreaterThan(0))

class LoopPull extends S.Opaque<LoopPull, { readonly brand: unique symbol }>()(
  S.Struct({
    number: number.pipe(S.annotateKey({ description: "Pull request number" })),
    state: PullState.pipe(S.annotateKey({ description: "Current forge disposition" })),
    body: S.String.pipe(S.annotateKey({ description: "Read only to recover the public prediction" })),
    baseRefName: S.String.pipe(S.annotateKey({ description: "Branch the pull request targets" })),
    mergedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Actual merge instant" }), S.OptionFromNullOr),
    mergeCommit: S.Struct({ oid: CommitId.pipe(S.annotateKey({ description: "Exact merge revision" })) }).pipe(
      S.annotateKey({ description: "Merge on the target branch" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("LoopPull", { description: "One labelled proposal returned by the forge" }))
) {}

class Prediction extends S.Opaque<Prediction, { readonly brand: unique symbol }>()(
  S.Struct({
    expects: Measure.pipe(S.annotateKey({ description: "Outcome rate the proposal expects to lower" })),
    day: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "First UTC day the proposal promises to check" }))
  }).pipe($I.annotate("Prediction", { description: "Dated expectation published in the proposal" }))
) {}

const forecast = (body: string): O.Option<Prediction> => {
  const lines = A.filter(Str.split(/\r?\n/)(body), Str.startsWith("Expects to lower "))
  if (lines.length !== 1) return O.none()
  const line = A.join(lines, "")
  const date = Str.match(/starting on (\d{4}-\d{2}-\d{2}), at least thirty days after merge\.$/)(line)
  const day = O.flatMap(date, (match) => A.get(match, 1))
  if (O.isNone(day)) return O.none()
  const parsed = S.decodeOption(S.DateTimeUtcFromString)(`${day.value}T00:00:00Z`)
  if (O.isNone(parsed) || DateTime.formatIsoDateUtc(parsed.value) !== day.value) return O.none()
  const measure = A.findFirst(
    Measure.literals,
    (value) => line === loopPrediction({ expects: value, settleBy: day.value })
  )
  return O.map(measure, (expects) => Prediction.make({ expects, day: parsed.value }))
}

const mark = (description: string) => S.Boolean.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey)
const status = LiteralKit(["Unmerged", "Invalid", "Waiting", "Unavailable", "Observed"])

/**
 * A proposal and its independent rework, revert and red-main observations
 *
 * @see {@link LoopSettlement.Encoded} for fields such as `number` and `state`
 * @category models
 */
export class LoopSettlement extends S.Opaque<LoopSettlement, { readonly brand: unique symbol }>()(
  S.Struct({
    number: number.pipe(S.annotateKey({ description: "Loop pull request number" })),
    state: PullState.pipe(S.annotateKey({ description: "Forge disposition" })),
    status: status.pipe(S.annotateKey({ description: "Whether the proposal could be judged" })),
    prediction: Prediction.pipe(
      S.annotateKey({ description: "The stated prediction, when recoverable" }),
      S.OptionFromOptionalKey
    ),
    due: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "Later of the stated day and thirty days after merge" }),
      S.OptionFromOptionalKey
    ),
    rework: mark("The thirty-day rework mark"),
    red: mark("Whether main's checks failed on this merge"),
    reverted: mark("Explicit revert on the pinned first-parent history")
  }).pipe(
    $I.annotate("LoopSettlement", {
      description: "A proposal and its independent rework, revert and red-main observations"
    })
  )
) {
  static readonly Pulls = S.Array(LoopPull).pipe(
    S.fromJsonString,
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
  static readonly schedule = (pull: LoopPull) => {
    const prediction = forecast(pull.body)
    const due = O.flatMap(prediction, ({ day }) =>
      O.map(pull.mergedAt, (merged) => DateTime.max(day, DateTime.addDuration(merged, Duration.days(30))))
    )
    return { prediction, due }
  }
  static readonly matchStatus = status.match
}

export declare namespace LoopSettlement {
  /**
   * A selected pull before its body is discarded.
   *
   * @category models
   */
  export type Pull = LoopPull
  /**
   * The observation without any body or session text.
   *
   * @see {@link LoopSettlement} for the schema that checks fields such as `number` and `state`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly state: PullState.Encoded
    readonly status: "Unmerged" | "Invalid" | "Waiting" | "Unavailable" | "Observed"
    readonly prediction?: { readonly expects: Measure.Encoded; readonly day: string }
    readonly due?: string
    readonly rework?: boolean
    readonly red?: boolean
    readonly reverted?: boolean
  }
}
