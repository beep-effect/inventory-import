/**
 * The schema factories of contradiction candidates: belief references, belief pairs, proposals, assessments,
 * candidate content, behaviour and arbitraries.
 *
 * **Details**
 *
 * A binding builds the vocabulary once, then each stage over the classes the previous stages produced. Each stage
 * returns plain annotated schemas; the binding declares its own `S.Opaque` classes over them, so every class keeps a
 * nominal type and the caller's identities.
 *
 * @packageDocumentation
 */

import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as Equivalence from "effect/Equivalence"
import { dual, flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { Sha256Hex } from "@beep/schema/Sha256"
import { SemVer } from "@beep/semver/SemVer"

import { Confidence } from "../Confidence.schema.ts"
import type { FieldSchema, IdentityConfig, KeyedFieldSchema, SchemaIdentity } from "../Factory/FactoryModel.ts"
import { canonicalJsonResult } from "../internal/canonicalJson.ts"

const TrimmedText = S.String.pipe(S.decodeTo(S.NonEmptyString, SchemaTransformation.trim()))

/**
 * The most evidence identifiers kept on either side of one contradiction.
 *
 * @category constants
 */
export const CONTRADICTION_EVIDENCE_SET_MAX_COUNT = 32

/**
 * The most UTF-16 code units a contradiction detector identity may hold.
 *
 * @category constants
 */
export const CONTRADICTION_DETECTOR_MAX_LENGTH = 256

/**
 * The most characters a detector-supplied proposal rationale may hold.
 *
 * @category constants
 */
export const CONTRADICTION_PROPOSAL_RATIONALE_MAX_LENGTH = 2_000

/**
 * The most canonical UTF-8 bytes one replacement fact may hold.
 *
 * @category constants
 */
export const CONTRADICTION_PROPOSAL_FACT_MAX_BYTES = 64 * 1_024

/**
 * The most proposals kept for one contradiction candidate.
 *
 * @category constants
 */
export const CONTRADICTION_PROPOSAL_MAX_COUNT = 32

/**
 * The most characters a normalised contradiction review reason may hold.
 *
 * @category constants
 */
export const CONTRADICTION_REVIEW_REASON_MAX_LENGTH = 2_000

const CONTRADICTION_PROPOSAL_FACT_MAX_DEPTH = 32
const CONTRADICTION_PROPOSAL_FACT_MAX_NODES = 4_096

interface ProposalFactNode {
  readonly depth: number
  readonly value: S.Json
}

const isJsonArray = (value: S.Json): value is S.JsonArray => A.isArray(value)

const isJsonObject = (value: S.Json): value is S.JsonObject => P.isObject(value)

const proposalFactObjectEntries = (value: S.Json): ReadonlyArray<readonly [string, S.Json]> =>
  isJsonObject(value) ? R.toEntries(value) : A.empty()

const proposalFactTextCodeUnits = (node: {
  readonly value: S.Json
  readonly objectEntries: ReadonlyArray<readonly [string, S.Json]>
}): number =>
  (P.isString(node.value) ? Str.length(node.value) : 0) +
  A.reduce(node.objectEntries, 0, (total, [key]) => total + Str.length(key))

// The fact arbitrary builds well-formed JSON rather than filtering the checked fact schema: an unpaired surrogate is
// the one thing generated JSON holds that the fact check refuses, and discarding those samples exhausted samplers.
const wellFormedProposalFactText: (text: string) => string = Str.replaceAll(/\p{Surrogate}/gu, "�")

const wellFormedProposalFactJson = (value: S.Json): S.Json => {
  if (P.isString(value)) {
    return wellFormedProposalFactText(value)
  }
  if (isJsonArray(value)) {
    return A.map(value, wellFormedProposalFactJson)
  }
  return isJsonObject(value) ? wellFormedProposalFactObject(value) : value
}

const wellFormedProposalFactObject = (fact: S.JsonObject): S.JsonObject =>
  R.fromEntries(
    A.map(proposalFactObjectEntries(fact), ([key, child]) => [
      wellFormedProposalFactText(key),
      wellFormedProposalFactJson(child)
    ])
  )

const proposalFactChildren = (node: {
  readonly value: S.Json
  readonly objectEntries: ReadonlyArray<readonly [string, S.Json]>
}): ReadonlyArray<S.Json> => (isJsonArray(node.value) ? node.value : A.map(node.objectEntries, ([, child]) => child))

const isBoundedProposalFact = (fact: S.JsonObject): boolean => {
  const pending: Array<ProposalFactNode> = [{ depth: 0, value: fact }]
  let cursor = 0
  let minimumTextCodeUnits = 0

  while (cursor < A.length(pending)) {
    const current = A.getUnsafe(pending, cursor)
    if (current.depth > CONTRADICTION_PROPOSAL_FACT_MAX_DEPTH) {
      return false
    }
    cursor += 1

    const objectEntries = proposalFactObjectEntries(current.value)
    minimumTextCodeUnits += proposalFactTextCodeUnits({ value: current.value, objectEntries })
    if (minimumTextCodeUnits > CONTRADICTION_PROPOSAL_FACT_MAX_BYTES) {
      return false
    }

    const children = proposalFactChildren({ value: current.value, objectEntries })
    if (A.length(pending) + A.length(children) > CONTRADICTION_PROPOSAL_FACT_MAX_NODES) {
      return false
    }
    for (const value of children) {
      pending.push({ depth: current.depth + 1, value })
    }
  }

  return Result.match(JsoncFingerprint.canonicalizeResult(fact), {
    onFailure: () => false,
    onSuccess: (canonical) => utf8ToBytes(canonical).byteLength <= CONTRADICTION_PROPOSAL_FACT_MAX_BYTES
  })
}

const validIntervalIsOrdered = Order.isLessThan(DateTime.Order)

/**
 * The title and description a valid-interval check is annotated with.
 *
 * @category models
 */
export interface ValidIntervalCheckAnnotations {
  readonly title: string
  readonly description: string
}

/**
 * The half-open valid interval every contradiction-shaped payload carries: an inclusive start and, when known, an
 * exclusive end.
 *
 * @category models
 */
export interface ContradictionValidInterval {
  readonly validFrom: DateTime.Utc
  readonly validTo: O.Option<DateTime.Utc>
}

/**
 * The shared half-open valid-interval check of contradiction payloads.
 *
 * **Details**
 *
 * Every contradiction-shaped payload (resolution proposal, candidate content, detection belief) carries the same
 * `validFrom`/`validTo` invariant; this factory is the one source of that check. A present end must come after the
 * start.
 *
 * **Example** (Checking an interval with no end)
 *
 * ```ts
 * import { makeValidIntervalCheck } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const check = makeValidIntervalCheck({ title: "Example interval", description: "Checks the example interval." })
 * const Interval = S.Struct({ validFrom: S.DateTimeUtc, validTo: S.Option(S.DateTimeUtc) }).check(check)
 * S.is(Interval)({ validFrom: DateTime.makeUnsafe(0), validTo: O.none() }) // => true
 * ```
 *
 * @category constructors
 */
export const makeValidIntervalCheck = (annotations: ValidIntervalCheckAnnotations) =>
  S.makeFilter(
    ({ validFrom, validTo }: ContradictionValidInterval) =>
      O.exists(validTo, (upperBound) => !validIntervalIsOrdered(validFrom, upperBound))
        ? "Expected validFrom to be earlier than validTo when validTo is present."
        : undefined,
    { title: annotations.title, description: annotations.description }
  )

/**
 * The fields of any bound belief version reference that contradiction checks and seals read.
 *
 * **Example** (Typing a belief reference)
 *
 * ```ts
 * import type { BeliefVersionRefShape } from "@beep/epistemics/Contradiction/ContradictionModel"
 *
 * const ref: BeliefVersionRefShape = { edgeVersionId: 1, logicalKey: "a", version: 1 }
 * ref.version // => 1
 * ```
 *
 * @category services
 */
export interface BeliefVersionRefShape {
  readonly edgeVersionId: string | number
  readonly logicalKey: string
  readonly version: number
}

const encodeBeliefRef = (ref: BeliefVersionRefShape): string =>
  A.join([ref.logicalKey, `${ref.edgeVersionId}`, `${ref.version}`], ":")

const beliefRefOrder = Order.mapInput(Order.String, encodeBeliefRef)
const beliefRefComesBefore = Order.isLessThan(beliefRefOrder)

const sha256Hex = (value: string): string => bytesToHex(sha256(utf8ToBytes(value)))

/**
 * The id-free contradiction vocabulary: digests, keys, the match-basis kind, bounded text and fact schemas, and the
 * disposition status.
 *
 * **Details**
 *
 * None of these schemas depends on a caller id, but each is named with the caller's composer, so the binding builds
 * them once and passes them to the later stages. The match-basis kinds are `SameSourceOverlap` and
 * `IndependentEvidence`; the disposition statuses are `Rejected` and `Superseded`.
 *
 * **Example** (Binding the contradiction vocabulary)
 *
 * ```ts
 * import { makeContradictionVocabulary } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import * as Identity from "@beep/identity/Identity"
 *
 * const vocabulary = makeContradictionVocabulary({ identity: Identity.make("@beep/scratch") })
 * vocabulary.ContradictionMatchBasisKind.Enum.IndependentEvidence // => "IndependentEvidence"
 * ```
 *
 * @category constructors
 */
export const makeContradictionVocabulary = (config: IdentityConfig) => {
  const { identity } = config

  const ContradictionCandidateKey = Sha256Hex.pipe(
    S.brand("ContradictionCandidateKey"),
    identity.annotate("ContradictionCandidateKey", {
      description: "SHA-256 digest identifying one canonical contradiction candidate and match basis."
    })
  )

  const ContradictionReceiptKey = Sha256Hex.pipe(
    S.brand("ContradictionReceiptKey"),
    identity.annotate("ContradictionReceiptKey", {
      description: "Caller-owned SHA-256 idempotency key for one contradiction-submission receipt."
    })
  )

  const ContradictionCandidateDigest = Sha256Hex.pipe(
    S.brand("ContradictionCandidateDigest"),
    identity.annotate("ContradictionCandidateDigest", {
      description: "SHA-256 digest guarding the complete immutable payload stored for a contradiction candidate."
    })
  )

  const ContradictionEvidenceDigest = Sha256Hex.pipe(
    S.brand("ContradictionEvidenceDigest"),
    identity.annotate("ContradictionEvidenceDigest", {
      description: "Order-independent SHA-256 digest of the exact evidence ids in one contradiction basis."
    })
  )

  const ContradictionProposalId = Sha256Hex.pipe(
    S.brand("ContradictionProposalId"),
    identity.annotate("ContradictionProposalId", {
      description: "Stable SHA-256 identifier for one persisted contradiction resolution proposal."
    })
  )

  const ContradictionProposalDigest = Sha256Hex.pipe(
    S.brand("ContradictionProposalDigest"),
    identity.annotate("ContradictionProposalDigest", {
      description: "SHA-256 digest binding a proposal id to its losing belief, replacement, validity, and rationale."
    })
  )

  const ContradictionMatchBasisKindBase = LiteralKit(["SameSourceOverlap", "IndependentEvidence"])

  const ContradictionMatchBasisKind = ContradictionMatchBasisKindBase.pipe(
    identity.annotate("ContradictionMatchBasisKind", {
      description: "Whether a contradiction is grounded in overlapping source text or independent evidence."
    })
  )

  const ContradictionDetectorIdentity = TrimmedText.check(
    S.isMaxLength(CONTRADICTION_DETECTOR_MAX_LENGTH, {
      arbitraryConstraint: { patterns: [{ source: "^[a-zA-Z0-9_-]{1,256}$", flags: "" }] },
      title: "Contradiction Detector Identity Maximum Length",
      description: "Checks that a contradiction detector identity contains at most 256 UTF-16 code units."
    })
  ).pipe(
    identity.annotate("ContradictionDetectorIdentity", {
      description: "Trimmed non-empty stable detector identity containing at most 256 UTF-16 code units."
    })
  )

  const ContradictionProposalFact = S.JsonObject.check(
    S.makeFilter(
      (fact: S.JsonObject) =>
        isBoundedProposalFact(fact) ? undefined : "Expected a bounded contradiction proposal fact.",
      {
        title: "Bounded Contradiction Proposal Fact",
        description:
          "Checks replacement facts before digesting: at most 64 KiB canonical UTF-8, 4,096 JSON nodes, and 32 levels. A fact the canonical JSON owner refuses, such as one holding an unpaired surrogate, has no canonical UTF-8 to measure and fails the check instead of throwing."
      }
    )
  ).pipe(
    identity.annotate("ContradictionProposalFact", {
      description: "JSON-safe replacement fact bounded before canonicalization, hashing, persistence, and display."
    })
  )

  // The arbitrary builds well-formed facts, then keeps the size bounds' last word with the checked schema.
  const ContradictionProposalFactArbitrary = Arbitrary.schema(S.JsonObject).pipe(
    Arbitrary.map(wellFormedProposalFactObject),
    Arbitrary.filter(S.is(ContradictionProposalFact))
  )

  const ContradictionProposalRationale = TrimmedText.check(
    S.isMaxLength(CONTRADICTION_PROPOSAL_RATIONALE_MAX_LENGTH, {
      arbitraryConstraint: { patterns: [{ source: "^[a-zA-Z0-9_-]{1,2000}$", flags: "" }] },
      title: "Contradiction Proposal Rationale Maximum Length",
      description: "Checks that a detector-supplied proposal rationale contains at most 2,000 characters."
    })
  ).pipe(
    identity.annotate("ContradictionProposalRationale", {
      description: "Trimmed non-empty detector-supplied proposal rationale containing at most 2,000 characters."
    })
  )

  const ContradictionDispositionStatusBase = LiteralKit(["Rejected", "Superseded"])

  const ContradictionDispositionStatus = ContradictionDispositionStatusBase.pipe(
    identity.annotate("ContradictionDispositionStatus", {
      description: "Recorded outcomes of human contradiction review; unresolved is represented by absence."
    })
  )

  const ContradictionReviewReason = TrimmedText.check(
    S.isMaxLength(CONTRADICTION_REVIEW_REASON_MAX_LENGTH, {
      title: "Contradiction Review Reason Maximum Length",
      description: "Checks that a normalized contradiction review reason contains at most 2,000 characters."
    })
  ).pipe(
    identity.annotate("ContradictionReviewReason", {
      description: "Trimmed non-empty human review rationale containing at most 2,000 characters."
    })
  )

  return {
    ContradictionCandidateKey,
    ContradictionReceiptKey,
    ContradictionCandidateDigest,
    ContradictionEvidenceDigest,
    ContradictionProposalId,
    ContradictionProposalDigest,
    ContradictionMatchBasisKind,
    ContradictionMatchBasisKindBase,
    ContradictionDetectorIdentity,
    ContradictionProposalFact,
    ContradictionProposalFactArbitrary,
    ContradictionProposalRationale,
    ContradictionDispositionStatus,
    ContradictionDispositionStatusBase,
    ContradictionReviewReason
  }
}

/**
 * The id-free schemas {@link makeContradictionVocabulary} returns.
 *
 * @category models
 */
export type ContradictionVocabulary = ReturnType<typeof makeContradictionVocabulary>

/**
 * The belief version reference schema over the caller's edge-version id, positive-integer and logical edge key
 * schemas.
 *
 * **Details**
 *
 * Returns `BeliefVersionRefSchema`, the annotated struct a binding wraps in its own `S.Opaque` class: the immutable
 * edge-version row, its logical lineage and the optimistic version a detector observed.
 *
 * **Example** (Binding a belief reference to local schemas)
 *
 * ```ts
 * import { makeBeliefVersionRef } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const { BeliefVersionRefSchema } = makeBeliefVersionRef({
 *   identity: Identity.make("@beep/scratch"),
 *   ids: { edgeVersion: S.String.pipe(S.brand("EdgeVersionId")) },
 *   positiveInt: S.Int.check(S.isGreaterThan(0)),
 *   LogicalEdgeKey: S.String.pipe(S.brand("LogicalEdgeKey"))
 * })
 * R.keys(BeliefVersionRefSchema.fields) // => ["edgeVersionId", "logicalKey", "version"]
 * ```
 *
 * @category constructors
 */
export const makeBeliefVersionRef = <
  EdgeVersionId extends string | number,
  EdgeVersionIdEncoded,
  EdgeVersionIdMake,
  LogicalKey extends string,
  LogicalKeyEncoded,
  LogicalKeyMake
>(config: {
  readonly identity: SchemaIdentity
  readonly ids: { readonly edgeVersion: KeyedFieldSchema<EdgeVersionId, EdgeVersionIdEncoded, EdgeVersionIdMake> }
  readonly positiveInt: KeyedFieldSchema<number, number>
  readonly LogicalEdgeKey: KeyedFieldSchema<LogicalKey, LogicalKeyEncoded, LogicalKeyMake>
}) => {
  const { identity, ids, positiveInt, LogicalEdgeKey } = config

  const BeliefVersionRefSchema = identity.annotate(
    S.Struct({
      edgeVersionId: ids.edgeVersion.annotateKey({
        description: "Immutable edge-version row observed by the detector."
      }),
      logicalKey: LogicalEdgeKey.annotateKey({
        description: "Logical lineage containing the observed edge version."
      }),
      version: positiveInt.annotateKey({
        description: "Optimistic logical version observed by the detector."
      })
    }),
    "BeliefVersionRef",
    { description: "Exact immutable edge version observed as one side of a contradiction candidate." }
  )

  return { BeliefVersionRefSchema }
}

/**
 * The contradiction match basis over the caller's evidence id schema.
 *
 * **Details**
 *
 * Returns `ContradictionMatchBasisStructSchema` (the unchecked struct, used by arbitraries) and
 * `ContradictionMatchBasisSchema`, the checked struct a binding wraps in its own `S.Opaque` class. Each side carries
 * a non-empty, duplicate-free evidence set of at most 32 ids; an `IndependentEvidence` basis also requires the two
 * sides to be disjoint.
 *
 * **Example** (Binding a match basis to string evidence ids)
 *
 * ```ts
 * import {
 *   makeContradictionMatchBasis,
 *   makeContradictionVocabulary
 * } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ContradictionMatchBasisSchema } = makeContradictionMatchBasis({
 *   identity,
 *   vocabulary: makeContradictionVocabulary({ identity }),
 *   ids: { evidence: S.String.pipe(S.brand("EvidenceId")) }
 * })
 * R.keys(ContradictionMatchBasisSchema.fields).length // => 6
 * ```
 *
 * @category constructors
 */
export const makeContradictionMatchBasis = <
  EvidenceId extends string | number,
  EvidenceIdEncoded,
  EvidenceIdMake
>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionVocabulary
  readonly ids: { readonly evidence: KeyedFieldSchema<EvidenceId, EvidenceIdEncoded, EvidenceIdMake> }
}) => {
  const { identity, vocabulary, ids } = config
  const { ContradictionDetectorIdentity, ContradictionEvidenceDigest, ContradictionMatchBasisKind } = vocabulary

  const evidenceIdEquivalence = S.toEquivalence(ids.evidence)
  const hasUniqueEvidenceIds = (evidenceIds: ReadonlyArray<EvidenceId>): boolean =>
    Eq.equals(A.length(A.dedupeWith(evidenceIds, evidenceIdEquivalence)), A.length(evidenceIds))

  const UniqueNonEmptyEvidenceIds = S.NonEmptyArray(ids.evidence)
    .check(
      S.isMaxLength(CONTRADICTION_EVIDENCE_SET_MAX_COUNT, {
        title: "Contradiction Evidence Set Maximum Count",
        description: "Checks that either side of one contradiction retains at most 32 evidence identifiers."
      })
    )
    .check(
      S.makeFilter(
        (evidenceIds: ReadonlyArray<EvidenceId>) =>
          hasUniqueEvidenceIds(evidenceIds)
            ? undefined
            : "Expected every EvidenceId in the non-empty evidence set to be unique.",
        {
          title: "Unique Non-Empty Evidence IDs",
          description: "Checks that an evidence set contains at least one id and never repeats an id."
        }
      )
    )
    .pipe(
      identity.annotate("UniqueNonEmptyEvidenceIds", {
        description: "A non-empty side-specific contradiction evidence set containing no repeated EvidenceId."
      })
    )

  const ContradictionMatchBasisStructSchema = identity.annotate(
    S.Struct({
      detector: ContradictionDetectorIdentity.annotateKey({
        description: "Stable detector or caller name; it identifies provenance, not authority."
      }),
      detectorVersion: SemVer.CoreVersionString.annotateKey({
        description: "MAJOR.MINOR.PATCH of the detector semantics that produced this basis."
      }),
      evidenceDigest: ContradictionEvidenceDigest.annotateKey({
        description: "Digest binding the exact side-specific evidence sets."
      }),
      kind: ContradictionMatchBasisKind.annotateKey({
        description: "Typed semantic basis for the match."
      }),
      leftEvidenceIds: UniqueNonEmptyEvidenceIds.annotateKey({
        description: "Evidence grounding the first canonical belief."
      }),
      rightEvidenceIds: UniqueNonEmptyEvidenceIds.annotateKey({
        description: "Evidence grounding the second canonical belief."
      })
    }),
    "ContradictionMatchBasisStruct",
    { description: "Internal structural base for a contradiction candidate match basis." }
  )

  type MatchBasisFields = (typeof ContradictionMatchBasisStructSchema)["Type"]

  const evidenceSetsAreDisjoint = ({ leftEvidenceIds, rightEvidenceIds }: MatchBasisFields): boolean =>
    A.every(leftEvidenceIds, (leftId) =>
      A.every(rightEvidenceIds, (rightId) => Bool.not(evidenceIdEquivalence(leftId, rightId)))
    )

  const IndependentEvidenceSetsCheck = S.makeFilter(
    (basis: MatchBasisFields) =>
      ContradictionMatchBasisKind.match(basis.kind, {
        IndependentEvidence: () => evidenceSetsAreDisjoint(basis),
        SameSourceOverlap: () => true
      })
        ? undefined
        : "Expected left and right evidence sets to be disjoint for an independent-evidence match.",
    {
      title: "Independent Contradiction Evidence Sets",
      description: "Checks that independent-evidence candidates never reuse one EvidenceId on both sides."
    }
  )

  const ContradictionMatchBasisSchema = ContradictionMatchBasisStructSchema.mapFields((fields) => fields)
    .check(IndependentEvidenceSetsCheck)
    .pipe(
      identity.annotate("ContradictionMatchBasis", {
        description: "Exact evidence pair and detector revision supporting a contradiction candidate."
      })
    )

  return { ContradictionMatchBasisStructSchema, ContradictionMatchBasisSchema }
}

