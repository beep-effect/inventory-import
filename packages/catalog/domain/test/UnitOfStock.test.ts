/**
 * A unit written "unit of stock" is not on the list of units. The review proposes Each (EA) for it as a likely reading:
 * the row waits for the person, and once they accept the proposal it reads Ready with EA as its unit.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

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
  headings: ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand"],
  lines: [
    line({ sku: "AAA-0001", uom: "unit of stock" }),
    line({ sku: "AAA-0002", uom: "EA" }),
    line({ sku: "AAA-0003", uom: "unit of stocks" })
  ]
})

const reviewedWith = (decisions: Parameters<typeof review>[0]["decisions"]) =>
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

type Reviewed = ReturnType<typeof reviewedWith>["rows"][number]

const present = (row: Reviewed | undefined): Reviewed => {
  assertDefined(row)
  return row
}

const uomProposal = (row: Reviewed) => A.findFirst(row.proposals, (proposal) => proposal.field === "uom")

describe("a unit written unit of stock", () => {
  const before = reviewedWith({})

  it("is offered Each (EA) as a likely reading, not applied for the person", () => {
    const row = present(before.rows[0])
    const proposed = uomProposal(row)
    assertSome(
      O.map(proposed, (proposal) => [proposal.kind, proposal.to, proposal.by, proposal.reading] as const),
      ["Uom", "EA", "Rule", ProposalReading.cases.Likely.make({})] as const
    )
    expect([row.outcome, row.values.uom]).toEqual(["Decision", "unit of stock"])
  })

  it("proposes nothing for other text the list does not hold", () => {
    const row = present(before.rows[2])
    expect(uomProposal(row)).toEqual(O.none())
    expect(row.outcome).not.toBe("Ready")
  })

  it("reads Ready with EA once the person accepts the proposal", () => {
    const after = reviewedWith({ "row-2": decisionFromFlags({ accepted: ["uom"] }) })
    const row = present(after.rows[0])
    expect([row.outcome, row.values.uom]).toEqual(["Ready", "EA"])
    assertSome(
      O.map(row.item, (item) => item.uom),
      "EA"
    )
    expect(after.counts).toMatchObject({ rows: 3, ready: 2 })
  })
})
