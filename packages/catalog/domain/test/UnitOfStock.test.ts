/**
 * A row whose unit is written "unit of stock" is offered Each (EA) as a proposal: it waits for the person, and once
 * accepted through the review the row is ready with EA, the change said as an accepted proposal.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { tableOf } from "./support.ts"

const table = tableOf({
  fileName: "stock.csv",
  lines: [
    { sku: "AAA-0001", name: "Bracket", category: "components", uom: "EA", unit_cost: "1.25", quantity_on_hand: "2" },
    {
      sku: "AAA-0002",
      name: "Bolt",
      category: "components",
      uom: "unit of stock",
      unit_cost: "2",
      quantity_on_hand: "3"
    }
  ]
})

const reviewed = (decisions: SavedDecisions) =>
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

describe("a unit written as unit of stock", () => {
  it("proposes Each for the row and waits for the person", () => {
    const row = reviewed({}).rows[1]
    assertDefined(row)
    expect(row.outcome).toBe("Decision")
    expect(row.values.uom).toBe("unit of stock")
    const unit = A.filter(row.proposals, (proposal) => proposal.field === "uom")
    expect(A.map(unit, (proposal) => [proposal.to, proposal.by, proposal.reading._tag])).toEqual([
      ["EA", "Rule", "Likely"]
    ])
  })

  it("imports the row as Each once the person accepts the proposal", () => {
    const after = reviewed({ "row-3": decisionFromFlags({ accepted: ["uom"] }) })
    const row = after.rows[1]
    assertDefined(row)
    expect(row.outcome).toBe("Ready")
    expect(row.values.uom).toBe("EA")
    expect(A.map(row.changes, (change) => [change.how, change.field, change.from, change.to])).toEqual([
      ["AcceptedProposal", "uom", "unit of stock", "EA"]
    ])
    expect(after.counts).toMatchObject({ rows: 2, ready: 2, decision: 0 })
  })
})
