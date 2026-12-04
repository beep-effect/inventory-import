import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import { OutcomeWord, outcomeWord } from "@inventory/catalog-domain/Import/values/OutcomeWord.value"

import { $I } from "../src/internal/identity.ts"

describe("the five outcome words the spans and the metric count rows by", () => {
  it.effect(
    "reads each of the five as the review's outcome, writes it back as the same word, and reads nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(OutcomeWord)
      const decoding = asserts.decoding()
      const encoding = asserts.encoding()
      yield* decoding.succeedEffect("ready", "Ready")
      yield* decoding.succeedEffect("needs_a_decision", "Decision")
      yield* decoding.succeedEffect("cannot_import", "Cannot")
      yield* decoding.succeedEffect("left_out", "Out")
      yield* decoding.succeedEffect("already_there", "Already")
      yield* decoding.failEffect("needs a decision", `Expected ${$I.id("OutcomeWordText")}`)
      yield* encoding.succeedEffect("Decision", "needs_a_decision")
      yield* encoding.succeedEffect("Already", "already_there")
    })
  )

  it("says each outcome by its word, in the review's order", () => {
    new TestSchema.Asserts(OutcomeWord).arbitrary().verifyGeneration()
    expect(A.map(ReviewOutcome.literals, outcomeWord)).toEqual([
      "ready",
      "needs_a_decision",
      "cannot_import",
      "left_out",
      "already_there"
    ])
  })
})
