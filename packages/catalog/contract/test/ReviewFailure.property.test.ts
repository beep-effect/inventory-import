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

it("names the first changed item and says how many others changed without grouping", () => {
  const failure = ReviewFailure.cases.ChangedReplacement.make({
    sku: "SHH-9574",
    name: "Oak Foam Insert",
    others: 1000
  })
  expect(englishFailure(failure)).toBe(
    "An item this import would replace changed since this review, so nothing was changed. Look again at SHH-9574 (Oak Foam Insert) and 1000 others before you confirm."
  )
})
