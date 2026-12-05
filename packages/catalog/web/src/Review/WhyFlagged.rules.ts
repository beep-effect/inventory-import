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
import { proposalTraits } from "@inventory/catalog-contract/Import/values/Proposal.value"
import type { Proposal } from "@inventory/catalog-domain/Review/Review.rules"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * Describe the evidence for a proposed change in the reader’s language.
 *
 * @category formatting
 */
export const readerProposalSentence =
  (words: WordsShape) =>
  (proposal: Proposal): string => {
    const { alternatives, confidence, labels } = proposalTraits(proposal.reading)
    const say = words.say(reviewScreen)
    const c = ReviewScreen.cases
    const who = say(proposal.by === "Model" ? c.Model.make({}) : c.Rule.make({}))
    const values = A.map(A.prepend(alternatives, proposal.to), (value, at) => {
      const label = O.match(A.get(labels, at), { onNone: () => value, onSome: words.say(proposalEvidence) })
      return Str.isEmpty(label) ? say(c.Empty.make({})) : label
    })
    const [value, ...rest] = values
    if (confidence === "Low")
      return say(c.Asks.make({ who, values: A.reduce(rest, value, (left, right) => say(c.Or.make({ left, right }))) }))
    return say(confidence === "High" ? c.ProposesHigh.make({ who, value }) : c.ProposesMedium.make({ who, value }))
  }

/**
 * Explain a proposed change using English wording.
 *
 * @category formatting
 */
export const proposalSentence = readerProposalSentence(English.words)
