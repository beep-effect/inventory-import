/**
 * Review failures generate valid payloads and preserve the English a reviewer reads.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"

it("generates valid Review failures", () => {
  new TestSchema.Asserts(ReviewFailure).arbitrary().verifyGeneration()
})

it("names all fields and says the full row count without grouping", () => {
  const failure = ReviewFailure.cases.SeveralFieldsSeveralRows.make({
    named: ["unitCost", "sku"],
    rows: 1000
  })
  expect(englishFailure(failure)).toBe(
    "SKU and Unit cost were matched again after you decided 1000 rows that rest on them. Nothing was imported: look at the rows they changed, then confirm again."
  )
})
