import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { validAt } from "@beep/epistemics/Claim/ClaimBehavior"
import { makeClaimReview, ReviewTag, ValidTime } from "@beep/epistemics/Claim/ClaimModel"
import type { SchemaIdentity } from "@beep/epistemics/Factory/FactoryModel"
import * as Identity from "@beep/identity/Identity"

import { fcRuns } from "./support/fcRuns.ts"
import { $T } from "./support/identity.ts"

const bind = (identity: SchemaIdentity) =>
  makeClaimReview({
    identity,
    ids: {
      assertion: S.String.pipe(S.brand("TestAssertionId")),
      activity: S.String.pipe(S.brand("TestActivityId")),
      principal: S.String.pipe(S.brand("TestPrincipalId"))
    }
  })

const review = bind($T)
const absent = { _tag: "Absent", reason: "not-assessed" } as const
const basis = Str.repeat(64)("b")
const disposition = (value: string) => ({
  disposition: value,
  reviewer: "reviewer-1",
  basis,
  reviewedAt: 2,
  reason: "Synthetic review"
})

describe("Claim review vocabulary", () => {
  it("derives every review tag from the review-state union", () => {
    expect(A.sort(ReviewTag.literals, Str.Order)).toEqual(A.sort(Struct.keys(review.ReviewState.cases), Str.Order))
  })

  it("gives each binding its own schema identifiers", () => {
    const other = bind(Identity.make("@beep/epistemics-test-other"))
    expect(SchemaAST.resolveIdentifier(review.ReviewState.ast)).not.toBe(
      SchemaAST.resolveIdentifier(other.ReviewState.ast)
    )
  })

  it.effect(
    "rejects a review state whose disposition contradicts its tag",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decode = S.decodeUnknownEffect(review.ReviewState)
      const accepted = yield* Effect.exit(decode({ _tag: "Accepted", disposition: disposition("Accepted") }))
      const mismatched = yield* Effect.exit(decode({ _tag: "Accepted", disposition: disposition("Rejected") }))
      assertTrue(Exit.isSuccess(accepted))
      assertTrue(Exit.isFailure(mismatched))
    })
  )

  it.effect(
    "keeps five independent signals and accepts reported extractor confidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const reported = {
        sourceTrust: absent,
        sourceAssertedConfidence: absent,
        extractorConfidence: {
          _tag: "Present",
          value: { _tag: "ReportedConfidence", value: 0, method: "synthetic-report" }
        },
        validator: absent,
        reviewer: { _tag: "Present", value: disposition("Abstained") }
      }
      const decoded = yield* S.decodeUnknownEffect(review.EvidenceSignals)(reported)
      expect(yield* S.encodeEffect(review.EvidenceSignals)(decoded)).toEqual(reported)
      const missing = yield* Effect.exit(
        S.decodeUnknownEffect(review.EvidenceSignals)({ ...reported, validator: undefined })
      )
      assertTrue(Exit.isFailure(missing))
    })
  )

  it.effect(
    "records source dependence without assuming independence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const row = {
        left: "a",
        right: "b",
        dependence: "Unknown" as const,
        basis: "same newsroom",
        producedBy: "act-1"
      }
      const decoded = yield* S.decodeEffect(review.DependenceAssessment)(row)
      expect(decoded.dependence).toBe("Unknown")
    })
  )
})

describe("ValidTime", () => {
  it.effect(
    "rejects an inverted Interval valid time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(S.decodeEffect(ValidTime)({ _tag: "Interval", validFrom: 10, validTo: 5 }))
      assertTrue(Exit.isFailure(exit))
    })
  )

  it("never selects unknown valid time", () => {
    assertFalse(validAt(ValidTime.cases.Unknown.make({}), DateTime.makeUnsafe(0)))
  })

  it.effect(
    "selects instants inside a half-open interval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const interval = yield* S.decodeEffect(ValidTime)({ _tag: "Interval", validFrom: 10, validTo: 20 })
      assertTrue(validAt(interval, DateTime.makeUnsafe(10)))
      assertFalse(validAt(DateTime.makeUnsafe(20))(interval))
    })
  )
})

describe("Claim review vocabulary properties", () => {
  const json = S.fromJsonString(review.EvidenceSignals)
  const equivalent = S.toEquivalence(review.EvidenceSignals)

  it.effect.prop(
    "every generated evidence-signal set survives its JSON codec unchanged",
    [Arbitrary.schema(review.EvidenceSignals)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(json)(yield* S.encodeEffect(json)(value))
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: fcRuns(50) }
  )
})
