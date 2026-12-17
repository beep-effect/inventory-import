/**
 * The whole-percent model score and the wording a model proposal carries into Review.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as English from "@beep/locale/English"

import { Proposal, ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ProposalGroup } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { Problem } from "@inventory/catalog-domain/Review/Review.rules"
import { suggestionScoreLabel } from "@inventory/catalog-web/Import/SuggestionScore.rules"
import { readerRegionProblem } from "@inventory/catalog-web/Review/ImportReview.rules"
import { readerProposalPresentation } from "@inventory/catalog-web/Review/WhyFlagged.rules"
import { ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"

it.effect(
  "rounds a score to the nearest whole percent, including the endpoints",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const label = suggestionScoreLabel(English.words)
    for (const [score, expected] of [
      [0, "0% likely right"],
      [0.005, "1% likely right"],
      [0.5, "50% likely right"],
      [0.83, "83% likely right"],
      [0.834, "83% likely right"],
      [1, "100% likely right"]
    ] as const) {
      const probability = yield* S.decodeEffect(SuggestionScore)(score)
      expect(label({ by: "Model", score: O.some(probability) })).toEqual(O.some(expected))
    }
    expect(label({ by: "Rule", score: O.some(SuggestionScore.make(0.83)) })).toEqual(O.none())
  })
)

it.effect(
  "shows the score only on a scored proposal and keeps the guard's confidence",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const probability = yield* S.decodeEffect(SuggestionScore)(0.83)
    for (const [score, expected] of [
      [O.some(probability), O.some("83% likely right")],
      [O.none(), O.none()]
    ] as const) {
      const proposal = Proposal.make({
        field: "name",
        kind: "Missing",
        to: "Bolt",
        by: "Model",
        score,
        reading: ProposalReading.cases.Suggested.make({
          suggestionId: SuggestionId.make("00000000-0000-4000-8000-000000000003"),
          confidence: "Medium"
        }),
        basis: ProposalEvidence.cases.NameFirstWords.make({ row: 2, description: "Bolt 80mm" }),
        group: ProposalGroup.cases.Suggested.make({ field: "name", row: "row-2" })
      })
      const flagged = readerProposalPresentation(English.words)(proposal)
      expect(flagged.confidence).toBe("Medium")
      expect(flagged.scoreLabel).toEqual(expected)

      const problem = Problem.cases.Blocker.make({
        field: O.some("name"),
        kind: "Missing",
        reason: RowReason.cases.Missing.make({ field: "name" }),
        ask: O.none(),
        proposal: O.some(proposal)
      })
      const shown = readerRegionProblem({ problem, words: English.words, withoutRivals: true, groups: {}, stored: [] })
      const fix = O.liftPredicate(shown.answer, ProblemAnswer.guards.Fix)
      expect(O.flatMap(fix, ({ fix }) => fix.confidence)).toEqual(O.some("Medium"))
      expect(O.flatMap(fix, ({ fix }) => fix.why.scoreLabel)).toEqual(expected)
    }
  })
)