/**
 * The durable review outcome over the caller's edge-version id schema.
 *
 * **Details**
 *
 * Returns `ContradictionDispositionDecision`, discriminated on `status`: a `Rejected` decision with its reason, or a
 * `Superseded` one naming the selected proposal, its verified digest, and the former and replacement edge versions.
 *
 * **Example** (Deciding a rejection)
 *
 * ```ts
 * import {
 *   makeContradictionDispositionDecision,
 *   makeContradictionVocabulary
 * } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ContradictionDispositionDecision } = makeContradictionDispositionDecision({
 *   identity,
 *   vocabulary: makeContradictionVocabulary({ identity }),
 *   ids: { edgeVersion: S.String.pipe(S.brand("EdgeVersionId")) }
 * })
 * S.is(ContradictionDispositionDecision)({ status: "Rejected", reason: "Duplicate." }) // => true
 * ```
 *
 * @category constructors
 */
export const makeContradictionDispositionDecision = <EdgeVersionId extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionVocabulary
  readonly ids: { readonly edgeVersion: EdgeVersionId }
}) => {
  const { identity, vocabulary, ids } = config
  const { ContradictionDispositionStatusBase, ContradictionProposalDigest, ContradictionProposalId } = vocabulary
  const ContradictionReviewReason = vocabulary.ContradictionReviewReason

  const ContradictionDispositionDecisionBase = ContradictionDispositionStatusBase.toTaggedUnion("status")({
    Rejected: {
      reason: ContradictionReviewReason.annotateKey({
        description: "Normalized bounded reason the candidate was rejected."
      })
    },
    Superseded: {
      formerEdgeVersionId: ids.edgeVersion.annotateKey({
        description: "Open edge version replaced by the approved correction."
      }),
      proposalDigest: ContradictionProposalDigest.annotateKey({
        description: "Persisted proposal digest verified immediately before supersession."
      }),
      proposalId: ContradictionProposalId.annotateKey({
        description: "Persisted proposal selected by the reviewer."
      }),
      reason: ContradictionReviewReason.annotateKey({
        description: "Normalized bounded reason the supersession was approved."
      }),
      replacementEdgeVersionId: ids.edgeVersion.annotateKey({
        description: "Edge version atomically inserted as the replacement."
      })
    }
  })

  const ContradictionDispositionDecision = ContradictionDispositionDecisionBase.pipe(
    identity.annotate("ContradictionDispositionDecision", {
      description: "Typed durable outcome of rejecting a candidate or atomically superseding one belief."
    })
  )

  return { ContradictionDispositionDecision }
}

