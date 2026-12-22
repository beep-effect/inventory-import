/**
 * "Suggest what the rules cannot" on items_messy.csv: the guard turns down what the file does not support, a stored
 * suggestion never applies itself, with no model the rules answer and say so, and a model's answer is rated by the
 * guard, never by the model.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"

import { RuntimeContext } from "alchemy/RuntimeContext"

import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { englishSuggestionAnswer, englishSuggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { storedSuggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionBy, suggestedByModel } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import type { SuggestSource } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { ProposedSuggestion, digest, guard } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import type { Proposed } from "@inventory/catalog-domain/Suggestion/Suggestions.handler"
import { proposeWith } from "@inventory/catalog-domain/Suggestion/Suggestions.handler"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { SuggesterOpenRouter } from "@inventory/catalog-host/Suggester"
import { uncountedSentence, usedUpWords } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

import messy from "../../public/samples/items_messy.csv?raw"
import { stage } from "./support/files.ts"

const sourceOf: {
  (
    flags: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>
  ): (suggestions: ReadonlyArray<Suggestion>) => Effect.Effect<SuggestSource>
  (
    suggestions: ReadonlyArray<Suggestion>,
    flags: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>
  ): Effect.Effect<SuggestSource>
} = dual(
  2,
  (
    suggestions: ReadonlyArray<Suggestion>,
    flags: R.ReadonlyRecord<string, RowDecisionFlags.Encoded>
  ): Effect.Effect<SuggestSource> =>
    Effect.map(stage(new File([messy], "items_messy.csv")), (table): SuggestSource => ({
      table,
      review: review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions: R.map(flags, RowDecision.fromFlags),
        storedItems: [],
        suggestions
      }),
      suggestions
    }))
)

const rowOf: {
  (rowNumber: number): (source: SuggestSource) => ReviewedRow
  (source: SuggestSource, rowNumber: number): ReviewedRow
} = dual(2, (source: SuggestSource, rowNumber: number): ReviewedRow => {
  const valueOption = A.findFirst(source.review.rows, (row) => row.rowNumber === rowNumber)
  assertTrue(O.isSome(valueOption), "expected value to be present")
  const value = valueOption.value
  return value
})

describe("the guard", () => {
  it.effect(
    "turns down a category outside the five, a name over 120 characters and a row nobody asked about",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const source = yield* sourceOf([], {})
      // Rows 7 and 83 have no name and a description; row 142 has neither, so nothing is asked about it.
      expect(A.map(digest(source).rowsWithoutName, (row) => row.rowNumber)).toEqual([7, 83])
      expect(A.map(digest(source).rowsWithoutCategory, (row) => row.rowNumber)).toEqual([40, 116])
      const checked = guard({
        source,
        by: suggestedByModel("scripted/model"),
        answer: SuggestAnswer.make({
          names: [
            {
              rowNumber: 7,
              name: A.join(
                A.makeBy(41, () => "Nylon"),
                " "
              )
            },
            { rowNumber: 83, name: "Copper Plate 1/4in" },
            { rowNumber: 142, name: "Steel Tube" },
            { rowNumber: 2, name: "Another Name" }
          ],
          categories: [
            { rowNumber: 40, category: "widgets" },
            { rowNumber: 116, category: "Packaging" }
          ],
          columns: [{ field: "sku", heading: "Internal Notes" }]
        })
      })
      expect(
        A.map(checked.suggestions, (s) =>
          ProposedSuggestion.guards.Column(s) ? [] : [s.rowNumber, s.kind, s.to, s.by.kind]
        )
      ).toEqual([
        [83, "Name", "Copper Plate 1/4in", "Model"],
        [116, "Category", "Packaging", "Model"]
      ])
      expect(A.map(checked.refused, (refused) => refused.why)).toEqual([
        "It is 245 characters long. A name has at most 120.",
        "It is not a row with an empty name and a description.",
        "It is not a row with an empty name and a description.",
        "It is not one of the 5 categories.",
        "That field already has a column, or is not a field."
      ])
      // The guard rates: never high, and the evidence is the file's own description.
      expect(A.every(checked.suggestions, (s) => s.confidence === "Medium" || s.confidence === "Low")).toBe(true)
      const first = checked.suggestions[0]
      assertDefined(first)
      expect(first.basis).toMatchObject({ description: "Copper plate 1/4in for general use." })
    })
  )
})

describe("a stored suggestion", () => {
  it.effect(
    "never applies itself: the row stays Cannot import until the person accepts it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const blank = yield* sourceOf([], {})
      const made = guard({
        source: blank,
        by: suggestedByModel("scripted/model"),
        answer: SuggestAnswer.make({ names: [{ rowNumber: 7, name: "Nylon Coil" }], categories: [], columns: [] })
      }).suggestions
      const stored = A.map(made, (suggestion, index): Suggestion =>
        storedSuggestion({ id: SuggestionId.make(`00000000-0000-4000-8000-00000000000${index}`), made: suggestion })
      )
      const waiting = yield* sourceOf(stored, {})
      const row = rowOf(waiting, 7)
      expect([row.outcome, row.values.name, row.item, row.changes]).toEqual(["Cannot", "", O.none(), []])
      const proposalOption = O.flatMap(A.head(row.problems), (problem) => problem.proposal)
      assertTrue(O.isSome(proposalOption), "expected proposal to be present")
      const proposal = proposalOption.value
      expect(proposal).toMatchObject({ to: "Nylon Coil", by: "Model" })
      expect(ProposalReading.guards.Suggested(proposal.reading)).toBe(true)
      // The counts are the ones the file had before anything was suggested.
      expect(waiting.review.counts).toEqual(blank.review.counts)
      const accepted = yield* sourceOf(stored, { "row-7": { accepted: ["name"] } })
      const taken = rowOf(accepted, 7)
      const takenItemOption = taken.item
      assertTrue(O.isSome(takenItemOption), "expected takenItem to be present")
      const takenItem = takenItemOption.value
      expect([taken.status, takenItem.name]).toEqual(["Ready", "Nylon Coil"])
      expect(taken.changes).toMatchObject([
        { how: "AcceptedProposal", field: "name", to: "Nylon Coil", source: "Model" }
      ])
    })
  )
})

const adapter = Layer.merge(SuggesterOpenRouter, RuntimeContext.phantom)

/** Exercise the same two declared operations the saga supplies to the proposal rules. */
const propose = Effect.fnUntraced(function* (input: {
  readonly source: SuggestSource
  readonly fileName: string
  readonly take: Effect.Effect<AllowanceAnswer>
}): Effect.fn.Return<Proposed, never, Layer.Success<typeof adapter>> {
  const model = yield* Suggester
  const availability = yield* SuggesterStatus
  const status = yield* availability.status()
  return yield* proposeWith({
    source: input.source,
    status: status.availability,
    take: input.take,
    ask: (asked) =>
      Effect.map(model.suggest({ fileName: input.fileName, asked }), (answered) => ({
        value: SuggestAnswer.make(answered.value),
        answeredBy: answered.answeredBy
      }))
  })
})

