import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { ValueTypeProblem } from "@inventory/data-table/values/ValueTypeProblem.value"

it.each([
  ["ValueTypeProblem", ValueTypeProblem],
  ["ValueTypeProblem.Unidentified", ValueTypeProblem.cases.Unidentified],
  ["ValueTypeProblem.DuplicateIdentity", ValueTypeProblem.cases.DuplicateIdentity],
  ["ValueTypeProblem.OffersOutsidePolicy", ValueTypeProblem.cases.OffersOutsidePolicy]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})
