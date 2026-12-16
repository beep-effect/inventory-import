import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  Condition,
  ConditionKind,
  ConditionOperator,
  Join,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "@beep/table-schema/Condition"

describe("a filter condition as a schema", () => {
  it.each([
    ["ConditionOperator", ConditionOperator],
    ["ConditionKind", ConditionKind],
    ["NoValueOperator", NoValueOperator],
    ["OneValueOperator", OneValueOperator],
    ["TwoValueOperator", TwoValueOperator],
    ["SeveralValueOperator", SeveralValueOperator],
    ["Join", Join],
    ["Condition", Condition],
    ["Condition.None", Condition.cases.None],
    ["Condition.One", Condition.cases.One],
    ["Condition.Two", Condition.cases.Two],
    ["Condition.Several", Condition.cases.Several]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes a condition back to itself", () =>
    new TestSchema.Asserts(Condition).verifyRoundTripEffect()
  )
})
