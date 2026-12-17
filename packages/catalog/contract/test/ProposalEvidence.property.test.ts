/**
 * The proposal facts and public proposal encode and decode through their schemas.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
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
      Proposal.decodeEffect(wire).pipe(
        Effect.flatMap(Proposal.encodeEffect),
        Effect.map((written) => expect(written).toEqual(wire))
      )
  )
})

it.effect("group keys keep punctuation and older values", () => {
  const codec = new TestSchema.Asserts(ProposalGroupKey)
  const group = ProposalGroup.cases
  const keys: ReadonlyArray<readonly [string, ProposalGroup]> = [
    ["name:form", group.Form.make({ field: "name" })],
    ["name:first:second:form", group.ValueForm.make({ field: "name", value: "first:second" })],
    ["sku:capitals", group.CapitalSku.make({})],
    ["category:first:second:near", group.NearCategory.make({ value: "first:second" })],
    ["quantityOnHand:thousands", group.Thousands.make({ field: "quantityOnHand" })],
    ["unitCost:decimal-comma", group.DecimalComma.make({})],
    ["firstReceivedOn:day-first", group.DayFirst.make({ field: "firstReceivedOn" })],
    ["firstReceivedOn:month-first", group.MonthFirst.make({ field: "firstReceivedOn" })],
    ["name:ask:first:second", group.Ask.make({ field: "name", text: "first:second" })],
    ["name:suggested:row-9", group.Suggested.make({ field: "name", row: "row-9" })],
    ["discontinued:ask:row-9", group.Discontinued.make({ row: "row-9" })],
    ["vendors:preferred:row-9", group.Preferred.make({ row: "row-9" })],
    ["category:ask:steel:near", group.NearCategory.make({ value: "ask:steel" })],
    ["name:ask:steel:form", group.Ask.make({ field: "name", text: "steel:form" })],
    ["name:suggested:steel:form", group.Suggested.make({ field: "name", row: "steel:form" })],
    ["vendors:preferred:steel:form", group.Preferred.make({ row: "steel:form" })],
    ["discontinued:ask:steel:form", group.Discontinued.make({ row: "steel:form" })],
    ["original", group.Legacy.make({ key: "original" })],
    ["unknown:form", group.Legacy.make({ key: "unknown:form" })],
    ["name:original", group.Legacy.make({ key: "name:original" })]
  ]
  return Effect.all(
    A.flatMap(keys, ([key, value]) => [
      codec.decoding().succeedEffect(key, value),
      codec.encoding().succeedEffect(value, key)
    ]),
    { discard: true, concurrency: 1 }
  )
})

it.effect(
  "reads the existing flat proposal flags as tagged cases",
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
    const withId = yield* Proposal.encodeEffect(
      Proposal.make({
        ...traits,
        reading: ProposalReading.cases.Suggested.make({ suggestionId: id, confidence: "Low" })
      })
    )
    expect(withId.suggestionId).toBe(id)
    expect(withId).not.toHaveProperty("score")
    const withoutId = yield* Proposal.encodeEffect(
      Proposal.make({ ...traits, reading: ProposalReading.cases.Question.make({}) })
    )
    expect(withoutId).not.toHaveProperty("suggestionId")

    const suggested = yield* Proposal.decodeEffect(withId)
    expect(suggested.score).toEqual(O.none())
    expect(suggested.reading).toEqual(ProposalReading.cases.Suggested.make({ suggestionId: id, confidence: "Low" }))
    const scored = yield* Proposal.decodeEffect({ ...withId, score: 0.83 })
    expect(scored.score).toEqual(O.some(0.83))
    expect(scored.reading).toEqual(suggested.reading)
    const scoredWire = yield* Proposal.encodeEffect(scored)
    expect(scoredWire).toEqual({ ...withId, score: 0.83 })

    const question = yield* Proposal.decodeEffect(withoutId)
    expect(question.reading).toEqual(ProposalReading.cases.Question.make({}))
    const form = yield* Proposal.decodeEffect({ ...withoutId, confidence: "High", lossless: true })
    expect(form.reading).toEqual(ProposalReading.cases.Form.make({}))
    const likely = yield* Proposal.decodeEffect({ ...withoutId, confidence: "Medium" })
    expect(likely.reading).toEqual(ProposalReading.cases.Likely.make({}))
    const legacy = { ...withId, lossless: true, alternatives: ["Pin"] }
    const decoded = yield* Proposal.decodeEffect(legacy)
    expect(ProposalReading.guards.Legacy(decoded.reading)).toBe(true)
    const encoded = yield* Proposal.encodeEffect(decoded)
    expect(encoded).toEqual(legacy)
  })
)