/**
 * The submission and canonical belief pairs over the caller's belief version reference class.
 *
 * **Details**
 *
 * Returns `ContradictionBeliefPairStructSchema` (unchecked, for arbitraries), `ContradictionBeliefPairSchema` (the
 * two sides reference different edge versions), `CanonicalContradictionBeliefPairSchema` (also ordered by the stable
 * encoded belief references) and `beliefsAreDistinct`. A binding wraps the two checked schemas in its own `S.Opaque`
 * classes.
 *
 * @category constructors
 */
export const makeContradictionBeliefPairs = <
  Ref extends BeliefVersionRefShape,
  RefEncoded,
  RefMake,
  RefFields extends RefMake & BeliefVersionRefShape,
  RefFieldsEncoded,
  RefFieldsMake
>(config: {
  readonly identity: SchemaIdentity
  readonly BeliefVersionRef: FieldSchema<
    Ref,
    RefEncoded,
    RefMake,
    FieldSchema<RefFields, RefFieldsEncoded, RefFieldsMake>
  > & {
    readonly fields: { readonly edgeVersionId: S.Top }
  }
}) => {
  const { identity, BeliefVersionRef } = config

  const edgeVersionIdEquivalent = S.toEquivalence(BeliefVersionRef.fields.edgeVersionId)
  const beliefsAreDistinct = ({ left, right }: { readonly left: RefFields; readonly right: RefFields }): boolean =>
    !edgeVersionIdEquivalent(left.edgeVersionId, right.edgeVersionId)

  const ContradictionBeliefPairStructSchema = identity.annotate(
    S.Struct({
      left: BeliefVersionRef.annotateKey({ description: "Belief presented on the left side of a submission." }),
      right: BeliefVersionRef.annotateKey({ description: "Belief presented on the right side of a submission." })
    }),
    "ContradictionBeliefPairStruct",
    { description: "Structural contradiction belief pair before distinctness is checked." }
  )

  const DistinctBeliefPairCheck = S.makeFilter(
    (pair: { readonly left: RefFields; readonly right: RefFields }) =>
      beliefsAreDistinct(pair) ? undefined : "Expected left and right to reference different edge versions.",
    {
      title: "Distinct Contradiction Belief Pair",
      description: "Checks that the two sides reference different immutable edge-version rows."
    }
  )

  const ContradictionBeliefPairSchema = ContradictionBeliefPairStructSchema.mapFields((fields) => fields)
    .check(DistinctBeliefPairCheck)
    .pipe(
      identity.annotate("ContradictionBeliefPair", {
        description: "Submission-order pair of exact conflicting belief versions."
      })
    )

  const CanonicalBeliefPairCheck = S.makeFilter(
    ({ left, right }: { readonly left: RefFields; readonly right: RefFields }) =>
      beliefRefComesBefore(BeliefVersionRef.make(left), BeliefVersionRef.make(right))
        ? undefined
        : "Expected the distinct left belief reference to sort before the right belief reference.",
    {
      title: "Canonical Contradiction Belief Pair",
      description: "Checks that a persisted contradiction pair is ordered by its stable encoded belief references."
    }
  )

  const CanonicalContradictionBeliefPairSchema = ContradictionBeliefPairSchema.mapFields((fields) => fields)
    .check(DistinctBeliefPairCheck)
    .check(CanonicalBeliefPairCheck)
    .pipe(
      identity.annotate("CanonicalContradictionBeliefPair", {
        description: "Checked canonical ordering of the immutable belief-version pair persisted in a candidate."
      })
    )

  return {
    ContradictionBeliefPairStructSchema,
    ContradictionBeliefPairSchema,
    CanonicalContradictionBeliefPairSchema,
    beliefsAreDistinct
  }
}

