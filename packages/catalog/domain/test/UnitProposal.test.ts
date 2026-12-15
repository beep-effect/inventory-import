/**
 * A likely unit spelling waits for a review decision.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { tableOf } from "./support.ts"

it("proposes EA for ecah and uses it only after acceptance", () => {
  const input = {
    formatters: englishReviewFormatters,
    table: tableOf({
      fileName: "stock.csv",
      lines: [
        {
          sku: "AAA-0001",
          name: "Bracket",
          category: "components",
          uom: "ecah",
          unit_cost: "1.25",
          quantity_on_hand: "2"
        }
      ]
    }),
    choices: [],
    storedItems: [],
    createdIds: [],
    itemsOf: itemsOfRow,
    suggestions: []
  }

  const [pending] = review({ ...input, decisions: {} }).rows
  expect(pending).toMatchObject({
    outcome: "Decision",
    file: { uom: "ecah" },
    values: { uom: "ecah" },
    proposals: [{ field: "uom", kind: "Uom", to: "EA", by: "Rule", reading: ProposalReading.cases.Likely.make({}) }],
    changes: []
  })

  const [accepted] = review({
    ...input,
    decisions: { "row-2": RowDecision.fromFlags({ accepted: ["uom"] }) }
  }).rows
  expect(accepted).toMatchObject({
    outcome: "Ready",
    file: { uom: "ecah" },
    values: { uom: "EA" },
    changes: [{ how: "AcceptedProposal", source: "Rule", field: "uom", from: "ecah", to: "EA" }]
  })
})
