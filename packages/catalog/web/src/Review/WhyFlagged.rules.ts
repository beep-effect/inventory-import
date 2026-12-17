/**
 * How a proposed change is explained beside a flagged row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { proposalEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { proposalTraits } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import type { Proposal } from "@inventory/catalog-domain/Review/Review.rules"

import { suggestionScoreLabel } from "../Import/SuggestionScore.rules.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * Describe a proposed change and its confidence in the reader’s language.
 *
 * **Details**
 *
 * A scored change supplies its confidence and score separately so they can be displayed together.
 *
 * @see {@link suggestionScoreLabel} for the score wording
 * @category formatting
 */
export const readerProposalPresentation = (words: WordsShape) => (proposal: Proposal) => {
  const { alternatives, confidence, labels } = proposalTraits(proposal.reading)
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  const who = say(SuggestionByKind.is.Model(proposal.by) ? c.Model.make({}) : c.Rule.make({}))
  const values = A.map(A.prepend(alternatives, proposal.to), (value, at) => {
    const label = O.match(A.get(labels, at), { onNone: () => value, onSome: words.say(proposalEvidence) })
    return Str.isEmpty(label) ? say(c.Empty.make({})) : label
  })
  const [value, ...rest] = values
  const scoreLabel = suggestionScoreLabel(words)(proposal)
  const sentence = Confidence.match(confidence, {
    Low: () =>
      say(c.Asks.make({ who, values: A.reduce(rest, value, (left, right) => say(c.Or.make({ left, right }))) })),
    High: () => say(O.isSome(scoreLabel) ? c.ProposesScored.make({ who, value }) : c.ProposesHigh.make({ who, value })),
    Medium: () =>
      say(O.isSome(scoreLabel) ? c.ProposesScored.make({ who, value }) : c.ProposesMedium.make({ who, value }))
  })
  return { confidence, scoreLabel, sentence } as const
}

/**
 * Explain a proposed change in the reader's language.
 *
 * **Details**
 *
 * The presentation supplies confidence separately when the suggestion has a score.
 *
 * @see {@link readerProposalPresentation} for the confidence and score
 * @category formatting
 */
export const readerProposalSentence =
  (words: WordsShape) =>
  (proposal: Proposal): string =>
    readerProposalPresentation(words)(proposal).sentence

/**
 * Explain a proposed change using English wording.
 *
 * **Details**
 *
 * The score is available from the presentation for callers that render it beside confidence.
 *
 * @see {@link readerProposalPresentation} for the confidence and score
 * @category formatting
 */
export const proposalSentence = readerProposalSentence(English.words)
