/**
 * A unit written "unit of stock" names no unit of the list. The review proposes Each for it, as a likely reading the
 * person accepts: before that the row needs a decision and keeps the file's text; once accepted it is ready in EA.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ProposalGroup } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { firstDecisions, itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand"] as const
const line = (input: { readonly sku: string; readonly uom: string }) => ({
  sku: input.sku,
  name: "Bracket",
  category: "components",
  uom: input.uom,
  unit_cost: "1.25",
  quantity_on_hand: "2"
})
const table = stagedTableOf({
  fileName: "units.csv",
  headings,
  lines: [
    line({ sku: "AAA-0001", uom: "EA" }),
    line({ sku: "AAA-0002", uom: "unit of stock" }),
    line({ sku: "AAA-0003", uom: "Unit of Stock" })
  ]
})
const reviewedWith = (decisions: SavedDecisions) =>
  review({
    formatters: englishReviewFormatters,
    table,
    choices: [],
    decisions,
    storedItems: [],
    createdIds: [],
    itemsOf: itemsOfRow,
    suggestions: []
  })

describe('a unit written "unit of stock"', () => {
  const before = reviewedWith({})
  const row = A.getUnsafe(before.rows, 1)

  it("is offered Each as a proposal, waiting for the person", () => {
    expect(row.proposals).toEqual([
      expect.objectContaining({
        field: "uom",
        kind: "Uom",
        to: "EA",
        by: "Rule",
        reading: ProposalReading.cases.Likely.make({}),
        basis: ProposalEvidence.cases.OtherRowsSay.make({ cell: "unit of stock", rows: 1, agreeing: 1, to: "EA" }),
        group: ProposalGroup.cases.Ask.make({ field: "uom", text: "unit of stock" })
      })
    ])
  })

  it("needs a decision and keeps the file's text until the proposal is accepted", () => {
    expect(row.outcome).toBe("Decision")
    expect(row.values.uom).toBe("unit of stock")
    assertNone(row.item)
  })

  it("is not a form-only fix, so it never arrives in force", () => {
    expect(firstDecisions({ table, choices: [], mode: "Propose", itemsOf: itemsOfRow })).toEqual({})
  })

  it("reads only that text: another spelling is offered nothing", () => {
    expect(A.getUnsafe(before.rows, 2).proposals).toEqual([])
  })

  it("is ready in EA once the person accepts it", () => {
    const after = reviewedWith({ "row-3": decisionFromFlags({ accepted: ["uom"] }) })
    const accepted = A.getUnsafe(after.rows, 1)
    expect(accepted.outcome).toBe("Ready")
    expect(accepted.values.uom).toBe("EA")
    assertSome(
      O.map(accepted.item, (item) => item.uom),
      "EA"
    )
    expect(accepted.changes).toEqual([expect.objectContaining({ field: "uom", from: "unit of stock", to: "EA" })])
  })
})
