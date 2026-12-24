/**
 * The independent review coordinates and the valid-time vocabulary of claim owners.
 *
 * **Details**
 *
 * Evidence observations stay separate signals and are never blended into a score; source dependence is recorded,
 * and an unknown dependence is never read as independence.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Measurement, makeSignal } from "@beep/schema/Signal"

import { ReportedConfidence } from "../Confidence.schema.ts"
import type { IdCodec, SchemaIdentity } from "../Factory/FactoryModel.ts"
import type { ValidIntervalView } from "../ValidInterval/ValidIntervalModel.schema.ts"
import { ValidInterval, ValidIntervalFields } from "../ValidInterval/ValidIntervalModel.schema.ts"
import { $I } from "../internal/identity.ts"

const DispositionKind = LiteralKit(["Accepted", "Rejected", "Abstained"])

const SourceTrust = LiteralKit(["Low", "Moderate", "High"])

const SourceDependence = LiteralKit(["Independent", "Dependent", "Unknown"])

const ExtractorObservation = S.Union([Measurement, ReportedConfidence]).pipe(
  $I.annotate("ExtractorObservation", {
    description: "A typed measurement or an explicitly reported confidence."
  })
)

/**
 * SHA-256 digest of a sealed evidence basis.
 *
 * **Details**
 *
 * The digest is lowercase hex, 64 characters, of the evidence basis a reviewer looked at.
 *
 * **Example** (Accepting only a lowercase SHA-256 digest)
 *
 * ```ts
 * import { BasisDigest } from "@beep/epistemics/Claim/ClaimModel"
 * import * as Str from "effect/String"
 *
 * BasisDigest.is(Str.repeat(64)("a")) // => true
 * ```
 *
 * @see {@link BasisDigest.Encoded} for the basis digest supplied as a string
 * @category models
 */
