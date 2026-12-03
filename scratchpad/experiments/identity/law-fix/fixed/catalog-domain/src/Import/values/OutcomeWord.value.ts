/**
 * The five outcome words the screens count a review's rows by, as the import's spans and its metric say them: a
 * spelling of the review's own `ReviewOutcome` (goals/schema-and-unions, step 5, after order 4), never a second
 * domain beside it. The one thing not to break: each outcome keeps its word, since the spans' attributes and the
 * metric's label are read by name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"

import { $I } from "../../internal/identity.ts"

/** The five words as they are written: one a row, and they add up to the file's rows. */
const OutcomeWordText = LiteralKit([
  "ready",
  "needs_a_decision",
  "cannot_import",
  "left_out",
  "already_there"
]).pipe($I.annotate("OutcomeWord", {
  description: "One of the five outcomes a review's row has, as the spans and the metric say it"
}))

/** The words of `OutcomeWordText`. */
type OutcomeWordText = typeof OutcomeWordText.Type

/**
 * The word an outcome is said by in a span and on the metric.
 *
 * @category rules
 */
export const outcomeWord: (outcome: ReviewOutcome) => OutcomeWordText = ReviewOutcome.match({
  ready: (): OutcomeWordText => "ready",
  decision: (): OutcomeWordText => "needs_a_decision",
  cannot: (): OutcomeWordText => "cannot_import",
  out: (): OutcomeWordText => "left_out",
  already: (): OutcomeWordText => "already_there"
})

/**
 * An outcome word read as the review's outcome, and an outcome written as its word.
 *
 * @category schemas
 */
export const OutcomeWord = OutcomeWordText.pipe(
  S.decodeTo(ReviewOutcome, {
    decode: SchemaGetter.transform(
      OutcomeWordText.match({
        ready: (): ReviewOutcome => "ready",
        needs_a_decision: (): ReviewOutcome => "decision",
        cannot_import: (): ReviewOutcome => "cannot",
        left_out: (): ReviewOutcome => "out",
        already_there: (): ReviewOutcome => "already"
      })
    ),
    encode: SchemaGetter.transform(outcomeWord)
  }),
  $I.annotate("OutcomeWordFromText", {
    description: "A review's outcome, written as the word the spans and the metric say it by"
  })
)

/** The decoded value of `OutcomeWord`: the review's outcome. */
export type OutcomeWord = typeof OutcomeWord.Type

/** `OutcomeWord` on the wire. */
export declare namespace OutcomeWord {
  export type Encoded = "ready" | "needs_a_decision" | "cannot_import" | "left_out" | "already_there"
}
