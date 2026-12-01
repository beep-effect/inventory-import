/**
 * The words for each source of a proposal and for each confidence. The one thing a reader must not break: nothing here
 * says "model" unless the caller said a model made the suggestion. A suggestion whose source the caller did not name is
 * called a suggestion, never a guess by anyone in particular.
 *
 * @packageDocumentation
 */

import type { Confidence } from "./values/Confidence.value.ts"
import type { ProposalSource } from "./values/ProposalSource.value.ts"
import { SourceWords } from "./values/SourceWords.value.ts"

/** The words for each source the caller can name. */
export const known: Readonly<Record<ProposalSource, SourceWords>> = {
  rule: SourceWords.make({
    tag: "Rule",
    hidden: "read by a rule",
    tip: "Read by a fixed rule from the file. Check it before you accept"
  }),
  model: SourceWords.make({
    tag: "Model",
    hidden: "suggested by the model",
    tip: "Suggested by the model, not by a fixed rule"
  }),
  person: SourceWords.make({ tag: "You", hidden: "typed or chosen by you", tip: "Typed or chosen by you" })
}

/** The words when the caller did not say who made the suggestion: true whoever it was. */
export const unknownSource: SourceWords = SourceWords.make({
  tag: "Suggested",
  hidden: "a suggestion",
  tip: "A suggestion. Check it before you accept"
})

/** Each confidence a source can give, as the Why card says it. */
export const confidenceWords: Readonly<Record<Confidence, string>> = { high: "High", medium: "Medium", low: "Low" }
