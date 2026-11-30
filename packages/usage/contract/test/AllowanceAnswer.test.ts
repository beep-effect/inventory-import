/**
 * The allowance answer's wire shapes and the refusal sentence the caller receives.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { ModelCallsUsedUp, usedUpSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import {
  AllowanceAnswer,
  AllowanceAnswerKind,
  Taken,
  UsedUp,
  taken,
  usedUp
} from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"

describe("AllowanceAnswer", () => {
  const codec = new TestSchema.Asserts(AllowanceAnswer)

  it("generates only valid values", () => {
    codec.arbitrary().verifyGeneration()
  })

  it.effect(
    "decodes and encodes a taken call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const wire = { kind: "taken" } satisfies Taken.Encoded
      yield* codec.decoding().succeedEffect(wire, taken)
      yield* codec.encoding().succeedEffect(taken, wire)
    })
  )

  it.effect(
    "decodes and encodes a used-up allowance with its reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const wire = { kind: "usedUp", reason: usedUpSentence } satisfies UsedUp.Encoded
      const answer = usedUp(usedUpSentence)
      yield* codec.decoding().succeedEffect(wire, answer)
      yield* codec.encoding().succeedEffect(answer, wire)
    })
  )

  it.effect("refuses a missing reason on a used-up allowance", () =>
    codec.decoding().failEffect({ kind: "usedUp" }, 'Missing key\n  at ["reason"]')
  )

  it.effect("refuses a whitespace-only reason on a used-up allowance", () =>
    codec
      .decoding()
      .failEffect({ kind: "usedUp", reason: "   " }, 'Expected a string matching the RegExp \\S\n  at ["reason"]')
  )
})

it("AllowanceAnswerKind generates only valid values", () => {
  new TestSchema.Asserts(AllowanceAnswerKind).arbitrary().verifyGeneration()
})

it("Taken generates only valid values", () => {
  new TestSchema.Asserts(Taken).arbitrary().verifyGeneration()
})

it("UsedUp generates only valid values", () => {
  new TestSchema.Asserts(UsedUp).arbitrary().verifyGeneration()
})

it("ModelCallsUsedUp generates only valid values", () => {
  new TestSchema.Asserts(ModelCallsUsedUp).arbitrary().verifyGeneration()
})

it("keeps the exact sentence for a used-up allowance", () => {
  expect(usedUpSentence).toBe("The day's 40 AI calls are used. They come back at midnight UTC.")
})
