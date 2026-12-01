/**
 * Who is behind a proposed value, in words the person reads. The one thing a reader must not break: nothing here says
 * "model" unless the caller said a model made the suggestion. A suggestion whose source the caller did not name is
 * called a suggestion, never a guess by anyone in particular.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { confidenceWords, known, unknownSource } from "./ProposalSource.data.ts"
import type { ProposalAttribution } from "./values/ProposalAttribution.value.ts"
import type { ProposalSource } from "./values/ProposalSource.value.ts"
import type { SourceWords } from "./values/SourceWords.value.ts"

/** What the words below read of an attribution: its source and its confidence, from any value that has both. */
type Attributed = Pick<ProposalAttribution, "by" | "confidence">

/** Words for an explicitly known or unknown source. */
export const sourceWordsFor = (source: O.Option<ProposalSource>): SourceWords =>
  O.match(source, { onNone: () => unknownSource, onSome: (source) => known[source] })

/** Source and confidence on the Why card; without confidence, the source alone. */
export const sourceAndConfidence = (fix: Attributed): string => {
  const who = sourceWordsFor(fix.by).tag
  return O.match(fix.confidence, {
    onNone: () => who,
    onSome: (confidence) => `${who} · ${confidenceWords[confidence]}`
  })
}

/**
 * The lead of a Why answer. A suggestion with no confidence recorded says none: the sentence never states a
 * confidence its source did not give (Benjamin, 2026-11-26).
 */
export const sourceLead = (fix: Attributed): string => {
  if (O.contains(fix.by, "rule")) return O.contains(fix.confidence, "low") ? "Rule, low confidence" : "Rule"
  if (O.contains(fix.by, "person")) return "You"
  const who = O.contains(fix.by, "model") ? "Model's suggestion" : "Suggestion"
  return O.match(fix.confidence, {
    onNone: () => who,
    onSome: (confidence) => `${who}, ${confidence} confidence`
  })
}
