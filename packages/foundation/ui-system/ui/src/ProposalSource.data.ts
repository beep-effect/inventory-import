/**
 * The words for each source of a proposal and for each confidence. The one thing a reader must not break: nothing here
 * says "model" unless the caller said a model made the suggestion. A suggestion whose source the caller did not name is
 * called a suggestion, never a guess by anyone in particular.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { Confidence } from "./values/Confidence.value.ts"
import type { ProposalSource } from "./values/ProposalSource.value.ts"
import { SourceWords } from "./values/SourceWords.value.ts"

/**
 * The words for each source the caller can name.
 *
 * @category constants
 */
export const known: R.ReadonlyRecord<ProposalSource, SourceWords> = {
  Rule: SourceWords.make({
    tag: "Rule",
    hidden: "read by a rule",
    tip: "Read by a fixed rule from the file. Check it before you accept"
  }),
  Model: SourceWords.make({
    tag: "Model",
    hidden: "suggested by the model",
    tip: "Suggested by the model, not by a fixed rule"
  }),
  Person: SourceWords.make({ tag: "You", hidden: "typed or chosen by you", tip: "Typed or chosen by you" })
}

/**
 * The words when the caller did not say who made the suggestion: true whoever it was.
 *
 * @category constants
 */
export const unknownSource: SourceWords = SourceWords.make({
  tag: "Suggested",
  hidden: "a suggestion",
  tip: "A suggestion. Check it before you accept"
})

/**
 * Each confidence a source can give, as the Why card says it.
 *
 * @category constants
 */
export const confidenceWords: R.ReadonlyRecord<Confidence, string> = { High: "High", Medium: "Medium", Low: "Low" }

/**
 * Each confidence as a sentence reads it, after the source ("Model's suggestion, medium confidence").
 *
 * @category constants
 */
export const confidenceInSentence: R.ReadonlyRecord<Confidence, string> = { High: "high", Medium: "medium", Low: "low" }