export const BasisDigest = S.String.check(
  S.isPattern(/^[0-9a-f]{64}$/, { description: "Lowercase SHA-256 hex." })
).pipe(
  $I.annotate("BasisDigest", { description: "SHA-256 digest of a sealed evidence basis." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type BasisDigest = typeof BasisDigest.Type

export declare namespace BasisDigest {
  /**
   * Encoded representation of {@link BasisDigest}.
   *
   * @see {@link BasisDigest} for the schema that checks the basis digest supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Valid time: unknown, or a half-open interval.
 *
 * **Details**
 *
 * `Unknown` is a real state, not an open interval: an as-of-valid-time read never selects it. An `Interval` valid
 * time is non-empty and forward.
 *
 * **Example** (Unknown valid time is a value, not a missing field)
 *
 * ```ts
 * import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
 *
 * ValidTime.cases.Unknown.make({})._tag // => "Unknown"
 * ```
 *
 * @see {@link ValidTime.Encoded} for the input alternatives `Unknown.Encoded` and `Interval.Encoded`
 * @category models
 */
export const ValidTime = S.TaggedUnion({
  Unknown: {},
  Interval: ValidIntervalFields
})
  .check(
    S.makeFilter(
      (validTime: { readonly _tag: "Unknown" } | ({ readonly _tag: "Interval" } & ValidIntervalView)) =>
        !("validFrom" in validTime) || ValidInterval.is(validTime),
      { description: "An Interval valid time is non-empty and forward." }
    )
  )
  .pipe($I.annotate("ValidTime", { description: "Valid time: unknown, or a half-open interval." }))

export type ValidTime = typeof ValidTime.Type

export declare namespace ValidTime {
  /**
   * The unknown valid time.
   *
   * @category models
   */
  export type Unknown = Extract<ValidTime, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `ValidTime` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * Encoded representation of {@link ValidTime.Unknown}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
    }
  }
  /**
   * A half-open valid-time interval.
   *
   * @category models
   */
  export type Interval = Extract<ValidTime, { readonly _tag: "Interval" }>
  /**
   * The wire representation of the `Interval` case of `ValidTime` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Interval {
    /**
     * Encoded representation of {@link ValidTime.Interval}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Interval"
      readonly validFrom: number
      readonly validTo: number | null
    }
  }
  /**
   * Encoded representation of {@link ValidTime}.
   *
   * @see {@link ValidTime} for the schema that distinguishes the cases `Unknown.Encoded` and `Interval.Encoded`
   * @category models
   */
  export type Encoded = Unknown.Encoded | Interval.Encoded
}

const dispositionStruct =
  <Principal extends S.Top>(principal: Principal) =>
  <Disposition extends S.Top>(disposition: Disposition) =>
    S.Struct({
      disposition,
      reviewer: principal,
      basis: BasisDigest,
      reviewedAt: S.DateTimeUtcFromMillis,
      reason: S.NonEmptyString
    })

const reviewStateCases = <Assertion extends S.Top, Principal extends S.Top>(ids: {
  readonly assertion: Assertion
  readonly principal: Principal
}) => ({
  Proposed: {},
  Accepted: { disposition: S.tag("Accepted").pipe(dispositionStruct(ids.principal)) },
  Rejected: { disposition: S.tag("Rejected").pipe(dispositionStruct(ids.principal)) },
  Disputed: { challengedBy: S.NonEmptyArray(ids.assertion), openedAt: S.DateTimeUtcFromMillis },
  Retracted: { reason: S.NonEmptyString, at: S.DateTimeUtcFromMillis }
})

/**
 * Binds independent evidence observations and review payloads to an owner's identifiers.
 *
 * **Details**
 *
 * Returns `ReviewerDisposition` (a human disposition bound to the exact evidence basis it reviewed),
 * `EvidenceSignals` (five separate signals, no score), `DependenceAssessment` (lineage between two assertions) and
 * `ReviewState` (the epistemic review state). Every schema is named with the caller's `identity`, so each binding
 * owns its schema identifiers.
 *
 * **Example** (Keeping an unreviewed proposal separate from its core)
 *
 * ```ts
 * import { makeClaimReview } from "@beep/epistemics/Claim/ClaimModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const review = makeClaimReview({
 *   identity: Identity.make("@beep/scratch"),
 *   ids: { assertion: S.NonEmptyString, activity: S.NonEmptyString, principal: S.NonEmptyString }
 * })
 * review.ReviewState.cases.Proposed.make({})._tag // => "Proposed"
 * ```
 *
 * @category constructors
 */
export const makeClaimReview = <
  AssertionId extends IdCodec,
  ActivityId extends IdCodec,
  PrincipalId extends IdCodec
>(config: {
  readonly identity: SchemaIdentity
  readonly ids: {
    readonly assertion: AssertionId
    readonly activity: ActivityId
    readonly principal: PrincipalId
  }
}) => {
  const { identity, ids } = config

  const ReviewerDisposition = DispositionKind.pipe(
    dispositionStruct(ids.principal),
    identity.annotate("ReviewerDisposition", {
      description: "A human disposition bound to the exact evidence basis it reviewed."
    })
  )

  const ReviewState = S.TaggedUnion(reviewStateCases(ids)).pipe(
    identity.annotate("ReviewState", { description: "Epistemic review state." })
  )

  return {
    ReviewerDisposition,
    EvidenceSignals: S.Struct({
      sourceTrust: makeSignal(SourceTrust),
      sourceAssertedConfidence: makeSignal(Measurement),
      extractorConfidence: makeSignal(ExtractorObservation),
      validator: makeSignal(S.TaggedUnion({ Conforms: {}, Violations: { messages: S.NonEmptyArray(S.String) } })),
      reviewer: makeSignal(ReviewerDisposition)
    }).pipe(
      identity.annotate("EvidenceSignals", { description: "evidence-signals/v1: five separate signals, no score." })
    ),
    DependenceAssessment: S.Struct({
      left: ids.assertion,
      right: ids.assertion,
      dependence: SourceDependence,
      basis: S.NonEmptyString,
      producedBy: ids.activity
    }).pipe(
      identity.annotate("DependenceAssessment", {
        description: "Lineage between two assertions; unknown is never treated as independent."
      })
    ),
    ReviewState
  }
}

const ReviewStateShape = S.TaggedUnion(reviewStateCases({ assertion: S.NonEmptyString, principal: S.NonEmptyString }))

/**
 * Read-only projection of the review union discriminants.
 *
 * **Details**
 *
 * The tags after `Proposed` are read from the review-state union itself, so a new review state is a new tag here
 * too. A read scope selects review records by them.
 *
 * **Example** (Selecting accepted review records)
 *
 * ```ts
 * import { ReviewTag } from "@beep/epistemics/Claim/ClaimModel"
 *
 * ReviewTag.is.Accepted("Accepted") // => true
 * ```
 *
 * @see {@link ReviewTag.Encoded} for the input alternatives including `"Proposed"` and `"Accepted"`
 * @category models
 */
export const ReviewTag = LiteralKit([
  "Proposed",
  ...Struct.keys(Struct.omit(ReviewStateShape.cases, ["Proposed"]))
]).pipe($I.annotate("ReviewTag", { description: "Read-only projection of the review union discriminants." }))

export type ReviewTag = typeof ReviewTag.Type

export declare namespace ReviewTag {
  /**
   * Encoded representation of {@link ReviewTag}.
   *
   * @see {@link ReviewTag} for the schema that distinguishes the cases including `"Proposed"` and `"Accepted"`
   * @category models
   */
  export type Encoded = "Proposed" | "Accepted" | "Rejected" | "Disputed" | "Retracted"
}