/**
 * The resolution proposal and its digest-covered content over the caller's belief version reference class.
 *
 * **Details**
 *
 * Returns `ContradictionResolutionProposalStructSchema` (unchecked, for arbitraries) and its arbitrary,
 * `ContradictionResolutionProposalSchema` (a forward half-open validity interval) and
 * `ContradictionProposalContentSchema`, plus `encodeProposalContent`, the encoder the proposal digest seals. A
 * binding wraps the proposal and content schemas in its own `S.Opaque` classes.
 *
 * @category constructors
 */
export const makeContradictionProposals = <
  Ref,
  RefEncoded,
  RefMake,
  RefFields,
  RefFieldsEncoded,
  RefFieldsMake
>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionVocabulary
  readonly BeliefVersionRef: FieldSchema<
    Ref,
    RefEncoded,
    RefMake,
    FieldSchema<RefFields, RefFieldsEncoded, RefFieldsMake>
  >
}) => {
  const { identity, vocabulary, BeliefVersionRef } = config
  const {
    ContradictionProposalDigest,
    ContradictionProposalFact,
    ContradictionProposalFactArbitrary,
    ContradictionProposalId,
    ContradictionProposalRationale
  } = vocabulary

  const ContradictionResolutionProposalStructSchema = identity.annotate(
    S.Struct({
      fact: ContradictionProposalFact.annotateKey({
        description: "Immutable JSON-safe replacement fact proposed for the losing lineage."
      }),
      losingBelief: BeliefVersionRef.annotateKey({
        description: "Exact persisted belief version whose logical lineage the proposal would replace."
      }),
      proposalDigest: ContradictionProposalDigest.annotateKey({
        description: "Digest guarding every authority-changing proposal field."
      }),
      proposalId: ContradictionProposalId.annotateKey({
        description: "Stable proposal identifier selected by public review."
      }),
      rationale: ContradictionProposalRationale.annotateKey({
        description: "Detector-supplied rationale presented to the reviewer."
      }),
      validFrom: S.DateTimeUtcFromMillis.annotateKey({
        description: "Inclusive valid-time lower bound of the proposed replacement."
      }),
      validTo: S.DateTimeUtcFromMillis.pipe(S.OptionFromNullOr).annotateKey({
        description: "Exclusive valid-time upper bound of the replacement, when known."
      })
    }),
    "ContradictionResolutionProposalStruct",
    { description: "Structural contradiction proposal before its half-open valid interval is checked." }
  )

  const ContradictionResolutionProposalSchema = ContradictionResolutionProposalStructSchema.mapFields(
    (fields) => fields
  )
    .check(
      makeValidIntervalCheck({
        title: "Contradiction Resolution Proposal Valid Interval",
        description: "Checks that a closed proposal validity interval is a non-empty forward half-open range."
      })
    )
    .pipe(
      identity.annotate("ContradictionResolutionProposal", {
        description: "Human-reviewable replacement proposed for one conflicting logical lineage."
      })
    )

  const ContradictionProposalContentSchema = identity.annotate(
    S.Struct({
      fact: ContradictionProposalFact.annotateKey({
        description: "Immutable JSON-safe replacement fact covered by the proposal digest."
      }),
      losingBelief: BeliefVersionRef.annotateKey({
        description: "Exact persisted belief version whose logical lineage the proposal would replace."
      }),
      proposalId: ContradictionProposalId.annotateKey({
        description: "Stable proposal identifier covered by the proposal digest."
      }),
      rationale: ContradictionProposalRationale.annotateKey({
        description: "Detector-supplied rationale covered by the proposal digest."
      }),
      validFrom: S.DateTimeUtcFromMillis.annotateKey({
        description: "Inclusive valid-time lower bound covered by the proposal digest."
      }),
      validTo: S.DateTimeUtcFromMillis.pipe(S.OptionFromNullOr).annotateKey({
        description: "Exclusive valid-time upper bound covered by the proposal digest, when known."
      })
    }),
    "ContradictionProposalContent",
    { description: "Complete authority-changing proposal content covered by its digest." }
  )

  const encodeProposalContent = S.encodeResult(ContradictionProposalContentSchema.mapFields((fields) => fields))

  const ContradictionResolutionProposalStructArbitrary = Arbitrary.all({
    fact: ContradictionProposalFactArbitrary,
    rest: Arbitrary.schema(ContradictionResolutionProposalStructSchema.mapFields(Struct.omit(["fact"])))
  }).pipe(Arbitrary.map(({ fact, rest }) => ({ ...rest, fact })))

  return {
    ContradictionResolutionProposalStructSchema,
    ContradictionResolutionProposalStructArbitrary,
    ContradictionResolutionProposalSchema,
    ContradictionProposalContentSchema,
    encodeProposalContent
  }
}

