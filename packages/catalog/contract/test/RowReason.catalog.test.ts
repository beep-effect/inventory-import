/**
 * The English Review shows for a row, including long cells, the file's spelling of a bad cost, and exact stored money.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as BigDecimal from "effect/BigDecimal"
import * as Str from "effect/String"

import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"

describe("a row reason in English", () => {
  it("names a missing field and the spelling of a rejected amount", () => {
    expect(englishReason(RowReason.cases.Missing.make({ field: "name" }))).toBe("Name is empty.")
    expect(englishReason(RowReason.cases.NegativeCost.make({ cell: "-2.44" }))).toBe(
      'Unit cost "-2.44" is below zero. A cost is 0 or more.'
    )
  })

  it("keeps the original length when quoting a long cell without splitting a surrogate pair", () => {
    const head = Str.repeat(79)("x")
    const text = head + "🧱" + Str.repeat(1000)("y")
    expect(englishReason(RowReason.cases.InvalidCategory.make({ cell: text, count: 5 }))).toBe(
      `Category "${head}…" (1,081 characters) is not one of the 5 categories.`
    )
  })

  it("formats each side of a difference, preserving all four digits of a cost", () => {
    const reason = RowReason.cases.StoredDiffers.make({
      sku: "BLT-0042",
      differences: [
        {
          field: "unitCost",
          stored: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(1234567890120125n, 4) }),
          file: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(3n, 0) })
        },
        {
          field: "quantityOnHand",
          stored: ComparedValue.cases.Quantity.make({ count: 3845, unit: "BX" }),
          file: ComparedValue.cases.Empty.make({})
        }
      ]
    })
    expect(englishReason(reason)).toBe(
      "SKU BLT-0042 is already there with other values: Unit cost is “$123,456,789,012.0125” in Items, “$3.00” in this file; Quantity on hand is “3,845 BX” in Items, empty in this file. Keep the stored item, or replace it with this row."
    )
  })

  it("names every missing measurement and the remaining count after the named rivals", () => {
    expect(englishReason(RowReason.cases.MissingMeasurements.make({ missing: ["length", "height"] }))).toBe(
      "Dimensions has no length and no height. Give all three measurements together, or none."
    )
    expect(
      englishReason(RowReason.cases.CopyOfRows.make({ rivals: { places: ["2", "3 · Feb"], remaining: 1200 } }))
    ).toBe("This row is a copy of row 2, 3 · Feb and 1,200 more.")
  })
})
