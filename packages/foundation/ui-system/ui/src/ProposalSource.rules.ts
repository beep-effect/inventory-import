/**
 * Who is behind a proposed value, in words the person reads. The one thing a reader must not break: nothing here says
 * "model" unless the caller said a model made the suggestion. A suggestion whose source the caller did not name is
 * called a suggestion, never a guess by anyone in particular.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { confidenceInSentence, confidenceWords, known, unknownSource } from "./ProposalSource.data.ts"
import { Confidence } from "./values/Confidence.value.ts"
import type { ProposalAttribution } from "./values/ProposalAttribution.value.ts"
import { ProposalSource } from "./values/ProposalSource.value.ts"
import type { SourceWords } from "./values/SourceWords.value.ts"

/** What the words below read of an attribution: its source and its confidence, from any value that has both. */
type Attributed = Pick<ProposalAttribution, "by" | "confidence">

/**
 * Words for an explicitly known or unknown source.
 *
 * @category getters
 */
export const sourceWordsFor = (source: O.Option<ProposalSource>): SourceWords =>
  O.match(source, { onNone: () => unknownSource, onSome: (source) => known[source] })

/**
 * Source and confidence on the Why card; without confidence, the source alone.
 *
 * @category formatting
 */
export const sourceAndConfidence = (fix: Attributed): string => {
  const who = sourceWordsFor(fix.by).tag
  return O.match(fix.confidence, {
    onNone: () => who,
    onSome: (confidence) => `${who} · ${confidenceWords[confidence]}`
  })
}

/**
 * The lead of a Why answer. A suggestion with no confidence recorded says none: the sentence never states a
 * confidence its source did not give.
 *
 * **Details**
 *
 * decision: 2026-11-26-missing-proposal-confidence
 *
 * @category formatting
 */
export const sourceLead = (fix: Attributed): string => {
  const suggestion = (who: string): string =>
    O.match(fix.confidence, {
      onNone: () => who,
      onSome: (confidence) => `${who}, ${confidenceInSentence[confidence]} confidence`
    })
  return O.match(fix.by, {
    onNone: () => suggestion("Suggestion"),
    onSome: ProposalSource.match({
      Rule: () => (O.exists(fix.confidence, Confidence.is.Low) ? "Rule, low confidence" : "Rule"),
      Person: () => "You",
      Model: () => suggestion("Model's suggestion")
    })
  })
}