/**
 * The detector assessment over the caller's resolution proposal class.
 *
 * **Details**
 *
 * Returns `ContradictionAssessmentSchema` (detector confidence and one to 32 proposals with distinct proposal ids)
 * and `proposalsShareId`, the proposal equivalence the arbitraries deduplicate with. A binding wraps the schema in
 * its own `S.Opaque` class.
 *
 * @category constructors
 */
export const makeContradictionAssessment = <
  Proposal extends { readonly proposalId: ContradictionVocabulary["ContradictionProposalId"]["Type"] },
  ProposalEncoded,
  ProposalMake
>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionVocabulary
  readonly ContradictionResolutionProposal: FieldSchema<Proposal, ProposalEncoded, ProposalMake>
}) => {
  const { identity, vocabulary, ContradictionResolutionProposal } = config

  const proposalsShareId: Equivalence.Equivalence<Proposal> = Equivalence.mapInput(
    S.toEquivalence(vocabulary.ContradictionProposalId),
    (proposal: Proposal) => proposal.proposalId
  )
  const hasUniqueProposalIds = (proposals: ReadonlyArray<Proposal>): boolean =>
    Eq.equals(A.length(A.dedupeWith(proposals, proposalsShareId)), A.length(proposals))

  const UniqueNonEmptyContradictionProposals = S.NonEmptyArray(ContradictionResolutionProposal)
    .check(
      S.isMaxLength(CONTRADICTION_PROPOSAL_MAX_COUNT, {
        title: "Contradiction Proposal Maximum Count",
        description: "Checks that one candidate retains at most 32 human-reviewable proposals."
      })
    )
    .check(
      S.makeFilter(
        (proposals: ReadonlyArray<Proposal>) =>
          hasUniqueProposalIds(proposals)
            ? undefined
            : "Expected every proposalId in the non-empty proposal collection to be unique.",
        {
          title: "Unique Non-Empty Contradiction Proposals",
          description: "Checks that an assessment has at least one proposal and never repeats a proposal id."
        }
      )
    )
    .pipe(
      identity.annotate("UniqueNonEmptyContradictionProposals", {
        description: "A non-empty contradiction proposal collection containing no repeated proposal identifier."
      })
    )

  const ContradictionAssessmentSchema = identity.annotate(
    S.Struct({
      confidence: Confidence.annotateKey({
        description: "Detector confidence that the two exact belief versions contradict."
      }),
      proposals: UniqueNonEmptyContradictionProposals.annotateKey({
        description: "One or more explicit supersession proposals presented for human review."
      })
    }),
    "ContradictionAssessment",
    { description: "Detector confidence paired with explicit human-reviewable supersession proposals." }
  )

  return { ContradictionAssessmentSchema, proposalsShareId }
}

