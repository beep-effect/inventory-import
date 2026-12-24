/**
 * Human review of one exact claim and evidence basis, and whether a retained approval still applies to the evidence
 * as it stands now.
 *
 * **Details**
 *
 * Source verification and human approval are separate facts: an approval applies only while its basis is unchanged
 * and the source still verifies, and a stale approval is kept as history with the reason it no longer applies.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { VerifiedTextAnchorErrorReason } from "@beep/text/VerifiedTextAnchor"

import { EvidencePosition } from "../EvidencePosition.schema.ts"
import type { SchemaIdentity } from "../Factory/FactoryModel.ts"
import { $I } from "../internal/identity.ts"

/**
 * Reason a historical approval cannot apply to the current evidence.
 *
 * **Example** (Reading a staleness reason)
 *
 * ```ts
 * import { ReviewStalenessReason } from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
 *
 * ReviewStalenessReason.is.BasisChanged("BasisChanged") // => true
 * ```
 *
 * @see {@link ReviewStalenessReason.Encoded} for the input alternatives `"BasisChanged"` and `"SourceUnverified"`
 * @category models
 */
export const ReviewStalenessReason = LiteralKit(["BasisChanged", "SourceUnverified"]).pipe(
  $I.annotate("ReviewStalenessReason", {
    description: "Reason a historical approval cannot apply to the current evidence."
  })
)

export type ReviewStalenessReason = typeof ReviewStalenessReason.Type

export declare namespace ReviewStalenessReason {
  /**
   * Encoded representation of {@link ReviewStalenessReason}.
   *
   * @see {@link ReviewStalenessReason} for the schema that distinguishes the cases `"BasisChanged"` and `"SourceUnverified"`
   * @category models
   */
  export type Encoded = "BasisChanged" | "SourceUnverified"
}

/**
 * Builds the claim evidence basis schema over a caller-supplied claim reference schema.
 *
 * **Details**
 *
 * The basis is the exact assertion, subject, evidence span and scoped source identity a person reviews; an approval
 * binds to all of it at once.
 *
 * **Example** (Binding a review basis)
 *
 * ```ts
 * import { makeClaimEvidenceBasis } from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const { ClaimEvidenceBasisSchema } = makeClaimEvidenceBasis({
 *   identity: Identity.make("@beep/scratch"),
 *   claimRef: S.String
 * })
 *
 * R.keys(ClaimEvidenceBasisSchema.fields) // => ["claimRef", "assertion", "subject", "evidence", "source"]
 * ```
 *
 * @category constructors
 */
export const makeClaimEvidenceBasis = <ClaimRef extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly claimRef: ClaimRef
}) => ({
  ClaimEvidenceBasisSchema: S.Struct({
    claimRef: config.claimRef.annotateKey({ description: "The claim under review." }),
    assertion: S.NonEmptyString.annotateKey({ description: "The exact assertion presented for review." }),
    subject: S.NonEmptyString.annotateKey({ description: "The subject the assertion is about." }),
    evidence: EvidencePosition.pipe(S.annotateKey({ description: "The exact evidence span presented for review." })),
    source: SourceTextIdentity.pipe(S.annotateKey({ description: "The scoped identity of the source text." }))
  }).pipe(
    config.identity.annotate("ClaimEvidenceBasis", {
      description: "Exact assertion, subject, evidence span, and scoped source identity presented for human review."
    })
  )
})

/**
 * Builds the claim evidence review schema over caller-supplied basis and reviewer schemas.
 *
 * **Example** (Binding a review)
 *
 * ```ts
 * import {
 *   makeClaimEvidenceBasis,
 *   makeClaimEvidenceReview
 * } from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ClaimEvidenceBasisSchema } = makeClaimEvidenceBasis({ identity, claimRef: S.String })
 * const { ClaimEvidenceReviewSchema } = makeClaimEvidenceReview({
 *   identity,
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   reviewer: S.NonEmptyString
 * })
 *
 * R.keys(ClaimEvidenceReviewSchema.fields) // => ["basis", "reviewedBy", "reviewedAt"]
 * ```
 *
 * @category constructors
 */
export const makeClaimEvidenceReview = <Basis extends S.Top, Reviewer extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly ClaimEvidenceBasis: Basis
  readonly reviewer: Reviewer
}) => ({
  ClaimEvidenceReviewSchema: S.Struct({
    basis: config.ClaimEvidenceBasis.annotateKey({ description: "The exact basis the person approved." }),
    reviewedBy: config.reviewer.annotateKey({ description: "The person who approved the basis." }),
    reviewedAt: S.DateTimeUtcFromMillis.annotateKey({ description: "When the basis was approved." })
  }).pipe(
    config.identity.annotate("ClaimEvidenceReview", {
      description: "Human approval of one exact claim and evidence basis; retained as history when that basis changes."
    })
  )
})

