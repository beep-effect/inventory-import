/**
 * A second binding of every schema factory, over local ids and a test composer: the factories hold no package id,
 * name each schema under the caller's composer, and keep their checks, digests and arbitraries.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import {
  makeClaimEvidenceBasis,
  makeClaimEvidenceReview,
  makeClaimEvidenceReviewStatus,
  makeReviewStatusFor
} from "@beep/epistemics/ClaimEvidenceReview/ClaimEvidenceReviewModel"
import {
  makeClaimProjectionView,
  makeClaimStateCounts
} from "@beep/epistemics/ClaimProjection/ClaimProjectionViewModel"
import { Confidence, ReportedConfidence } from "@beep/epistemics/Confidence"
import {
  makeBeliefVersionRef,
  makeContradictionArbitraries,
  makeContradictionAssessment,
  makeContradictionBehavior,
  makeContradictionBeliefPairs,
  makeContradictionCandidate,
  makeContradictionDispositionDecision,
  makeContradictionMatchBasis,
  makeContradictionProposals,
  makeContradictionVocabulary
} from "@beep/epistemics/Contradiction/ContradictionModel"
import {
  canonicalDetectionJsonResult,
  makeDetectionProposalId
} from "@beep/epistemics/ContradictionDetection/ContradictionDetectionBehavior"
import {
  makeContradictionDetectionSnapshot,
  makeContradictionDetectionVocabulary,
  makeDetectedContradiction,
  makeDetectionBelief
} from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
import { encodeEdgeEndpointKey, makeEdgeEndpoint } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
import { EvidencePosition, ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
import {
  makeEvidenceVerification,
  makeEvidenceVerificationManifestationKey
} from "@beep/epistemics/EvidenceVerification/EvidenceVerificationModel"
import {
  makeLogicalEdgeIdentity,
  makeLogicalEdgeKey
} from "@beep/epistemics/LogicalEdgeIdentity/LogicalEdgeIdentityModel"
import * as Identity from "@beep/identity/Identity"
import { PosixPath } from "@beep/schema/PosixPath"
import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

const $T = Identity.make("@beep/epistemics-test")
const $Other = Identity.make("@beep/epistemics-other")

const PartyClaimId = S.String.pipe(S.brand("PartyClaimId"))
const PartyEvidenceId = S.String.pipe(S.brand("PartyEvidenceId"))
const PartyEdgeVersionId = S.String.pipe(S.brand("PartyEdgeVersionId"))
const PartyPositiveInt = S.Int.check(S.isGreaterThan(0))

const identifierOf = (schema: S.Top): unknown => S.resolveAnnotations(schema)?.identifier
const decode =
  <Schema extends S.Top & { readonly DecodingServices: never }>(schema: Schema) =>
  (input: unknown): Schema["Type"] =>
    S.decodeUnknownResult(schema)(input).pipe(Result.getOrThrow)

const sourceDigest = SourceTextDigest.make("sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca")
const source = SourceTextIdentity.make({
  scopeRef: "project:example",
  sourceRef: "document:example",
  locator: PosixPath.make("documents/example.txt"),
  sourceDigest,
  textDigest: sourceDigest,
  extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
  normalizationVersion: "1"
})

const endpoints = makeEdgeEndpoint({
  identity: $T,
  ids: { candidateClaim: PartyClaimId, evidence: PartyEvidenceId }
})

const logicalIdentity = makeLogicalEdgeIdentity({ identity: $T, EdgeEndpoint: endpoints.EdgeEndpoint })
class PartyLogicalEdgeIdentity extends S.Opaque<PartyLogicalEdgeIdentity, { readonly brand: unique symbol }>()(
  logicalIdentity.LogicalEdgeIdentitySchema
) {}
const { logicalEdgeKey } = makeLogicalEdgeKey({
  LogicalEdgeIdentity: PartyLogicalEdgeIdentity,
  LogicalEdgeKey: logicalIdentity.LogicalEdgeKey
})

describe("second binding of the edge factories", () => {
  it("binds endpoints to local ids under its own identifiers", () => {
    const other = makeEdgeEndpoint({
      identity: $Other,
      ids: { candidateClaim: PartyClaimId, evidence: PartyEvidenceId }
    })
    const endpoint = decode(endpoints.EdgeEndpoint)({ kind: "Evidence", evidenceId: "e-1" })

    expect(encodeEdgeEndpointKey(endpoint)).toBe("evidence:e-1")
    expect(identifierOf(endpoints.EdgeEndpoint)).toBe("@beep/epistemics-test/EdgeEndpoint")
    expect(identifierOf(other.EdgeEndpoint)).not.toBe(identifierOf(endpoints.EdgeEndpoint))
  })

  it("digests logical edge identities independent of symmetric endpoint order", () => {
    const left = { kind: "Claim", claimId: "c-1" }
    const right = { kind: "Claim", claimId: "c-2" }
    const identityFor = (ends: { readonly source: unknown; readonly target: unknown }) =>
      PartyLogicalEdgeIdentity.make(
        decode(PartyLogicalEdgeIdentity)({
          evidenceScope: null,
          matterScope: null,
          orgScope: "party",
          qualifiers: {},
          relation: "Contradicts",
          source: ends.source,
          target: ends.target
        })
      )

    expect(Str.length(logicalEdgeKey(identityFor({ source: left, target: right })))).toBe(64)
    expect(logicalEdgeKey(identityFor({ source: left, target: right }))).toBe(
      logicalEdgeKey(identityFor({ source: right, target: left }))
    )
  })
})

describe("second binding of the evidence factories", () => {
  it("keys an evidence-verification manifestation over a local evidence id", () => {
    const schemas = makeEvidenceVerification({ identity: $T, ids: { evidence: PartyEvidenceId } })
    class Manifestation extends S.Opaque<Manifestation, { readonly brand: unique symbol }>()(
      schemas.EvidenceVerificationManifestationSchema
    ) {}
    const digest = makeEvidenceVerificationManifestationKey({
      EvidenceVerificationManifestation: Manifestation,
      EvidenceVerificationManifestationKey: schemas.EvidenceVerificationManifestationKey
    })
    const manifestation = Manifestation.make({
      evidenceId: PartyEvidenceId.make("e-1"),
      verifiedAnchor: TextAnchorVerificationReceipt.make({
        anchor: TextAnchor.make({ endChar: S.Natural.make(4), quote: "fact", startChar: S.Natural.make(0) }),
        source
      })
    })
    const key = digest.evidenceVerificationManifestationKey(manifestation)

    assertSuccess(Result.map(key, S.is(schemas.EvidenceVerificationManifestationKey)), true)
    assertSuccess(
      Result.flatMap(key, (stored) => digest.isEvidenceVerificationManifestationKey(manifestation, stored)),
      true
    )
  })

  it("folds claim projections over local claim references", () => {
    const { ClaimStateCountsSchema } = makeClaimStateCounts({ identity: $T })
    const { ClaimProjectionViewSchema } = makeClaimProjectionView({
      identity: $T,
      ClaimStateCounts: ClaimStateCountsSchema,
      claimRef: PartyClaimId
    })
    const view = decode(ClaimProjectionViewSchema)({
      total: 1,
      counts: { admitted: 1, candidate: 0, consistency_checked: 0, shape_valid: 0 },
      admittedKeys: ["c-1"]
    })

    expect(view.admittedKeys).toStrictEqual(["c-1"])
    expect(identifierOf(ClaimProjectionViewSchema)).toBe("@beep/epistemics-test/ClaimProjectionView")
  })

  it("decides review applicability over a local reviewer and claim reference", () => {
    const basisSchemas = makeClaimEvidenceBasis({ identity: $T, claimRef: PartyClaimId })
    const Basis = basisSchemas.ClaimEvidenceBasisSchema
    const reviewSchemas = makeClaimEvidenceReview({
      identity: $T,
      ClaimEvidenceBasis: Basis,
      reviewer: S.NonEmptyString
    })
    const Review = reviewSchemas.ClaimEvidenceReviewSchema
    const status = makeClaimEvidenceReviewStatus({
      identity: $T,
      ClaimEvidenceBasis: Basis,
      ClaimEvidenceReview: Review
    })
    const { reviewStatusFor } = makeReviewStatusFor({
      ClaimEvidenceBasis: Basis,
      ClaimEvidenceReview: Review,
      ClaimEvidenceReviewStatus: status.ClaimEvidenceReviewStatus
    })
    const basis = Basis.make({
      claimRef: PartyClaimId.make("c-1"),
      assertion: "The source states fact.",
      subject: "Example source",
      evidence: EvidencePosition.make({
        position: TextAnchor.make({ startChar: S.Natural.make(0), endChar: S.Natural.make(4), quote: "fact" }),
        extractorConfidence: ExtractorConfidence.cases.Present.make({
          value: ReportedConfidence.make({
            value: Confidence.make(0.82),
            method: "synthetic-fixture",
            producer: O.none()
          })
        })
      }),
      source
    })
    const review = Review.make({ basis, reviewedBy: "reviewer-1", reviewedAt: DateTime.makeUnsafe(0) })
    const verified = status.ClaimEvidenceVerification.cases.Verified.make({})
    const unverified = status.ClaimEvidenceVerification.cases.Unverified.make({ reason: "StaleSource" })

    assertTrue(status.ClaimEvidenceReviewStatus.guards.Pending(reviewStatusFor(basis, verified, O.none())))
    assertTrue(status.ClaimEvidenceReviewStatus.guards.Current(reviewStatusFor(basis, verified, O.some(review))))
    assertTrue(status.ClaimEvidenceReviewStatus.guards.Stale(reviewStatusFor(basis, unverified, O.some(review))))
  })
})

const vocabulary = makeContradictionVocabulary({ identity: $T })
const beliefRef = makeBeliefVersionRef({
  identity: $T,
  ids: { edgeVersion: PartyEdgeVersionId },
  positiveInt: PartyPositiveInt,
  LogicalEdgeKey: logicalIdentity.LogicalEdgeKey
})
class BeliefVersionRef extends S.Opaque<BeliefVersionRef, { readonly brand: unique symbol }>()(
  beliefRef.BeliefVersionRefSchema
) {}
const matchBasis = makeContradictionMatchBasis({ identity: $T, vocabulary, ids: { evidence: PartyEvidenceId } })
class MatchBasis extends S.Opaque<MatchBasis, { readonly brand: unique symbol }>()(
  matchBasis.ContradictionMatchBasisSchema
) {}
const beliefPairs = makeContradictionBeliefPairs({ identity: $T, BeliefVersionRef })
class BeliefPair extends S.Opaque<BeliefPair, { readonly brand: unique symbol }>()(
  beliefPairs.ContradictionBeliefPairSchema
) {}
class CanonicalPair extends S.Opaque<CanonicalPair, { readonly brand: unique symbol }>()(
  beliefPairs.CanonicalContradictionBeliefPairSchema
) {}
const proposals = makeContradictionProposals({ identity: $T, vocabulary, BeliefVersionRef })
class Proposal extends S.Opaque<Proposal, { readonly brand: unique symbol }>()(
  proposals.ContradictionResolutionProposalSchema
) {}
class ProposalContent extends S.Opaque<ProposalContent, { readonly brand: unique symbol }>()(
  proposals.ContradictionProposalContentSchema
) {}
const assessment = makeContradictionAssessment({ identity: $T, vocabulary, ContradictionResolutionProposal: Proposal })
class Assessment extends S.Opaque<Assessment, { readonly brand: unique symbol }>()(
  assessment.ContradictionAssessmentSchema
) {}
const candidate = makeContradictionCandidate({
  identity: $T,
  ContradictionAssessment: Assessment,
  ContradictionMatchBasis: MatchBasis,
  CanonicalContradictionBeliefPair: CanonicalPair
})
class Canonicalized extends S.Opaque<Canonicalized, { readonly brand: unique symbol }>()(
  candidate.CanonicalizedContradictionSchema
) {}
class CandidateContent extends S.Opaque<CandidateContent, { readonly brand: unique symbol }>()(
  candidate.ContradictionCandidateContentSchema
) {}
const behavior = makeContradictionBehavior({
  vocabulary,
  evidenceIdOrder: Order.String,
  BeliefVersionRef,
  ContradictionMatchBasisStruct: matchBasis.ContradictionMatchBasisStructSchema,
  ContradictionMatchBasis: MatchBasis,
  CanonicalContradictionBeliefPair: CanonicalPair,
  CanonicalizedContradiction: Canonicalized,
  encodeProposalContent: proposals.encodeProposalContent,
  encodeCandidateContent: candidate.encodeCandidateContent
})
const arbitraries = makeContradictionArbitraries({
  makeEvidenceId: (value: number) => PartyEvidenceId.make(`e-${value}`),
  BeliefVersionRef,
  ContradictionBeliefPairStruct: beliefPairs.ContradictionBeliefPairStructSchema,
  beliefsAreDistinct: beliefPairs.beliefsAreDistinct,
  ContradictionBeliefPair: BeliefPair,
  CanonicalContradictionBeliefPair: CanonicalPair,
  ContradictionMatchBasisStruct: matchBasis.ContradictionMatchBasisStructSchema,
  ContradictionMatchBasis: MatchBasis,
  ContradictionResolutionProposalStructArbitrary: proposals.ContradictionResolutionProposalStructArbitrary,
  ContradictionResolutionProposal: Proposal,
  proposalsShareId: assessment.proposalsShareId,
  ContradictionAssessment: Assessment,
  ContradictionCandidateInterval: candidate.ContradictionCandidateIntervalSchema,
  ContradictionCandidateContent: CandidateContent
})

const ref = (version: { readonly edgeVersionId: string; readonly key: string }) =>
  BeliefVersionRef.make({
    edgeVersionId: PartyEdgeVersionId.make(version.edgeVersionId),
    logicalKey: logicalIdentity.LogicalEdgeKey.make(Str.repeat(64)(version.key)),
    version: 1
  })

const evidenceIds = (values: A.NonEmptyReadonlyArray<string>) => A.map(values, (id) => PartyEvidenceId.make(id))

const failureMessage = <Value>(result: Result.Result<Value, S.SchemaError>): Result.Result<Value, string> =>
  Result.mapError(result, (error) => error.message)

const FIXED_SAMPLER_SEED_COUNT = 64
const SEED_THAT_EXHAUSTED_FILTERED_FACTS = 433213354620349

const refusedAt = <Value>(check: {
  readonly result: Result.Result<Value, S.SchemaError>
  readonly refusal: string
}): Result.Result<Value, boolean> => check.result.pipe(failureMessage, Result.mapError(Str.includes(check.refusal)))

const basisFor = (sides: {
  readonly left: A.NonEmptyReadonlyArray<string>
  readonly right: A.NonEmptyReadonlyArray<string>
}) =>
  MatchBasis.make({
    detector: "party-detector",
    detectorVersion: "1.0.0",
    evidenceDigest: behavior.contradictionEvidenceDigest(evidenceIds(sides.left), evidenceIds(sides.right)),
    kind: "IndependentEvidence",
    leftEvidenceIds: evidenceIds(sides.left),
    rightEvidenceIds: evidenceIds(sides.right)
  })

describe("second binding of the contradiction factories", () => {
  it("accepts only core detector versions in the match basis", () => {
    const basis = basisFor({ left: ["e-1"], right: ["e-2"] })
    const accepts = (detectorVersion: string) => S.is(MatchBasis)(Struct.assign(basis, { detectorVersion }))
    assertTrue(accepts("1.2.3"))
    assertFalse(accepts("1.2.3-rc.1"))
    assertFalse(accepts("1.2.3+sha"))
  })

  it("rejects a pair that references the same edge version", () => {
    const same = ref({ edgeVersionId: "v-1", key: "a" })
    assertFalse(S.is(BeliefPair)({ left: same, right: same }))
    assertTrue(S.is(BeliefPair)({ left: same, right: ref({ edgeVersionId: "v-2", key: "b" }) }))
  })

  it("canonicalizes submission order and keeps evidence bound to its side", () => {
    const first = ref({ edgeVersionId: "v-1", key: "a" })
    const second = ref({ edgeVersionId: "v-2", key: "b" })
    const basis = basisFor({ left: ["e-1"], right: ["e-2"] })
    expect(behavior.contradictionCandidateKey({ left: first, right: second }, basis)).toBe(
      "68bfb46e8bb3b0cf3b4ca5b89d94f2a1d15ea01e453dcd3bd931e3c4183949a0"
    )
    const forward = behavior.canonicalizeContradiction({ left: first, right: second }, basis)
    const reversed = behavior.canonicalizeContradiction({ left: second, right: first }, basis)

    expect(forward.pair.left.edgeVersionId).toBe("v-1")
    expect(reversed.pair.left.edgeVersionId).toBe("v-1")
    expect(reversed.matchBasis.leftEvidenceIds).toStrictEqual(["e-2"])
    expect(behavior.contradictionCandidateKey({ left: first, right: second }, basis)).toBe(
      behavior.contradictionCandidateKey({ left: second, right: first }, basisFor({ left: ["e-2"], right: ["e-1"] }))
    )
  })

  it("digests evidence sets independent of the order ids were supplied in", () => {
    expect(behavior.contradictionEvidenceDigest(evidenceIds(["e-2", "e-1"]), evidenceIds(["e-3"]))).toBe(
      behavior.contradictionEvidenceDigest(evidenceIds(["e-1", "e-2"]), evidenceIds(["e-3"]))
    )
  })

  it("rejects a disposition decision that names a malformed proposal id", () => {
    const { ContradictionDispositionDecision } = makeContradictionDispositionDecision({
      identity: $T,
      vocabulary,
      ids: { edgeVersion: PartyEdgeVersionId }
    })
    assertTrue(S.is(ContradictionDispositionDecision)({ status: "Rejected", reason: "Duplicate." }))
    assertFalse(
      S.is(ContradictionDispositionDecision)({
        status: "Superseded",
        formerEdgeVersionId: "v-1",
        proposalDigest: "not-a-digest",
        proposalId: "not-an-id",
        reason: "Approved.",
        replacementEdgeVersionId: "v-2"
      })
    )
  })

  it.effect(
    "generates candidate content its bound class accepts and seals it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const samples = yield* Arbitrary.sampleEffect(arbitraries.ContradictionCandidateContentArbitrary, { count: 10 })
      A.forEach(samples, (content) => {
        assertTrue(S.is(CandidateContent)(content))
        behavior.contradictionCandidateDigest(content).pipe(
          failureMessage,
          Result.match({
            onSuccess: (digest) => expect(digest).toMatch(/^[0-9a-f]{64}$/),
            onFailure: (message) =>
              expect(
                message,
                "this binding's ids are free S.String, so a sample can hold an unpaired surrogate, which the seal refuses typed"
              ).toMatch(/LoneSurrogate at "\//)
          })
        )
      })
      const matchBases = yield* Arbitrary.sampleEffect(arbitraries.ContradictionMatchBasisArbitrary, { count: 10 })
      A.forEach(matchBases, (basis) => assertTrue(S.is(MatchBasis)(basis)))
    })
  )

  it.effect(
    "samples candidate content on fixed seeds without exhausting the generator",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const seeds = A.prepend(A.makeBy(FIXED_SAMPLER_SEED_COUNT, Num.increment), SEED_THAT_EXHAUSTED_FILTERED_FACTS)
      for (const seed of seeds) {
        const samples = yield* Arbitrary.sampleEffect(arbitraries.ContradictionCandidateContentArbitrary, {
          count: 10,
          seed
        })
        expect(
          A.every(samples, S.is(CandidateContent)),
          "the fact arbitrary constructs well-formed facts; filtering the checked schema exhausted this sampler"
        ).toBe(true)
      }
      const facts = yield* Arbitrary.sampleEffect(vocabulary.ContradictionProposalFactArbitrary, {
        count: 200,
        seed: 1
      })
      expect(A.every(facts, S.is(vocabulary.ContradictionProposalFact))).toBe(true)
    })
  )

  it.effect(
    "seals proposal content and hashes detection proposals over local ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const sampled = yield* Arbitrary.sampleEffect(arbitraries.ContradictionResolutionProposalArbitrary, {
        count: 1
      })
      expect(A.length(sampled)).toBe(1)
      const content = ProposalContent.make({
        fact: { value: 1 },
        losingBelief: ref({ edgeVersionId: "v-1", key: "a" }),
        proposalId: vocabulary.ContradictionProposalId.make(Str.repeat(64)("c")),
        rationale: "The signed amendment controls.",
        validFrom: DateTime.makeUnsafe(0),
        validTo: O.none()
      })
      expect(behavior.contradictionProposalDigest(content)).toStrictEqual(
        Result.succeed("43b5e5da0c967d6ba0e5dc450d5a6391fff036b6aeb75b782cd60a26aefdf2f5")
      )

      const { detectionProposalId } = makeDetectionProposalId({
        contradiction: vocabulary,
        BeliefVersionRef,
        ContradictionProposalContent: ProposalContent
      })
      const fact = { subject: "s", predicate: "p", value: "A", polarity: "Asserted" }
      const first = detectionProposalId(ref({ edgeVersionId: "v-1", key: "a" }), fact)
      pipe(first, Result.isSuccess, assertTrue)
      expect(first).toStrictEqual(detectionProposalId(ref({ edgeVersionId: "v-1", key: "a" }), fact))
    })
  )

  it("fails typed, in the SchemaError channel, instead of sealing an unpaired surrogate", () => {
    const content = ProposalContent.make({
      fact: { value: 1 },
      losingBelief: ref({ edgeVersionId: "v-\ud800", key: "a" }),
      proposalId: vocabulary.ContradictionProposalId.make(Str.repeat(64)("c")),
      rationale: "The signed amendment controls.",
      validFrom: DateTime.makeUnsafe(0),
      validTo: O.none()
    })
    const { detectionProposalId } = makeDetectionProposalId({
      contradiction: vocabulary,
      BeliefVersionRef,
      ContradictionProposalContent: ProposalContent
    })

    assertFailure(
      refusedAt({
        result: behavior.contradictionProposalDigest(content),
        refusal: 'LoneSurrogate at "/losingBelief/edgeVersionId"'
      }),
      true
    )
    assertFailure(
      refusedAt({
        result: detectionProposalId(ref({ edgeVersionId: "v-1", key: "a" }), { subject: "s", value: "\udc00" }),
        refusal: 'LoneSurrogate at "/fact/value"'
      }),
      true
    )
  })

  it("canonicalDetectionJsonResult returns canonical JSON and the owner's refusal", () => {
    assertSuccess(canonicalDetectionJsonResult({ b: 1, a: [true, null] }), '{"a":[true,null],"b":1}')
    assertFailure(
      refusedAt({ result: canonicalDetectionJsonResult({ a: "\ud800" }), refusal: 'LoneSurrogate at "/a"' }),
      true
    )
  })

  it("validates detection beliefs, snapshots and detected contradictions", () => {
    const detectionVocabulary = makeContradictionDetectionVocabulary({ identity: $T })
    const belief = makeDetectionBelief({
      identity: $T,
      vocabulary: detectionVocabulary,
      BeliefVersionRef,
      ContradictionMatchBasis: MatchBasis,
      ContradictionProposalContent: ProposalContent
    })
    class DetectionBelief extends S.Opaque<DetectionBelief, { readonly brand: unique symbol }>()(
      belief.DetectionBeliefSchema
    ) {}
    const snapshot = makeContradictionDetectionSnapshot({
      identity: $T,
      vocabulary: detectionVocabulary,
      DetectionBelief
    })
    const detected = makeDetectedContradiction({
      identity: $T,
      contradiction: vocabulary,
      ContradictionCandidateContent: CandidateContent
    })
    const encodedBelief = {
      ref: { edgeVersionId: "v-1", logicalKey: Str.repeat(64)("a"), version: 1 },
      subject: "s",
      predicate: "p",
      value: "A",
      polarity: "Asserted",
      evidenceIds: ["e-1"],
      validFrom: 0,
      validTo: null
    }

    assertTrue(S.is(DetectionBelief)(decode(DetectionBelief)(encodedBelief)))
    pipe(
      S.decodeUnknownResult(DetectionBelief)({ ...encodedBelief, validFrom: 10, validTo: 5 }),
      Result.isFailure,
      assertTrue
    )
    pipe(
      S.decodeUnknownResult(snapshot.ContradictionDetectionSnapshotSchema)({
        beliefs: [encodedBelief, encodedBelief],
        singleValuedPredicates: []
      }),
      Result.isFailure,
      assertTrue
    )
    expect(R.keys(detected.DetectedContradictionSchema.fields)).toContain("candidateDigest")
  })
})

describe("second binding schema laws", () => {
  it.effect.prop(
    "round-trips schema-derived endpoints and keys them by kind",
    [Arbitrary.schema(endpoints.EdgeEndpoint)],
    Effect.fnUntraced(function* ([endpoint]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(endpoints.EdgeEndpoint)(endpoint)
      const decoded = yield* S.decodeEffect(endpoints.EdgeEndpoint)(encoded)
      expect(S.toEquivalence(endpoints.EdgeEndpoint)(decoded, endpoint)).toBe(true)
      // The stored key keeps its own lower-case word for each kind.
      const keyWord = { Claim: "claim", Evidence: "evidence", Entity: "entity", Observation: "observation" }
      assertTrue(Str.startsWith(`${keyWord[endpoint.kind]}:`)(encodeEdgeEndpointKey(endpoint)))
    })
  )
})