/**
 * The canonicalised pair and the digest-covered candidate content over the caller's assessment, match-basis and
 * canonical-pair classes.
 *
 * **Details**
 *
 * Returns `CanonicalizedContradictionSchema` (a canonical pair with evidence bound to its side),
 * `ContradictionCandidateContentStructSchema` (unchecked), `ContradictionCandidateContentSchema` (a forward half-open
 * validity interval), `ContradictionCandidateIntervalSchema` (the interval fields alone, for arbitraries) and
 * `encodeCandidateContent`, the encoder the candidate digest seals. A binding wraps the canonicalised and content
 * schemas in its own `S.Opaque` classes.
 *
 * @category constructors
 */
export const makeContradictionCandidate = <
  Assessment,
  AssessmentEncoded,
  AssessmentMake,
  AssessmentFields,
  AssessmentFieldsEncoded,
  AssessmentFieldsMake,
  MatchBasis,
  MatchBasisEncoded,
  MatchBasisMake,
  MatchBasisFields,
  MatchBasisFieldsEncoded,
  MatchBasisFieldsMake,
  Pair,
  PairEncoded,
  PairMake,
  PairFields,
  PairFieldsEncoded,
  PairFieldsMake
>(config: {
  readonly identity: SchemaIdentity
  readonly ContradictionAssessment: FieldSchema<
    Assessment,
    AssessmentEncoded,
    AssessmentMake,
    FieldSchema<AssessmentFields, AssessmentFieldsEncoded, AssessmentFieldsMake>
  >
  readonly ContradictionMatchBasis: FieldSchema<
    MatchBasis,
    MatchBasisEncoded,
    MatchBasisMake,
    FieldSchema<MatchBasisFields, MatchBasisFieldsEncoded, MatchBasisFieldsMake>
  >
  readonly CanonicalContradictionBeliefPair: FieldSchema<
    Pair,
    PairEncoded,
    PairMake,
    FieldSchema<PairFields, PairFieldsEncoded, PairFieldsMake>
  >
}) => {
  const { identity, ContradictionAssessment, ContradictionMatchBasis, CanonicalContradictionBeliefPair } = config

  const CanonicalizedContradictionSchema = identity.annotate(
    S.Struct({
      matchBasis: ContradictionMatchBasis,
      pair: CanonicalContradictionBeliefPair
    }),
    "CanonicalizedContradiction",
    { description: "Canonical belief pair with evidence that remains bound to its corresponding side." }
  )

  const ContradictionCandidateContentStructSchema = identity.annotate(
    S.Struct({
      assessment: ContradictionAssessment.annotateKey({
        description: "Detector confidence and resolution proposals covered by the candidate digest."
      }),
      matchBasis: ContradictionMatchBasis.annotateKey({
        description: "Evidence and detector revision covered by the candidate digest."
      }),
      pair: CanonicalContradictionBeliefPair.annotateKey({
        description: "Canonical conflicting belief pair covered by the candidate digest."
      }),
      validFrom: S.DateTimeUtcFromMillis.annotateKey({
        description: "Inclusive valid-time lower bound covered by the candidate digest."
      }),
      validTo: S.DateTimeUtcFromMillis.pipe(S.OptionFromNullOr).annotateKey({
        description: "Exclusive valid-time upper bound covered by the candidate digest, when known."
      })
    }),
    "ContradictionCandidateContentStruct",
    { description: "Structural candidate payload before its half-open valid interval is checked." }
  )

  const ContradictionCandidateContentSchema = ContradictionCandidateContentStructSchema.mapFields((fields) => fields)
    .check(
      makeValidIntervalCheck({
        title: "Contradiction Candidate Valid Interval",
        description: "Checks that a closed candidate validity interval is a non-empty forward half-open range."
      })
    )
    .pipe(
      identity.annotate("ContradictionCandidateContent", {
        description: "Complete immutable candidate payload covered by its collision-guard digest."
      })
    )

  const encodeCandidateContent = S.encodeResult(ContradictionCandidateContentSchema.mapFields((fields) => fields))

  const ContradictionCandidateIntervalSchema = ContradictionCandidateContentStructSchema.mapFields(
    Struct.omit(["assessment", "matchBasis", "pair"])
  )

  return {
    CanonicalizedContradictionSchema,
    ContradictionCandidateContentStructSchema,
    ContradictionCandidateContentSchema,
    ContradictionCandidateIntervalSchema,
    encodeCandidateContent
  }
}

/**
 * The fields of a match basis that canonicalisation and its evidence digest read.
 *
 * @category services
 */
export interface ContradictionMatchBasisShape<EvidenceId> {
  readonly detector: string
  readonly detectorVersion: string
  readonly evidenceDigest: string
  readonly kind: string
  readonly leftEvidenceIds: readonly [EvidenceId, ...ReadonlyArray<EvidenceId>]
  readonly rightEvidenceIds: readonly [EvidenceId, ...ReadonlyArray<EvidenceId>]
}

/**
 * Canonicalisation, the evidence digest, the candidate key and the proposal and candidate seals over the caller's
 * classes.
 *
 * **Details**
 *
 * `canonicalizeContradiction` orders a submission pair by its encoded belief references and keeps each evidence set
 * bound to its side. Evidence ids are sorted with the binding's `evidenceIdOrder` and rendered with template
 * interpolation before hashing, so the binding decides how ids order and a binding's digests never change. The
 * candidate key, proposal digest and candidate digest are lowercase SHA-256 hex digests of versioned encodings.
 *
 * **Gotchas**
 *
 * The candidate key hashes the match basis's kind word and both seals hash the encoded content, so a binding's keys
 * and seals follow the spelling of its kind and status words.
 *
 * @category constructors
 */
export const makeContradictionBehavior = <
  EvidenceId extends string | number,
  RefMake,
  Ref extends BeliefVersionRefShape,
  PairSide extends RefMake,
  CanonicalizedMatchBasis,
  CanonicalizedPair,
  Pair extends CanonicalizedPair,
  MatchBasisMake,
  MatchBasisFields extends ContradictionMatchBasisShape<EvidenceId> & MatchBasisMake,
  MatchBasis extends CanonicalizedMatchBasis,
  Canonicalized extends {
    readonly pair: { readonly left: RefMake; readonly right: RefMake }
    readonly matchBasis: {
      readonly kind: string
      readonly evidenceDigest: string
      readonly detector: string
      readonly detectorVersion: string
    }
  },
  ProposalContent,
  ProposalContentEncoded,
  CandidateContent,
  CandidateContentEncoded