layer(adapter.pipe(Layer.provide(OpenRouterTest.off("NoKey", ModelId.make("test/model")))))("with no model", (it) => {
  it.effect(
    "the rules answer and say so: a name from each description, no category, and no call is taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Layer.Success<typeof adapter>> {
      const source = yield* sourceOf([], {})
      const taken = yield* Ref.make(0)
      const proposed = yield* propose({
        source,
        fileName: "items_messy.csv",
        take: taken.pipe(Ref.update(Num.increment), Effect.as(AllowanceAnswer.cases.Taken.make({})))
      })
      expect(SuggestionAnswer.guards.Rules(proposed.answeredBy)).toBe(true)
      const calls = yield* Ref.get(taken)
      expect(calls).toBe(0)
      expect(proposed.answeredBy).toEqual(
        SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.ModelFailed.make({ kind: "NoKey" }) })
      )
      expect(englishSuggestionAnswer(proposed.answeredBy)).toBe(
        "Answered by the fixed rules, not a model: No AI key is set up, so the model was not asked. Everything else works without it. The rules answered instead."
      )
      expect(proposed.lines).toEqual([
        SuggestionLine.cases.NamesFromDescription.make({ count: 2 }),
        SuggestionLine.cases.CategoriesLeft.make({ count: 2 })
      ])
      expect(
        A.map(proposed.suggestions, (s) =>
          ProposedSuggestion.guards.Column(s) ? [] : [s.rowNumber, s.to, s.by.kind, s.confidence]
        )
      ).toEqual([
        [7, "Nylon Coil", "Rule", "Low"],
        [83, "Copper Plate 1/4in", "Rule", "Low"]
      ])
      expect(A.map(proposed.lines, englishSuggestionLine)).toEqual([
        "Suggested 2 names from the description",
        "Left 2 categories for you: a rule does not guess a category"
      ])
    })
  )
})

