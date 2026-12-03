/**
 * The two shapes a stage's settings are read through (goals/schema-and-unions, lane l): where a plan reads one setting
 * from, and an env-file line read as its name and value.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { EnvAssignment, EnvLine } from "@beep/infra/OpReferences"
import { PlanSource } from "@beep/infra/Stage"

import { planOf } from "./planOf.ts"

describe("a plan's source of a setting", () => {
  it.effect(
    "is nowhere or one variable, and every plan's three sources are of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(PlanSource)
      yield* asserts.decoding().succeedEffect({ from: "Nowhere" })
      yield* asserts.decoding().succeedEffect({ from: "Environment", variable: "SIGN_UP" })
      assertFalse(S.is(PlanSource)({ from: "Environment", variable: "sign up" }))
      new TestSchema.Asserts(PlanSource).arbitrary().verifyGeneration()
      for (const stage of ["prod", "staging", "pr-42", "test_ben", "dev_ben"]) {
        const plan = planOf(stage)
        yield* asserts.decoding().succeedEffect(plan.modelKey)
        yield* asserts.decoding().succeedEffect(plan.signUp)
        yield* asserts.decoding().succeedEffect(plan.access)
      }
    })
  )
})

describe("an env-file line", () => {
  it.effect(
    "is its name and what follows the first =, its whitespace trimmed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(EnvLine)
      const line = EnvAssignment.make({ name: "A", value: "op://v/i/f=x" })
      yield* asserts.decoding().succeedEffect("  A=op://v/i/f=x \t", line)
      yield* asserts
        .decoding()
        .succeedEffect("# B=op://v/i/g", EnvAssignment.make({ name: "# B", value: "op://v/i/g" }))
      yield* asserts.decoding().failEffect("no assignment", "Expected a NAME=value line")
      yield* asserts.encoding().succeedEffect(line, "A=op://v/i/f=x")
      new TestSchema.Asserts(EnvAssignment).arbitrary().verifyGeneration()
    })
  )
})