/**
 * Builds the verification, review status and explanation schemas over caller-bound basis and review schemas.
 *
 * **Details**
 *
 * Returns `ClaimEvidenceVerification` (`Verified`, or `Unverified` with the text package's failure reason),
 * `ClaimEvidenceReviewStatus` (`Pending`, `Current` with its review, or `Stale` with its review and a
 * {@link ReviewStalenessReason}) and `ClaimEvidenceExplanationSchema`, the read model that puts them side by side.
 *
 * **Example** (Binding the review status)
 *
 * ```ts
 * import {
 *   makeClaimEvidenceBasis,
 *   makeClaimEvidenceReview,
 *   makeClaimEvidenceReviewStatus
 * } from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ClaimEvidenceBasisSchema } = makeClaimEvidenceBasis({ identity, claimRef: S.String })
 * const { ClaimEvidenceReviewSchema } = makeClaimEvidenceReview({
 *   identity,
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   reviewer: S.NonEmptyString
 * })
 * const { ClaimEvidenceReviewStatus } = makeClaimEvidenceReviewStatus({
 *   identity,
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   ClaimEvidenceReview: ClaimEvidenceReviewSchema
 * })
 *
 * ClaimEvidenceReviewStatus.cases.Pending.make({})._tag // => "Pending"
 * ```
 *
 * @category constructors
 */
export const makeClaimEvidenceReviewStatus = <Basis extends S.Top, Review extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly ClaimEvidenceBasis: Basis
  readonly ClaimEvidenceReview: Review
}) => {
  const { identity, ClaimEvidenceBasis, ClaimEvidenceReview } = config

  const ClaimEvidenceVerification = S.TaggedUnion({
    Verified: {},
    Unverified: { reason: VerifiedTextAnchorErrorReason }
  }).pipe(
    identity.annotate("ClaimEvidenceVerification", {
      description: "Current exact-source verification result, separate from any human approval."
    })
  )

  const ClaimEvidenceReviewStatus = S.TaggedUnion({
    Pending: {},
    Current: { review: ClaimEvidenceReview },
    Stale: { review: ClaimEvidenceReview, reason: ReviewStalenessReason }
  }).pipe(
    identity.annotate("ClaimEvidenceReviewStatus", {
      description: "Pending human review, a current approval, or a retained approval whose basis is stale."
    })
  )

  return {
    ClaimEvidenceVerification,
    ClaimEvidenceReviewStatus,
    ClaimEvidenceExplanationSchema: S.Struct({
      basis: ClaimEvidenceBasis.annotateKey({ description: "The basis being explained." }),
      currentSource: SourceTextIdentity.pipe(
        S.annotateKey({ description: "The identity of the source text as it stands now." })
      ),
      sourceText: S.String.annotateKey({ description: "The source text as it stands now." }),
      verification: ClaimEvidenceVerification.annotateKey({
        description: "Whether the evidence still verifies against the current source."
      }),
      review: ClaimEvidenceReviewStatus.annotateKey({
        description: "Whether a human approval applies to the current evidence."
      })
    }).pipe(
      identity.annotate("ClaimEvidenceExplanation", {
        description:
          "Read model explaining an assertion, its exact source evidence, and the applicability of human review."
      })
    )
  }
}

/**
 * A verified source, or an unverified one with the text package's reason.
 *
 * @category models
 */
export interface ClaimEvidenceVerified {
  readonly _tag: "Verified"
}

/**
 * An evidence anchor that no longer verifies, with the reason.
 *
 * @category models
 */
export interface ClaimEvidenceUnverified {
  readonly _tag: "Unverified"
  readonly reason: VerifiedTextAnchorErrorReason
}

/**
 * The structural view of any bound claim evidence verification result.
 *
 * @category models
 */
export type ClaimEvidenceVerificationShape = ClaimEvidenceVerified | ClaimEvidenceUnverified

