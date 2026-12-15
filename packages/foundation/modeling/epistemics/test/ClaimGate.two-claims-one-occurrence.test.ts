import { expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { AdmissionRefused } from "@beep/epistemics/Admission"
import { makeClaimReview } from "@beep/epistemics/Claim/ClaimModel"
import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
import {
  makeClaimEvidenceBasis,
  makeClaimEvidenceReview,
  makeClaimEvidenceReviewStatus,
  makeReviewStatusFor
} from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
import { EvidencePosition, ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

import type { FixtureError } from "./support/Admissions.ts"
import { fixture, flow, requestFor } from "./support/Admissions.ts"
import { $T } from "./support/identity.ts"

const basisVocabulary = makeClaimEvidenceBasis({ identity: $T, claimRef: ClaimId })
const Basis = basisVocabulary.ClaimEvidenceBasisSchema
const approvalVocabulary = makeClaimEvidenceReview({
  identity: $T,
  ClaimEvidenceBasis: Basis,
  reviewer: S.NonEmptyString
})
const Approval = approvalVocabulary.ClaimEvidenceReviewSchema
const reviewStatusVocabulary = makeClaimEvidenceReviewStatus({
  identity: $T,
  ClaimEvidenceBasis: Basis,
  ClaimEvidenceReview: Approval
})
const { reviewStatusFor } = makeReviewStatusFor({
  ClaimEvidenceBasis: Basis,
  ClaimEvidenceReview: Approval,
  ClaimEvidenceReviewStatus: reviewStatusVocabulary.ClaimEvidenceReviewStatus
})
const reviewVocabulary = makeClaimReview({
  identity: $T,
  ids: { assertion: S.NonEmptyString, activity: S.NonEmptyString, principal: S.NonEmptyString }
})
class ReviewedEvidence extends S.Opaque<ReviewedEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    claim: ClaimId,
    receipt: TextAnchorVerificationReceipt,
    review: reviewVocabulary.ReviewState
  }).pipe($T.annotate("ReviewedEvidence", { description: "Claim-local synthetic evidence and independent review." }))
) {}

it.layer(Digest.layerWebCrypto, { timeout: "10 seconds" })("claim-local evidence at a shared occurrence", (it) => {
  it.effect(
    "L4-2 the admission gate and review records keep two claims at one occurrence separate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError, Digest.Digest> {
      const value = yield* fixture()
      expect(value.a.claim).not.toBe(value.b.claim)
      expect(value.a.core.supportAtCreation).toEqual(value.b.core.supportAtCreation)
      const request = requestFor(value)
      const accepted = yield* flow.admit(request)
      const rejected = yield* flow.admit({ ...request, record: value.b })
      assertTrue(flow.AdmissionResult.guards.Admitted(accepted))
      assertTrue(flow.AdmissionResult.guards.Refused(rejected))
      assertTrue(AdmissionRefused.guards.InvalidBinding(rejected.refusal))
      expect(rejected.refusal.claim).toBe(value.b.claim)
      const evidence = EvidencePosition.make({
        position: value.receipt.anchor,
        extractorConfidence: ExtractorConfidence.cases.Absent.make({ reason: "not-assessed" })
      })
      const basisA = Basis.make({
        claimRef: value.a.claim,
        assertion: value.a.core.proposition.text,
        subject: value.source.sourceRef,
        evidence,
        source: value.source
      })
      const basisB = Basis.make({
        claimRef: value.b.claim,
        assertion: value.b.core.proposition.text,
        subject: value.source.sourceRef,
        evidence,
        source: value.source
      })
      const approval = Approval.make({ basis: basisA, reviewedBy: "human", reviewedAt: DateTime.makeUnsafe(30) })
      const verified = reviewStatusVocabulary.ClaimEvidenceVerification.cases.Verified.make({})
      const Status = reviewStatusVocabulary.ClaimEvidenceReviewStatus
      assertTrue(Status.guards.Current(reviewStatusFor(basisA, verified, O.some(approval))))
      const stale = reviewStatusFor(basisB, verified, O.some(approval))
      assertTrue(Status.guards.Stale(stale))
      expect(stale.reason).toBe("BasisChanged")
      const disposition = {
        reviewer: "human",
        basis: Str.repeat(64)("a"),
        reviewedAt: DateTime.makeUnsafe(30)
      }
      const left = ReviewedEvidence.make({
        claim: value.a.claim,
        receipt: value.receipt,
        review: reviewVocabulary.ReviewState.cases.Accepted.make({
          disposition: { ...disposition, disposition: "Accepted", reason: "The exact proposition was approved." }
        })
      })
      const right = ReviewedEvidence.make({
        claim: value.b.claim,
        receipt: value.receipt,
        review: reviewVocabulary.ReviewState.cases.Rejected.make({
          disposition: {
            ...disposition,
            disposition: "Rejected",
            reason: "The occurrence does not authorize this proposition."
          }
        })
      })
      const byClaim = HashMap.make([left.claim, left], [right.claim, right])
      expect(HashMap.size(byClaim)).toBe(2)
      assertSome(HashMap.get(byClaim, value.a.claim), left)
      assertSome(HashMap.get(byClaim, value.b.claim), right)
      expect(left.receipt).toEqual(right.receipt)
      assertTrue(reviewVocabulary.ReviewState.guards.Accepted(left.review))
      expect(left.review.disposition.reason).toBe("The exact proposition was approved.")
      assertTrue(reviewVocabulary.ReviewState.guards.Rejected(right.review))
      expect(right.review.disposition.reason).toBe("The occurrence does not authorize this proposition.")
    })
  )
})
