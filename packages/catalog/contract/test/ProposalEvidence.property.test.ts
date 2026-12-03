/**
 * The proposal facts and public proposal encode and decode through their schemas.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Proposal } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

describe("proposal schemas", () => {
  const proposalEvidence = new TestSchema.Asserts(ProposalEvidence)
  it("ProposalEvidence generates valid values", () => proposalEvidence.arbitrary().verifyGeneration())
  it.effect("ProposalEvidence round-trips those values", () => proposalEvidence.verifyRoundTripEffect())
  const proposal = new TestSchema.Asserts(Proposal)
  it("Proposal generates valid values", () => proposal.arbitrary().verifyGeneration())
  it.effect("Proposal round-trips those values", () => proposal.verifyRoundTripEffect())
})

it.effect(
  "a proposal's suggestion id is optional on the wire",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const id = SuggestionId.make("00000000-0000-4000-8000-000000000003")
    const traits = {
      field: "name",
      kind: "missing",
      to: "Bolt",
      by: "model",
      confidence: "low",
      lossless: false,
      group: "suggested",
      basis: ProposalEvidence.cases.NameFirstWords.make({ row: 2, description: "Bolt 80mm" })
    } satisfies Pick<Proposal, "field" | "kind" | "to" | "by" | "confidence" | "lossless" | "group" | "basis">
    const withId = yield* S.encodeEffect(Proposal)(Proposal.make({ ...traits, suggestionId: O.some(id) }))
    expect(withId.suggestionId).toBe(id)
    const withoutId = yield* S.encodeEffect(Proposal)(Proposal.make({ ...traits, suggestionId: O.none() }))
    expect(withoutId).not.toHaveProperty("suggestionId")
  })
)
