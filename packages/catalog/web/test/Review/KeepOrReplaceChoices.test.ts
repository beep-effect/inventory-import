/**
 * What the Keep or replace choice says on its buttons: Keep names the values Items holds, Replace the file's, each
 * field with its value, at most three and then how many more (decision 2026-12-01). The rule that would hurt if wrong:
 * buttons that say only "Keep" and "Replace" ask the person to choose between values they cannot see.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { Problem, StoredDifference } from "@inventory/catalog-domain/Review/Review.rules"
import { toRegionProblem } from "@inventory/catalog-web/Review/ImportReview.rules"
import { Choice } from "@inventory/review/Region/values/Choice.value"

const changed = Problem.make({
  kind: "changed",
  tone: "decision",
  field: O.some("sku"),
  reason: RowReason.cases.StoredDiffers.make({
    sku: "SHH-9574",
    differences: [
      {
        field: "name",
        stored: ComparedValue.cases.Text.make({ text: "Oak Foam Insert, edited" }),
        file: ComparedValue.cases.Text.make({ text: "Oak Foam Insert XL" })
      }
    ]
  }),
  ask: O.none(),
  choices: ["keep", "replace"]
})

const buttonsOf = (stored: ReadonlyArray<StoredDifference>): ReadonlyArray<string> => {
  const { answer } = toRegionProblem(changed, { withoutRivals: false, stored })
  return answer.kind === "pick" ? A.map(answer.choices, Choice.buttonText) : []
}

describe("the Keep or replace buttons", () => {
  it("name each side's value of the one field that differs", () => {
    expect(
      buttonsOf([
        StoredDifference.make({ field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" })
      ])
    ).toStrictEqual([
      "Keep the stored item, Name “Oak Foam Insert, edited”",
      "Replace it with this row, Name “Oak Foam Insert XL”"
    ])
  })

  it("name three fields, then how many more", () => {
    const stored = [
      StoredDifference.make({ field: "name", stored: "Pine Crate", file: "Oak Crate" }),
      StoredDifference.make({ field: "uom", stored: "BX", file: "EA" }),
      StoredDifference.make({ field: "category", stored: "components", file: "packaging" }),
      StoredDifference.make({ field: "unitCost", stored: "3.00", file: "2.00" }),
      StoredDifference.make({ field: "quantityOnHand", stored: "40", file: "" })
    ]
    expect(buttonsOf(stored)).toStrictEqual([
      "Keep the stored item, Name “Pine Crate”; Unit of measure “BX”; Category “components” and 2 more",
      "Replace it with this row, Name “Oak Crate”; Unit of measure “EA”; Category “packaging” and 2 more"
    ])
  })

  it("say only the answer when no stored values are known", () => {
    expect(buttonsOf([])).toStrictEqual(["Keep the stored item", "Replace it with this row"])
  })
})
