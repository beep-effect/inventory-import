/**
 * How a proposed change is explained beside a flagged row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { englishEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import type { Proposal } from "@inventory/catalog-domain/Review/Review.rules"

const confidenceCaption = { High: "high", Medium: "medium", Low: "low" } as const

export const proposalSentence = (proposal: Proposal): string => {
  const who = proposal.by === "Model" ? "The model" : "A rule"
  const values = A.map(A.prepend(proposal.alternatives, proposal.to), (value, at) =>
    O.match(A.get(proposal.labels, at), { onNone: () => value, onSome: englishEvidence })
  )
  return proposal.confidence === "Low"
    ? `${who} asks: ${A.join(
        A.map(values, (value) => (Str.isEmpty(value) ? "empty" : value)),
        " or "
      )}?`
    : `${who} proposes ${O.exists(A.head(values), Str.isEmpty) ? "empty" : values[0]} (${confidenceCaption[proposal.confidence]} confidence).`
}