>(config: {
  readonly vocabulary: ContradictionVocabulary
  readonly evidenceIdOrder: Order.Order<EvidenceId>
  readonly BeliefVersionRef: { readonly make: (input: RefMake) => Ref }
  readonly ContradictionMatchBasisStruct: S.Top & { readonly Type: MatchBasisFields }
  readonly ContradictionMatchBasis: { readonly make: (input: MatchBasisMake) => MatchBasis }
  readonly CanonicalContradictionBeliefPair: {
    readonly make: (input: { readonly left: PairSide; readonly right: PairSide }) => Pair
  }
  readonly CanonicalizedContradiction: {
    readonly make: (input: {
      readonly matchBasis: CanonicalizedMatchBasis
      readonly pair: CanonicalizedPair
    }) => Canonicalized
  }
  readonly encodeProposalContent: (content: ProposalContent) => Result.Result<ProposalContentEncoded, S.SchemaError>
  readonly encodeCandidateContent: (content: CandidateContent) => Result.Result<CandidateContentEncoded, S.SchemaError>
}) => {
  const {
    vocabulary,
    evidenceIdOrder,
    BeliefVersionRef,
    ContradictionMatchBasis,
    CanonicalContradictionBeliefPair,
    CanonicalizedContradiction,
    encodeProposalContent,
    encodeCandidateContent
  } = config
  const {
    ContradictionCandidateDigest,
    ContradictionCandidateKey,
    ContradictionEvidenceDigest,
    ContradictionProposalDigest
  } = vocabulary

  type EvidenceDigest = (typeof ContradictionEvidenceDigest)["Type"]
  type CandidateKey = (typeof ContradictionCandidateKey)["Type"]
  type ProposalDigest = (typeof ContradictionProposalDigest)["Type"]
  type CandidateDigest = (typeof ContradictionCandidateDigest)["Type"]
  interface PairInput {
    readonly left: PairSide
    readonly right: PairSide
  }
  interface EvidenceSides {
    readonly leftEvidenceIds: ReadonlyArray<EvidenceId>
    readonly rightEvidenceIds: ReadonlyArray<EvidenceId>
  }

  const sortEvidenceIds = A.sort(evidenceIdOrder)

  const encodeEvidenceIds = flow(
    sortEvidenceIds,
    A.map((id: EvidenceId) => `${id}`),
    A.join(",")
  )

  const evidenceDigestForSides = (sides: EvidenceSides): EvidenceDigest =>
    ContradictionEvidenceDigest.make(
      sha256Hex(
        A.join(
          [
            "v3",
            `left:${encodeEvidenceIds(sides.leftEvidenceIds)}`,
            `right:${encodeEvidenceIds(sides.rightEvidenceIds)}`
          ],
          "|"
        )
      )
    )

  const bindEvidenceSides = (binding: {
    readonly matchBasis: MatchBasisFields
    readonly leftEvidenceIds: MatchBasisFields["leftEvidenceIds"]
    readonly rightEvidenceIds: MatchBasisFields["rightEvidenceIds"]
  }): MatchBasis => {
    const leftEvidenceIds = sortEvidenceIds(binding.leftEvidenceIds)
    const rightEvidenceIds = sortEvidenceIds(binding.rightEvidenceIds)
    return ContradictionMatchBasis.make({
      ...binding.matchBasis,
      evidenceDigest: evidenceDigestForSides({ leftEvidenceIds, rightEvidenceIds }),
      leftEvidenceIds,
      rightEvidenceIds
    })
  }

  const canonicalizeContradiction: {
    (matchBasis: MatchBasisFields): (pair: PairInput) => Canonicalized
    (pair: PairInput, matchBasis: MatchBasisFields): Canonicalized
  } = dual(2, (pair: PairInput, matchBasis: MatchBasisFields): Canonicalized =>
    pipe(
      beliefRefComesBefore(BeliefVersionRef.make(pair.left), BeliefVersionRef.make(pair.right)),
      Bool.match({
        onFalse: () =>
          CanonicalizedContradiction.make({
            matchBasis: bindEvidenceSides({
              matchBasis,
              leftEvidenceIds: matchBasis.rightEvidenceIds,
              rightEvidenceIds: matchBasis.leftEvidenceIds
            }),
            pair: CanonicalContradictionBeliefPair.make({ left: pair.right, right: pair.left })
          }),
        onTrue: () =>
          CanonicalizedContradiction.make({
            matchBasis: bindEvidenceSides({
              matchBasis,
              leftEvidenceIds: matchBasis.leftEvidenceIds,
              rightEvidenceIds: matchBasis.rightEvidenceIds
            }),
            pair: CanonicalContradictionBeliefPair.make({ left: pair.left, right: pair.right })
          })
      })
    )
  )

  const contradictionEvidenceDigest: {
    (rightEvidenceIds: ReadonlyArray<EvidenceId>): (leftEvidenceIds: ReadonlyArray<EvidenceId>) => EvidenceDigest
    (leftEvidenceIds: ReadonlyArray<EvidenceId>, rightEvidenceIds: ReadonlyArray<EvidenceId>): EvidenceDigest
  } = dual(
    2,
    (leftEvidenceIds: ReadonlyArray<EvidenceId>, rightEvidenceIds: ReadonlyArray<EvidenceId>): EvidenceDigest =>
      evidenceDigestForSides({ leftEvidenceIds, rightEvidenceIds })
  )

  const contradictionCandidateKey: {
    (matchBasis: MatchBasisFields): (pair: PairInput) => CandidateKey
    (pair: PairInput, matchBasis: MatchBasisFields): CandidateKey
  } = dual(2, (pair: PairInput, matchBasis: MatchBasisFields): CandidateKey => {
    const normalized = canonicalizeContradiction(pair, matchBasis)
    const canonical = A.join(
      [
        "v1",
        encodeBeliefRef(BeliefVersionRef.make(normalized.pair.left)),
        encodeBeliefRef(BeliefVersionRef.make(normalized.pair.right)),
        normalized.matchBasis.kind,
        normalized.matchBasis.evidenceDigest,
        normalized.matchBasis.detector,
        normalized.matchBasis.detectorVersion
      ],
      "|"
    )
    return ContradictionCandidateKey.make(sha256Hex(canonical))
  })

  const contradictionProposalDigest = (content: ProposalContent): Result.Result<ProposalDigest, S.SchemaError> =>
    Result.flatMap(encodeProposalContent(content), (encoded) =>
      Result.map(canonicalJsonResult(encoded), (canonical) =>
        ContradictionProposalDigest.make(sha256Hex(`v1\n${canonical}`))
      )
    )

  const contradictionCandidateDigest = (content: CandidateContent): Result.Result<CandidateDigest, S.SchemaError> =>
    Result.flatMap(encodeCandidateContent(content), (encoded) =>
      Result.map(canonicalJsonResult(encoded), (canonical) =>
        ContradictionCandidateDigest.make(sha256Hex(`v1\n${canonical}`))
      )
    )

  return {
    canonicalizeContradiction,
    contradictionEvidenceDigest,
    contradictionCandidateKey,
    contradictionProposalDigest,
    contradictionCandidateDigest
  }
}

/**
 * The contradiction arbitraries over the caller's classes and an evidence id constructor.
 *
 * **Details**
 *
 * Every arbitrary produces values the bound class it names accepts: belief pairs reference distinct edge versions
 * and canonical pairs are ordered, `IndependentEvidence` bases draw disjoint evidence sets from `makeEvidenceId` (odd
 * seeds left, even seeds right), and proposal and candidate validity intervals are forward half-open.
 *
 * @category constructors
 */
