import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { OperandUnreadable, QueryRefused, Refusal } from "@beep/table-schema/QueryRefused"

describe("a refused query as a schema", () => {
  it.each([
    ["OperandUnreadable", OperandUnreadable],
    ["Refusal", Refusal],
    ["QueryRefused", QueryRefused]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a refusal back to itself", () =>
    new TestSchema.Asserts(Refusal).verifyRoundTripEffect({ runs: 50 })
  )
})
