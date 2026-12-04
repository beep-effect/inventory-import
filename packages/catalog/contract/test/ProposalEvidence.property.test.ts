/**
 * The proposal facts and public proposal encode and decode through their schemas.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Proposal, ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ProposalGroup, ProposalGroupKey } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

describe("proposal schemas", () => {
  const proposalEvidence = new TestSchema.Asserts(ProposalEvidence)
  it("ProposalEvidence generates valid values", () => proposalEvidence.arbitrary().verifyGeneration())
  it.effect("ProposalEvidence round-trips those values", () => proposalEvidence.verifyRoundTripEffect())
  const reading = new TestSchema.Asserts(ProposalReading)
  const group = new TestSchema.Asserts(ProposalGroup)
  it("proposal readings and groups generate valid cases", () => {
    reading.arbitrary().verifyGeneration()
    group.arbitrary().verifyGeneration()
  })
  it.effect("proposal readings round-trip their tagged cases", () => reading.verifyRoundTripEffect())
  it.effect("proposal groups round-trip their tagged cases", () => group.verifyRoundTripEffect())
  const proposal = new TestSchema.Asserts(Proposal)
  it("Proposal generates valid values", () => proposal.arbitrary().verifyGeneration())
  it("ProposalGroupKey generates valid groups", () =>
    new TestSchema.Asserts(ProposalGroupKey).arbitrary().verifyGeneration())
  it.effect.prop(
    "Proposal round-trips every existing wire field",
    [Proposal.pipe(S.toEncoded, Arbitrary.schema)],
    ([wire]) =>
      S.decodeEffect(Proposal)(wire).pipe(
        Effect.flatMap(S.encodeEffect(Proposal)),
        Effect.map((written) => expect(written).toEqual(wire))
      )
  )
})

it.effect("group keys keep punctuation and older values", () => {
  const codec = new TestSchema.Asserts(ProposalGroupKey)
  return Effect.all(
    [
      codec
        .decoding()
        .succeedEffect("name:ask:first:second", ProposalGroup.cases.Ask.make({ field: "name", text: "first:second" })),
      codec.decoding().succeedEffect("discontinued:ask:row-9", ProposalGroup.cases.Discontinued.make({ row: "row-9" })),
      codec.decoding().succeedEffect("vendors:preferred:row-9", ProposalGroup.cases.Preferred.make({ row: "row-9" })),
      codec
        .encoding()
        .succeedEffect(
          ProposalGroup.cases.ValueForm.make({ field: "name", value: "first:second" }),
          "name:first:second:form"
        ),
      codec.decoding().succeedEffect("original", ProposalGroup.cases.Legacy.make({ key: "original" }))
    ],
    { discard: true, concurrency: 1 }
  )
})

it.effect(
  "a proposal's suggestion id is optional on the wire",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const id = SuggestionId.make("00000000-0000-4000-8000-000000000003")
    const traits = {
      field: "name",
      kind: "Missing",
      to: "Bolt",
      by: "Model",
      group: ProposalGroup.cases.Legacy.make({ key: "suggested" }),
      basis: ProposalEvidence.cases.NameFirstWords.make({ row: 2, description: "Bolt 80mm" })
    } satisfies Pick<Proposal, "field" | "kind" | "to" | "by" | "group" | "basis">
    const withId = yield* S.encodeEffect(Proposal)(
      Proposal.make({
        ...traits,
        reading: ProposalReading.cases.Suggested.make({ suggestionId: id, confidence: "Low" })
      })
    )
    expect(withId.suggestionId).toBe(id)
    const withoutId = yield* S.encodeEffect(Proposal)(
      Proposal.make({ ...traits, reading: ProposalReading.cases.Question.make({}) })
    )
    expect(withoutId).not.toHaveProperty("suggestionId")
  })
)
