import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { CellProblem } from "@inventory/data-table/values/CellProblem.value"

it.each([
  ["CellProblem", CellProblem],
  ["CellProblem.CellShapeRefused", CellProblem.cases.CellShapeRefused],
  ["CellProblem.CellNamedTwice", CellProblem.cases.CellNamedTwice],
  ["CellProblem.NotACellName", CellProblem.cases.NotACellName]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})

it.effect("CellProblem encodes and decodes back to itself", () =>
  new TestSchema.Asserts(CellProblem).verifyRoundTripEffect()
)
