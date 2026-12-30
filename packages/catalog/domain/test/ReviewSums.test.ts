/**
 * The stock totals shown in review include file value, ready value and ready quantities by unit.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { tableOf } from "./support.ts"

it("totals file and ready stock separately, and keeps ready quantities by unit", () => {
  const table = tableOf({
    fileName: "stock.csv",
    lines: [
      { sku: "AAA-0001", name: "Bracket", category: "components", uom: "EA", unit_cost: "1.25", quantity_on_hand: "2" },
      { sku: "AAA-0002", name: "Bolt", category: "components", uom: "EA", unit_cost: "2", quantity_on_hand: "3" },
      {
        sku: "AAA-0003",
        name: "Copper",
        category: "raw-materials",
        uom: "KG",
        unit_cost: "0.50",
        quantity_on_hand: "4"
      },
      { sku: "AAA-0004", name: "Steel", category: "raw-materials", uom: "KG", unit_cost: "3", quantity_on_hand: "5" }
    ]
  })
  const result = review({
    formatters: englishReviewFormatters,
    table,
    choices: [],
    decisions: { "row-5": RowDecision.fromFlags({ out: true }) },
    storedItems: [],
    createdIds: [],
    itemsOf: itemsOfRow,
    takenKeys: [],
    suggestions: []
  })
  expect(result.sums.fileStockValue).toBe("25.50")
  expect(result.sums.readyStockValue).toBe("10.50")
  expect(result.sums.readyQuantities).toEqual([
    { unit: "EA", quantity: 5 },
    { unit: "KG", quantity: 4 }
  ])
})