const answer =
  '{"names":[{"rowNumber":7,"name":"Nylon Coil"}],"categories":[{"rowNumber":40,"category":"FinishedGoods"},{"rowNumber":116,"category":"Misc"}],"columns":[]}'
const scripted = OpenRouterTest.scripted([{ text: answer, modelId: O.none() }], {
  model: ModelId.make("scripted/model"),
  fallbackModels: [],
  policy: ModelPolicy.default
})

layer(adapter.pipe(Layer.provide(scripted.layer)))("with a model", (it) => {
  it.effect(
    "one call is taken, the answer goes through the guard, and with the allowance used the rules answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Layer.Success<typeof adapter>> {
      const source = yield* sourceOf([], {})
      const taken = yield* Ref.make(0)
      const proposed = yield* propose({
        source,
        fileName: "items_messy.csv",
        take: taken.pipe(Ref.update(Num.increment), Effect.as(AllowanceAnswer.cases.Taken.make({})))
      })
      expect([SuggestionAnswer.guards.Model(proposed.answeredBy), yield* Ref.get(taken)]).toEqual([true, 1])
      expect(
        A.map(proposed.suggestions, (s) =>
          ProposedSuggestion.guards.Column(s) ? [] : [s.rowNumber, s.to, s.by.kind, s.confidence]
        )
      ).toEqual([
        [7, "Nylon Coil", "Model", "Medium"],
        [40, "FinishedGoods", "Model", "Low"]
      ])
      expect(A.map(proposed.lines, englishSuggestionLine)).toEqual([
        "Suggested 1 name",
        "Suggested 1 category",
        "Turned down 1 suggestion that did not pass the checks"
      ])
      const usedUp = yield* propose({
        source,
        fileName: "items_messy.csv",
        take: Effect.succeed(
          AllowanceAnswer.cases.UsedUp.make({ reason: usedUpWords, dailyCalls: O.some(dailyModelCalls) })
        )
      })
      expect(usedUp.answeredBy).toEqual(
        SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.CountedAllowanceUsed.make({ count: 40 }) })
      )
      expect(englishSuggestionAnswer(usedUp.answeredBy)).toBe(
        "Answered by the fixed rules, not a model: The day's 40 AI calls are used, so the rules answered."
      )
      expect(A.every(usedUp.suggestions, (s) => SuggestionBy.guards.Rule(s.by))).toBe(true)
      // The calls could not be counted: the model is not asked, and the rules answer with the sentence that says so.
      const unreached = yield* propose({
        source,
        fileName: "items_messy.csv",
        take: Effect.succeed(AllowanceAnswer.cases.Uncounted.make({ reason: uncountedSentence }))
      })
      expect(unreached.answeredBy).toEqual(
        SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.AllowanceUnavailable.make({}) })
      )
      expect(englishSuggestionAnswer(unreached.answeredBy)).toBe(
        "Answered by the fixed rules, not a model: The AI calls could not be counted just now, so the model was not asked. Try again in a moment."
      )
      expect(A.every(unreached.suggestions, (s) => SuggestionBy.guards.Rule(s.by))).toBe(true)
    })
  )
})