/**
 * Builds the function that decides whether a retained approval applies to the current evidence.
 *
 * **Details**
 *
 * `reviewStatusFor(basis, verification, review)` is `Pending` with no review; `Stale` with `BasisChanged` when the
 * review's basis differs from the current one; `Stale` with `SourceUnverified` when the basis matches but the source
 * no longer verifies; otherwise `Current`. Basis equality is the basis schema's own equivalence.
 *
 * **Example** (Deciding a review status)
 *
 * ```ts
 * import {
 *   makeClaimEvidenceBasis,
 *   makeClaimEvidenceReview,
 *   makeClaimEvidenceReviewStatus,
 *   makeReviewStatusFor
 * } from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
 * import { EvidencePosition, ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
 * import * as Identity from "@beep/identity/Identity"
 * import { PosixPath } from "@beep/schema/PosixPath"
 * import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ClaimEvidenceBasisSchema } = makeClaimEvidenceBasis({ identity, claimRef: S.String })
 * const { ClaimEvidenceReviewSchema } = makeClaimEvidenceReview({
 *   identity,
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   reviewer: S.NonEmptyString
 * })
 * const { ClaimEvidenceReviewStatus, ClaimEvidenceVerification } = makeClaimEvidenceReviewStatus({
 *   identity,
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   ClaimEvidenceReview: ClaimEvidenceReviewSchema
 * })
 * const { reviewStatusFor } = makeReviewStatusFor({
 *   ClaimEvidenceBasis: ClaimEvidenceBasisSchema,
 *   ClaimEvidenceReview: ClaimEvidenceReviewSchema,
 *   ClaimEvidenceReviewStatus
 * })
 *
 * const sourceDigest = SourceTextDigest.make(
 *   "sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca"
 * )
 * const basis = ClaimEvidenceBasisSchema.make({
 *   claimRef: "c-1",
 *   assertion: "The source states fact.",
 *   subject: "Example source",
 *   evidence: EvidencePosition.make({
 *     position: TextAnchor.make({ startChar: S.Natural.make(0), endChar: S.Natural.make(4), quote: "fact" }),
 *     extractorConfidence: ExtractorConfidence.cases.Absent.make({ reason: "not-assessed" })
 *   }),
 *   source: SourceTextIdentity.make({
 *     scopeRef: "project:example",
 *     sourceRef: "document:example",
 *     locator: PosixPath.make("documents/example.txt"),
 *     sourceDigest,
 *     textDigest: sourceDigest,
 *     extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
 *     normalizationVersion: "1"
 *   })
 * })
 * const verified = ClaimEvidenceVerification.cases.Verified.make({})
 * ClaimEvidenceReviewStatus.guards.Pending(reviewStatusFor(basis, verified, O.none())) // => true
 * ```
 *
 * @category constructors
 */
export const makeReviewStatusFor = <
  Basis extends S.Top,
  Review extends S.Top & { readonly Type: { readonly basis: Basis["Type"] } },
  Status extends S.Top & {
    readonly cases: {
      readonly Pending: { readonly make: (input: {}) => Status["Type"] }
      readonly Current: { readonly make: (input: { readonly review: Review["Type"] }) => Status["Type"] }
      readonly Stale: {
        readonly make: (input: {
          readonly review: Review["Type"]
          readonly reason: ReviewStalenessReason
        }) => Status["Type"]
      }
    }
  }
>(config: {
  readonly ClaimEvidenceBasis: Basis
  readonly ClaimEvidenceReview: Review
  readonly ClaimEvidenceReviewStatus: Status
}) => {
  const { ClaimEvidenceBasis, ClaimEvidenceReviewStatus } = config
  const sameBasis = S.toEquivalence(ClaimEvidenceBasis)

  const reviewStatusFor: {
    (
      verification: ClaimEvidenceVerificationShape,
      review: O.Option<Review["Type"]>
    ): (basis: Basis["Type"]) => Status["Type"]
    (
      basis: Basis["Type"],
      verification: ClaimEvidenceVerificationShape,
      review: O.Option<Review["Type"]>
    ): Status["Type"]
  } = dual(3, (basis: Basis["Type"], verification: ClaimEvidenceVerificationShape, review: O.Option<Review["Type"]>) =>
    O.match(review, {
      onNone: () => ClaimEvidenceReviewStatus.cases.Pending.make({}),
      onSome: (retained) =>
        sameBasis(basis, retained.basis)
          ? Match.valueTags(verification, {
              Unverified: () =>
                ClaimEvidenceReviewStatus.cases.Stale.make({ review: retained, reason: "SourceUnverified" }),
              Verified: () => ClaimEvidenceReviewStatus.cases.Current.make({ review: retained })
            })
          : ClaimEvidenceReviewStatus.cases.Stale.make({ review: retained, reason: "BasisChanged" })
    })
  )

  return { reviewStatusFor }
}
