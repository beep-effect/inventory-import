import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { validAt } from "@beep/epistemics/Claim/ClaimBehavior"
import { ReviewTag, ValidTime, makeClaimReview } from "@beep/epistemics/Claim/ClaimModel"
import { Confidence, ReportedConfidence } from "@beep/epistemics/Confidence"
import type { SchemaIdentity } from "@beep/epistemics/Factory/FactoryModel"
import * as Identity from "@beep/identity/Identity"
import { withStatics } from "@beep/schema/SchemaUtils"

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
const refuses = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<boolean, never, R> =>
  Effect.match(effect, { onFailure: () => true, onSuccess: () => false })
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decode = S.decodeUnknownEffect(review.ReviewState)
      const Accepted = review.ReviewState.cases.Accepted
      const reviewed = yield* S.decodeUnknownEffect(Accepted.fields.disposition)(disposition("Accepted"))
      const encoded = yield* S.encodeEffect(review.ReviewState)(Accepted.make({ disposition: reviewed }))
      const accepted = yield* decode(encoded)
      const mismatched = yield* refuses(decode(Struct.assign(encoded, { disposition: disposition("Rejected") })))
      assertTrue(review.ReviewState.guards.Accepted(accepted))
      assertTrue(mismatched)
    })
  )

  it.effect(
    "keeps five independent signals and accepts reported extractor confidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const signals = review.EvidenceSignals.fields
      const reviewer = yield* S.decodeUnknownEffect(review.ReviewerDisposition)(disposition("Abstained"))
      const reported = yield* S.encodeEffect(review.EvidenceSignals)(
        review.EvidenceSignals.make({
          sourceTrust: signals.sourceTrust.cases.Absent.make({ reason: "not-assessed" }),
          sourceAssertedConfidence: signals.sourceAssertedConfidence.cases.Absent.make({ reason: "not-assessed" }),
          extractorConfidence: signals.extractorConfidence.cases.Present.make({
            value: ReportedConfidence.make({
              value: Confidence.make(0),
              method: "synthetic-report",
              producer: O.none()
            })
          }),
          validator: signals.validator.cases.Absent.make({ reason: "not-assessed" }),
          reviewer: signals.reviewer.cases.Present.make({ value: reviewer })
        })
      )
      const decoded = yield* S.decodeEffect(review.EvidenceSignals)(reported)
      const reencoded = yield* S.encodeEffect(review.EvidenceSignals)(decoded)
      expect(reencoded).toEqual(reported)
      const missing = yield* refuses(
        S.decodeUnknownEffect(review.EvidenceSignals)({ ...reported, validator: undefined })
      )
      assertTrue(missing)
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const inverted = yield* S.encodeEffect(ValidTime.cases.Interval)(
        ValidTime.cases.Interval.make({ validFrom: DateTime.makeUnsafe(10), validTo: O.some(DateTime.makeUnsafe(5)) })
      )
      const refused = yield* refuses(S.decodeEffect(ValidTime)(inverted))
      assertTrue(refused)
    })
  )

  it("never selects unknown valid time", () => {
    assertFalse(validAt(ValidTime.cases.Unknown.make({}), DateTime.makeUnsafe(0)))
  })

  it.effect(
    "selects instants inside a half-open interval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(ValidTime)(
        ValidTime.cases.Interval.make({ validFrom: DateTime.makeUnsafe(10), validTo: O.some(DateTime.makeUnsafe(20)) })
      )
      const interval = yield* S.decodeEffect(ValidTime)(encoded)
      assertTrue(validAt(interval, DateTime.makeUnsafe(10)))
      assertFalse(validAt(DateTime.makeUnsafe(20))(interval))
    })
  )
})

describe("Claim review vocabulary properties", () => {
  const json = S.fromJsonString(review.EvidenceSignals).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
  const equivalent = S.toEquivalence(review.EvidenceSignals)

  it.effect.prop(
    "every generated evidence-signal set survives its JSON codec unchanged",
    [Arbitrary.schema(review.EvidenceSignals)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* json.encodeEffect(value)
      const decoded = yield* json.decodeEffect(encoded)
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: fcRuns(50) }
  )
})
