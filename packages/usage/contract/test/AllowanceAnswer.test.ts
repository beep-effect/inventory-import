/**
 * The allowance answer's wire shapes and the refusal sentence the caller receives.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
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
  const decode = S.decodeUnknownEffect(AllowanceAnswer)

  it("generates only valid values", () => {
    codec.arbitrary().verifyGeneration()
  })

  it("describes both union members with key annotations", () => {
    expect(S.resolveAnnotationsKey(AllowanceAnswer.cases.taken)?.description).toBe(
      "One call was taken from the day's allowance: make the call"
    )
    expect(S.resolveAnnotationsKey(AllowanceAnswer.cases.usedUp)?.description).toBe(
      "The day's calls are used: the model must not be asked"
    )
  })

  it("describes the kind field of both allowance answers", () => {
    expect(S.resolveAnnotationsKey(Taken.fields.kind)?.description).toBe("A call taken from the allowance")
    expect(S.resolveAnnotationsKey(UsedUp.fields.kind)?.description).toBe(
      "A call refused because the allowance is exhausted"
    )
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

  it.effect("refuses a missing reason on a used-up allowance", () => Effect.flip(decode({ kind: "usedUp" })))

  it.effect("refuses a whitespace-only reason on a used-up allowance", () =>
    Effect.flip(decode({ kind: "usedUp", reason: "   " }))
  )

  it.effect("decodes a used-up allowance with a 1,000-character reason", () => {
    const reason = Str.repeat(1_000)("x")
    const wire = { kind: "usedUp", reason } satisfies UsedUp.Encoded
    return codec.decoding().succeedEffect(wire, usedUp(reason))
  })

  it.effect("refuses a 1,001-character reason on a used-up allowance", () =>
    Effect.flip(decode({ kind: "usedUp", reason: Str.repeat(1_001)("x") }))
  )

  it.effect("refuses an unknown allowance answer kind", () =>
    Effect.flip(decode({ kind: "pending", reason: usedUpSentence }))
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

describe("ModelCallsUsedUp", () => {
  const codec = new TestSchema.Asserts(ModelCallsUsedUp)
  const decode = S.decodeUnknownEffect(ModelCallsUsedUp)
  const encode = S.encodeEffect(ModelCallsUsedUp)
  const encodeRefusal = encode(ModelCallsUsedUp.make({ reason: usedUpSentence }))

  it("generates only valid values", () => {
    codec.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes back to itself", () => codec.verifyRoundTripEffect())

  it.effect(
    "round-trips a 1,000-character reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const reason = Str.repeat(1_000)("x")
      const wire = yield* encode(ModelCallsUsedUp.make({ reason }))
      const refusal = yield* decode(wire)
      expect(refusal.reason).toBe(reason)
    })
  )

  it.effect.each([
    { shape: "whitespace-only", reason: "   " },
    { shape: "1,001-character", reason: Str.repeat(1_001)("x") }
  ])("refuses a $shape reason", ({ reason }) =>
    encodeRefusal.pipe(Effect.flatMap((wire) => Effect.flip(decode({ ...wire, reason }))))
  )
})

it("keeps the exact sentence for a used-up allowance", () => {
  expect(usedUpSentence).toBe("The day's 40 AI calls are used. They come back at midnight UTC.")
})
