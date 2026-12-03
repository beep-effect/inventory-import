/**
 * The facts in a successful suggestion response, before they are rendered for the reader.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { englishSuggestionAnswer, englishSuggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"

describe("suggestion response cases", () => {
  const suggestionAnswer = new TestSchema.Asserts(SuggestionAnswer)
  it("SuggestionAnswer generates valid values", () => suggestionAnswer.arbitrary().verifyGeneration())
  it.effect("SuggestionAnswer round-trips those values", () => suggestionAnswer.verifyRoundTripEffect())
  const suggestionFallback = new TestSchema.Asserts(SuggestionFallback)
  it("SuggestionFallback generates valid values", () => suggestionFallback.arbitrary().verifyGeneration())
  it.effect("SuggestionFallback round-trips those values", () => suggestionFallback.verifyRoundTripEffect())
  const suggestionLine = new TestSchema.Asserts(SuggestionLine)
  it("SuggestionLine generates valid values", () => suggestionLine.arbitrary().verifyGeneration())
  it.effect("SuggestionLine round-trips those values", () => suggestionLine.verifyRoundTripEffect())
})

it("reads the usage limit and counted summary without separators", () => {
  const cause = SuggestionFallback.cases.CountedAllowanceUsed.make({ count: 1000 })
  const answer = SuggestionAnswer.cases.Rules.make({ cause })
  expect(englishSuggestionAnswer(answer)).toBe(
    "Answered by the fixed rules, not a model: The day's 1000 AI calls are used, so the rules answered."
  )
  expect(englishSuggestionLine(SuggestionLine.cases.Refused.make({ count: 1001 }))).toBe(
    "Turned down 1001 suggestions that did not pass the checks"
  )
})
