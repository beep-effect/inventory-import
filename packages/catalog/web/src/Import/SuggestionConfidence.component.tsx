/**
 * The guard's confidence and the reader's wording for an optional model score.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { confidenceWords } from "@inventory/ui/ProposalSource.data"
import { StatusPill } from "@inventory/ui/StatusPill.component"

/**
 * What `SuggestionConfidence` takes: the guard's word and the score's words, when the suggestion was scored.
 *
 * @category models
 */
export interface SuggestionConfidenceProps {
  readonly confidence: Confidence
  readonly scoreLabel: O.Option<string>
}

/**
 * Show the guard's word with its status treatment and the score beside it.
 *
 * **Details**
 *
 * Use the same confidence words as the review region's proposal attribution.
 *
 * @see {@link confidenceWords} for the guard's visible words
 * @category constructors
 */
export function SuggestionConfidence(props: SuggestionConfidenceProps) {
  return (
    <span className="inline-flex items-center">
      <StatusPill tone={Confidence.is.Low(props.confidence) ? "Warning" : "Outline"}>
        {confidenceWords[props.confidence]}
      </StatusPill>
      {O.match(props.scoreLabel, {
        onNone: () => null,
        onSome: (label) => <span className="whitespace-pre text-muted-foreground">{` · ${label}`}</span>
      })}
    </span>
  )
}
