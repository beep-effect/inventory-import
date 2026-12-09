import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { NotOrderable, OrderingViolation, UnknownSortProperty } from "../../../core/Ordering/Ordering.policy.ts"

describe("the ordering policy's violations as schemas", () => {
  it.each([
    ["UnknownSortProperty", UnknownSortProperty],
    ["NotOrderable", NotOrderable],
    ["OrderingViolation", OrderingViolation]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes a violation back to itself", () =>
    new TestSchema.Asserts(OrderingViolation).verifyRoundTripEffect()
  )
})
