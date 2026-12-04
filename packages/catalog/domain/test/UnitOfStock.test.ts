/**
 * A unit written as "unit of stock": the review offers Each (EA) for it, waits for the person, and takes it once they
 * accept, with the change kept as theirs.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { tableOf } from "./support.ts"

const table = tableOf({
  fileName: "stock.csv",
  lines: [
    {
      sku: "AAA-0001",
      name: "Oak Crate",
      category: "packaging",
      uom: "unit of stock",
      unit_cost: "12.50",
      quantity_on_hand: "10"
    },
    { sku: "AAA-0002", name: "Steel Bolt", category: "components", uom: "EA", unit_cost: "3", quantity_on_hand: "200" }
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
  it("is offered Each by rule, and waits for the person", () => {
    const row = reviewed({}).rows[0]
    assertDefined(row)
    const unit = A.findFirst(row.proposals, (proposal) => proposal.field === "uom")
    expect(O.map(unit, (proposal) => [proposal.to, proposal.by, proposal.kind, proposal.reading._tag])).toEqual(
      O.some(["EA", "Rule", "Uom", "Likely"])
    )
    expect(row.outcome).toBe("Decision")
    expect(row.changes).toEqual([])
  })

  it("is imported as Each once the person accepts it, the change named as theirs", () => {
    const row = reviewed({ "row-2": decisionFromFlags({ accepted: ["uom"] }) }).rows[0]
    assertDefined(row)
    expect(row.outcome).toBe("Ready")
    assertSome(
      O.map(row.item, (item) => item.uom),
      "EA"
    )
    expect(A.map(row.changes, (change) => [change.how, change.field, change.from, change.to])).toEqual([
      ["AcceptedProposal", "uom", "unit of stock", "EA"]
    ])
  })
})
