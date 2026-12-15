import { describe, it } from "@effect/vitest"
import { assertFalse, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Duration from "effect/Duration"

import * as Types from "@beep/nlp-processing/Graph/GraphOperations/Types"

const linearithmicCost = Types.LinearithmicOperationCost.make({
  estimatedTime: Duration.millis(1),
  memoryCost: 1,
  tokenCost: 1
})

const quadraticCost = Types.QuadraticOperationCost.make({
  estimatedTime: Duration.millis(1),
  memoryCost: 1,
  tokenCost: 1
})

describe("graph operation types", () => {
  it("scales a cost by its complexity class", () => {
    strictEqual(Duration.toMillis(Types.OperationCost.scale(linearithmicCost, 8).estimatedTime), 24)
    strictEqual(Duration.toMillis(Types.OperationCost.scale(4)(quadraticCost).estimatedTime), 16)
  })

  it("builds execution options for each strategy", () => {
    strictEqual(Types.ExecutionOptions.default().strategy._tag, Types.ExecutionOptions.make({}).strategy._tag)
    strictEqual(Types.ExecutionOptions.sequential().strategy._tag, "Sequential")
    deepStrictEqual(Types.ExecutionOptions.parallel(4).strategy, Types.ExecutionStrategy.Parallel(4))
    deepStrictEqual(Types.ExecutionOptions.parallel(2).strategy, Types.ExecutionStrategy.Parallel(2))
    strictEqual(Types.ExecutionStrategy.Batch(16)._tag, "Batch")
  })

  it("reports an invalid result with its errors and no warnings", () => {
    const invalid = Types.ValidationResult.invalid(["missing node"])
    assertFalse(invalid.valid)
    deepStrictEqual(invalid.errors, ["missing node"])
    deepStrictEqual(invalid.warnings, [])
  })
})