export const makeContradictionArbitraries = <
  EvidenceId,
  RefMake,
  RefFields extends RefMake,
  Ref extends BeliefVersionRefShape,
  BeliefPair extends { readonly left: RefFields; readonly right: RefFields },
  CandidateAssessment,
  CandidateMatchBasis,
  CandidatePair,
  CanonicalPair extends CandidatePair,
  MatchBasisFields extends { readonly kind: "SameSourceOverlap" | "IndependentEvidence" },
  MatchBasis extends CandidateMatchBasis,
  ProposalFields extends ContradictionValidInterval,
  Proposal,
  ConfidenceValue,
  Assessment extends CandidateAssessment,
  IntervalFields extends ContradictionValidInterval,
  CandidateContent
>(config: {
  readonly makeEvidenceId: (value: number) => EvidenceId
  readonly BeliefVersionRef: { readonly make: (input: RefMake) => Ref }
  readonly ContradictionBeliefPairStruct: S.Top & {
    readonly Type: { readonly left: RefFields; readonly right: RefFields }
  }
  readonly beliefsAreDistinct: (pair: { readonly left: RefFields; readonly right: RefFields }) => boolean
  readonly ContradictionBeliefPair: {
    readonly make: (input: { readonly left: RefFields; readonly right: RefFields }) => BeliefPair
  }
  readonly CanonicalContradictionBeliefPair: {
    readonly make: (input: { readonly left: RefFields; readonly right: RefFields }) => CanonicalPair
  }
  readonly ContradictionMatchBasisStruct: S.Top & { readonly Type: MatchBasisFields }
  readonly ContradictionMatchBasis: { readonly make: (input: MatchBasisFields) => MatchBasis }
  readonly ContradictionResolutionProposalStructArbitrary: Arbitrary.Arbitrary<ProposalFields>
  readonly ContradictionResolutionProposal: { readonly make: (input: ProposalFields) => Proposal }
  readonly proposalsShareId: Equivalence.Equivalence<Proposal>
  readonly ContradictionAssessment: {
    readonly fields: { readonly confidence: S.Top & { readonly Type: ConfidenceValue } }
    readonly make: (input: {
      readonly confidence: ConfidenceValue
      readonly proposals: readonly [Proposal, ...ReadonlyArray<Proposal>]
    }) => Assessment
  }
  readonly ContradictionCandidateInterval: S.Top & { readonly Type: IntervalFields }
  readonly ContradictionCandidateContent: {
    readonly make: (
      input: IntervalFields & {
        readonly assessment: CandidateAssessment
        readonly matchBasis: CandidateMatchBasis
        readonly pair: CandidatePair
      }
    ) => CandidateContent
  }
}) => {
  const {
    makeEvidenceId,
    BeliefVersionRef,
    ContradictionBeliefPairStruct,
    beliefsAreDistinct,
    ContradictionBeliefPair,
    CanonicalContradictionBeliefPair,
    ContradictionMatchBasisStruct,
    ContradictionMatchBasis,
    ContradictionResolutionProposalStructArbitrary,
    ContradictionResolutionProposal,
    proposalsShareId,
    ContradictionAssessment,
    ContradictionCandidateInterval,
    ContradictionCandidateContent
  } = config

  const ContradictionBeliefPairArbitrary = Arbitrary.schema(ContradictionBeliefPairStruct).pipe(
    Arbitrary.filter(beliefsAreDistinct),
    Arbitrary.map((pair) => ContradictionBeliefPair.make(pair))
  )

  const CanonicalContradictionBeliefPairArbitrary = ContradictionBeliefPairArbitrary.pipe(
    Arbitrary.map(({ left, right }) =>
      CanonicalContradictionBeliefPair.make(
        beliefRefComesBefore(BeliefVersionRef.make(left), BeliefVersionRef.make(right))
          ? { left, right }
          : { left: right, right: left }
      )
    )
  )

  const EvidenceSeeds = S.Array(S.Int.check(S.isBetween({ minimum: 2, maximum: 1_073_741_823 }))).check(
    S.isMaxLength(7)
  )

  // One seeds record, as one draw: splitting it into two draws would change every sampled basis.
  const ContradictionMatchBasisArbitrary = Arbitrary.all({
    basis: Arbitrary.schema(ContradictionMatchBasisStruct),
    seeds: Arbitrary.schema(S.Struct({ left: EvidenceSeeds, right: EvidenceSeeds }))
  }).pipe(
    Arbitrary.map(({ basis, seeds: { left, right } }): MatchBasis => {
      // The same per-kind dispatch the kind's own `match` performs, written as its case record so the result stays
      // the bound class type rather than a deferred `Unify` of it.
      const byKind = {
        SameSourceOverlap: () => ContradictionMatchBasis.make(basis),
        IndependentEvidence: () =>
          ContradictionMatchBasis.make({
            ...basis,
            leftEvidenceIds: [makeEvidenceId(1), ...A.map(A.dedupe(left), (seed) => makeEvidenceId(seed * 2 - 1))],
            rightEvidenceIds: [makeEvidenceId(2), ...A.map(A.dedupe(right), (seed) => makeEvidenceId(seed * 2))]
          })
      }
      return byKind[basis.kind]()
    })
  )

  const ContradictionResolutionProposalArbitrary = ContradictionResolutionProposalStructArbitrary.pipe(
    Arbitrary.map((proposal) =>
      ContradictionResolutionProposal.make({
        ...proposal,
        validTo: O.filter(proposal.validTo, (upperBound) => validIntervalIsOrdered(proposal.validFrom, upperBound))
      })
    )
  )

  const ContradictionAssessmentArbitrary = Arbitrary.all({
    confidence: Arbitrary.schema(ContradictionAssessment.fields.confidence),
    proposals: Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 8 }))).pipe(
      Arbitrary.flatMap((count) => ContradictionResolutionProposalArbitrary.pipe(A.replicate(count), Arbitrary.all)),
      Arbitrary.filter(A.isArrayNonEmpty),
      Arbitrary.map((proposals) => A.dedupeWith(proposals, proposalsShareId))
    )
  }).pipe(Arbitrary.map((assessment) => ContradictionAssessment.make(assessment)))

  const ContradictionCandidateContentArbitrary = Arbitrary.all({
    content: Arbitrary.schema(ContradictionCandidateInterval),
    assessment: ContradictionAssessmentArbitrary,
    matchBasis: ContradictionMatchBasisArbitrary,
    pair: CanonicalContradictionBeliefPairArbitrary
  }).pipe(
    Arbitrary.map(({ content, ...fields }) =>
      ContradictionCandidateContent.make({
        ...content,
        ...fields,
        validTo: O.filter(content.validTo, (upperBound) => validIntervalIsOrdered(content.validFrom, upperBound))
      })
    )
  )

  return {
    ContradictionBeliefPairArbitrary,
    CanonicalContradictionBeliefPairArbitrary,
    ContradictionMatchBasisArbitrary,
    ContradictionResolutionProposalArbitrary,
    ContradictionAssessmentArbitrary,
    ContradictionCandidateContentArbitrary
  }
}
