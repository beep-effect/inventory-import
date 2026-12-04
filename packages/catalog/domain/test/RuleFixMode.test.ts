import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { RuleFixMode } from "@inventory/catalog-domain/Review/values/RuleFixMode.value"

import { $I } from "../src/internal/identity.ts"

describe("whether the review's lossless rule fixes are proposed or applied", () => {
  it.effect(
    "reads the two modes, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(RuleFixMode).decoding()
      yield* decoding.succeedEffect("Propose")
      yield* decoding.succeedEffect("Apply")
      yield* decoding.failEffect("applied", `Expected ${$I.id("RuleFixMode")}`)
    })
  )
})
