import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { ContainsText, EndsWith, StartsWith } from "../../../core/Filter/Filter.model.ts"

describe("the text leaves of the port's filter tree as schemas", () => {
  it.each([
    ["ContainsText", ContainsText],
    ["StartsWith", StartsWith],
    ["EndsWith", EndsWith]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
  })

  it.effect.each([
    ["ContainsText", ContainsText],
    ["StartsWith", StartsWith],
    ["EndsWith", EndsWith]
  ] as const)("%s encodes and decodes back to itself", ([, schema]) =>
    new TestSchema.Asserts(schema).verifyRoundTripEffect()
  )
})
