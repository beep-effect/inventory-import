/**
 * The five outcome words the screens count a review's rows by, as the import's spans and its metric say them: a
 * spelling of the review's own `ReviewOutcome`, never a second domain beside it. The one thing not to break: each
 * outcome keeps its word, since the spans' attributes and the metric's label are read by name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"

import { $I } from "../../internal/identity.ts"

/** The five words as they are written: one a row, and they add up to the file's rows. */
// literal-case: OpenTelemetry span attributes and metrics retain their published values.
const OutcomeWordText = LiteralKit(["ready", "needs_a_decision", "cannot_import", "left_out", "already_there"]).pipe(
  $I.annotate("OutcomeWordText", {
    description: "One of the five outcomes a review's row has, as the spans and the metric say it"
  })
)

/** The words of `OutcomeWordText`. */
type OutcomeWordText = typeof OutcomeWordText.Type

/**
 * The word an outcome is said by in a span and on the metric.
 *
 * @category converting
 */
export const outcomeWord: (outcome: ReviewOutcome) => OutcomeWordText = ReviewOutcome.match({
  Ready: (): OutcomeWordText => "ready",
  Decision: (): OutcomeWordText => "needs_a_decision",
  Cannot: (): OutcomeWordText => "cannot_import",
  Out: (): OutcomeWordText => "left_out",
  Already: (): OutcomeWordText => "already_there"
})

/**
 * A review's outcome, written as the word the spans and the metric say it by
 *
 * **Details**
 *
 * An outcome word read as the review's outcome, and an outcome written as its word.
 *
 * @see {@link OutcomeWord.Encoded} for the input alternatives including `"ready"` and `"needs_a_decision"`
 * @see {@link ReviewOutcome} for the decoded review outcome
 * @category models
 */
export const OutcomeWord = OutcomeWordText.pipe(
  S.decodeTo(ReviewOutcome, {
    decode: SchemaGetter.transform(
      OutcomeWordText.match({
        ready: (): ReviewOutcome => "Ready",
        needs_a_decision: (): ReviewOutcome => "Decision",
        cannot_import: (): ReviewOutcome => "Cannot",
        left_out: (): ReviewOutcome => "Out",
        already_there: (): ReviewOutcome => "Already"
      })
    ),
    encode: SchemaGetter.transform(outcomeWord)
  }),
  $I.annotate("OutcomeWord", {
    description: "A review's outcome, written as the word the spans and the metric say it by"
  })
)

export type OutcomeWord = typeof OutcomeWord.Type

export declare namespace OutcomeWord {
  /**
   * The `OutcomeWord` shape as it is encoded.
   *
   * @see {@link OutcomeWord} for the schema that distinguishes the cases including `"ready"` and `"needs_a_decision"`
   * @category models
   */
  export type Encoded = "ready" | "needs_a_decision" | "cannot_import" | "left_out" | "already_there"
}
