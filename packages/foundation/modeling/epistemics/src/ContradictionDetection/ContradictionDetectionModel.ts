/**
 * The schema factories of contradiction detection: the caller-populated input snapshot and the sealed output.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Confidence } from "../Confidence.schema.ts"
import type { ContradictionVocabulary } from "../Contradiction/ContradictionModel.ts"
import { makeValidIntervalCheck } from "../Contradiction/ContradictionModel.ts"
import type { FieldSchema, IdentityConfig, SchemaIdentity } from "../Factory/FactoryModel.ts"

/**
 * The fixed confidence of an assertion paired with its explicit equal negation.
 *
 * **Example** (Reading the exact-negation confidence)
 *
 * ```ts
 * import { ExactNegationConfidence } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 *
 * ExactNegationConfidence // => 1
 * ```
 *
 * @category constants
 */
export const ExactNegationConfidence = Confidence.make(1)

/**
 * The fixed review hint for unequal assertions under caller-declared single cardinality.
 *
 * **Example** (Reading the value-conflict confidence)
 *
 * ```ts
 * import { ValueConflictConfidence } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 *
 * ValueConflictConfidence // => 0.9
 * ```
 *
 * @category constants
 */
export const ValueConflictConfidence = Confidence.make(0.9)

/**
 * The id-free detection vocabulary: conflict classes, assertion polarity and the bounded detection key.
 *
 * **Details**
 *
 * The conflict classes are `ExactNegation` and `ValueConflict`; the polarities are `Asserted` and `Negated`.
 *
 * **Example** (Binding the detection vocabulary)
 *
 * ```ts
 * import { makeContradictionDetectionVocabulary } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 * import * as Identity from "@beep/identity/Identity"
 *
 * const { DetectionPolarity } = makeContradictionDetectionVocabulary({ identity: Identity.make("@beep/scratch") })
 * DetectionPolarity.Enum.Negated // => "Negated"
 * ```
 *
 * @category constructors
 */
export const makeContradictionDetectionVocabulary = (config: IdentityConfig) => {
  const { identity } = config
  const ConflictClassBase = LiteralKit(["ExactNegation", "ValueConflict"])
  const DetectionPolarityBase = LiteralKit(["Asserted", "Negated"])

  const ConflictClass = ConflictClassBase.pipe(
    identity.annotate("ConflictClass", {
      description: "Direct logical conflict classes supported by detector version 1."
    })
  )

  const DetectionPolarity = DetectionPolarityBase.pipe(
    identity.annotate("DetectionPolarity", {
      description: "Explicit assertion polarity supplied by the snapshot caller."
    })
  )

  const DetectionKey = S.Trim.check(S.isNonEmpty(), S.isMaxLength(256)).pipe(
    identity.annotate("DetectionKey", {
      description: "Caller-owned exact subject, predicate or modality token, at most 256 characters."
    })
  )

  return { ConflictClass, DetectionPolarity, DetectionKey }
}

/**
 * The id-free schemas {@link makeContradictionDetectionVocabulary} returns.
 *
 * @category models
 */
export type ContradictionDetectionVocabulary = ReturnType<typeof makeContradictionDetectionVocabulary>

/**
 * The detection belief over the caller's belief version reference, match-basis and proposal-content classes.
 *
 * **Details**
 *
 * Returns `DetectionBeliefSchema`, the checked struct a binding wraps in its own `S.Opaque` class: one immutable
 * assertion whose complete replacement fact fits the proposal fact bounds and whose validity interval is forward
 * half-open. Evidence sets reuse the match basis's side schema.
 *
 * **Example** (Counting the detection belief fields)
 *
 * ```ts
 * import {
 *   makeContradictionDetectionVocabulary,
 *   makeDetectionBelief
 * } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { DetectionBeliefSchema } = makeDetectionBelief({
 *   identity,
 *   vocabulary: makeContradictionDetectionVocabulary({ identity }),
 *   BeliefVersionRef: S.Struct({ edgeVersionId: S.String }),
 *   ContradictionMatchBasis: { fields: { leftEvidenceIds: S.NonEmptyArray(S.String) } },
 *   ContradictionProposalContent: { fields: { fact: S.JsonObject } }
 * })
 * R.keys(DetectionBeliefSchema.fields).length // => 9
 * ```
 *
 * @category constructors
 */
export const makeDetectionBelief = <
  Ref,
  RefEncoded,
  RefMake,
  EvidenceIds,
  EvidenceIdsEncoded,
  EvidenceIdsMake
>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionDetectionVocabulary
  readonly BeliefVersionRef: FieldSchema<Ref, RefEncoded, RefMake>
  readonly ContradictionMatchBasis: {
    readonly fields: { readonly leftEvidenceIds: FieldSchema<EvidenceIds, EvidenceIdsEncoded, EvidenceIdsMake> }
  }
  readonly ContradictionProposalContent: { readonly fields: { readonly fact: S.Top } }
}) => {
  const { identity, vocabulary, BeliefVersionRef, ContradictionMatchBasis, ContradictionProposalContent } = config
  const { DetectionKey, DetectionPolarity } = vocabulary
  const EvidenceIds = ContradictionMatchBasis.fields.leftEvidenceIds
  const isProposalFact = S.is(ContradictionProposalContent.fields.fact)

  const assertionFitsProposal = S.makeFilter(
    (belief: {
      readonly subject: string
      readonly predicate: string
      readonly value: S.Json
      readonly polarity: S.Schema.Type<typeof DetectionPolarity>
    }) =>
      isProposalFact({
        subject: belief.subject,
        predicate: belief.predicate,
        value: belief.value,
        polarity: belief.polarity
      })
        ? undefined
        : "Expected an assertion fitting the shipped proposal fact bounds.",
    {
      title: "Assertion fits proposal fact",
      description: "Bounds the complete replacement assertion by the shipped proposal fact limits."
    }
  )

  const DetectionBeliefStructSchema = identity.annotate(
    S.Struct({
      ref: BeliefVersionRef,
      subject: DetectionKey,
      predicate: DetectionKey,
      value: S.Json,
      polarity: DetectionPolarity,
      evidenceIds: EvidenceIds,
      validFrom: S.DateTimeUtcFromMillis,
      validTo: S.OptionFromNullOr(S.DateTimeUtcFromMillis),
      modality: S.OptionFromOptionalKey(DetectionKey)
    }),
    "DetectionBeliefStruct",
    { description: "One immutable belief assertion supplied by a view caller." }
  )

  const DetectionBeliefSchema = DetectionBeliefStructSchema.mapFields((fields) => fields)
    .check(
      assertionFitsProposal,
      makeValidIntervalCheck({
        title: "Detection belief interval",
        description: "Requires a non-empty forward half-open belief interval."
      })
    )
    .pipe(
      identity.annotate("DetectionBelief", {
        description: "Validated immutable assertion; absent modality remains optional."
      })
    )

  return { DetectionBeliefSchema }
}

/**
 * The detector snapshot over the caller's detection belief class.
 *
 * **Details**
 *
 * Returns `ContradictionDetectionSnapshotSchema`: every belief of one view, each immutable edge version at most once,
 * and the predicates the caller declares single-valued (all others are treated as multi-valued).
 *
 * **Example** (Listing the snapshot fields)
 *
 * ```ts
 * import {
 *   makeContradictionDetectionSnapshot,
 *   makeContradictionDetectionVocabulary
 * } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { ContradictionDetectionSnapshotSchema } = makeContradictionDetectionSnapshot({
 *   identity,
 *   vocabulary: makeContradictionDetectionVocabulary({ identity }),
 *   DetectionBelief: S.Struct({ ref: S.Struct({ edgeVersionId: S.String }) })
 * })
 * R.keys(ContradictionDetectionSnapshotSchema.fields) // => ["beliefs", "singleValuedPredicates"]
 * ```
 *
 * @category constructors
 */
export const makeContradictionDetectionSnapshot = <
  Belief extends { readonly ref: { readonly edgeVersionId: unknown } },
  BeliefEncoded,
  BeliefMake
>(config: {
  readonly identity: SchemaIdentity
  readonly vocabulary: ContradictionDetectionVocabulary
  readonly DetectionBelief: FieldSchema<Belief, BeliefEncoded, BeliefMake>
}) => {
  const { identity, vocabulary, DetectionBelief } = config

  const UniqueBeliefs = S.Array(DetectionBelief).check(
    S.makeFilter(
      (beliefs: ReadonlyArray<Belief>) =>
        HashSet.size(HashSet.fromIterable(A.map(beliefs, (belief) => belief.ref.edgeVersionId))) === A.length(beliefs)
          ? undefined
          : "Expected distinct edgeVersionIds in the snapshot.",
      {
        title: "Unique snapshot beliefs",
        description: "Each immutable edge version occurs once in one view snapshot."
      }
    )
  )

  const ContradictionDetectionSnapshotSchema = identity.annotate(
    S.Struct({
      beliefs: UniqueBeliefs,
      singleValuedPredicates: S.Array(vocabulary.DetectionKey)
    }),
    "ContradictionDetectionSnapshot",
    { description: "Complete detector input; undeclared predicates are treated as multi-valued." }
  )

  return { ContradictionDetectionSnapshotSchema }
}

/**
 * The sealed detector output over the caller's candidate content class.
 *
 * **Details**
 *
 * Returns `DetectedContradictionSchema`: the complete candidate content plus its candidate key and digest, ready for
 * caller-owned stamping, with the content's forward half-open validity interval preserved.
 *
 * **Example** (Counting the detected contradiction fields)
 *
 * ```ts
 * import { makeContradictionVocabulary } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import { makeDetectedContradiction } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const { DetectedContradictionSchema } = makeDetectedContradiction({
 *   identity,
 *   contradiction: makeContradictionVocabulary({ identity }),
 *   ContradictionCandidateContent: {
 *     fields: {
 *       assessment: S.String,
 *       matchBasis: S.String,
 *       pair: S.String,
 *       validFrom: S.DateTimeUtcFromMillis,
 *       validTo: S.DateTimeUtcFromMillis.pipe(S.OptionFromNullOr)
 *     }
 *   }
 * })
 * R.keys(DetectedContradictionSchema.fields).length // => 7
 * ```
 *
 * @category constructors
 */
export const makeDetectedContradiction = <
  Assessment,
  AssessmentEncoded,
  AssessmentMake,
  MatchBasis,
  MatchBasisEncoded,
  MatchBasisMake,
  Pair,
  PairEncoded,
  PairMake
>(config: {
  readonly identity: SchemaIdentity
  readonly contradiction: Pick<ContradictionVocabulary, "ContradictionCandidateDigest" | "ContradictionCandidateKey">
  readonly ContradictionCandidateContent: {
    readonly fields: {
      readonly assessment: FieldSchema<Assessment, AssessmentEncoded, AssessmentMake>
      readonly matchBasis: FieldSchema<MatchBasis, MatchBasisEncoded, MatchBasisMake>
      readonly pair: FieldSchema<Pair, PairEncoded, PairMake>
      readonly validFrom: typeof S.DateTimeUtcFromMillis
      readonly validTo: S.OptionFromNullOr<typeof S.DateTimeUtcFromMillis>
    }
  }
}) => {
  const { identity, contradiction, ContradictionCandidateContent } = config

  const DetectedContradictionStructSchema = identity.annotate(
    S.Struct({
      ...ContradictionCandidateContent.fields,
      candidateKey: contradiction.ContradictionCandidateKey,
      candidateDigest: contradiction.ContradictionCandidateDigest
    }),
    "DetectedContradictionStruct",
    { description: "Pure emitted content and seals, ready for caller-owned stamping." }
  )

  const DetectedContradictionSchema = DetectedContradictionStructSchema.mapFields((fields) => fields)
    .check(
      makeValidIntervalCheck({
        title: "Detected contradiction interval",
        description: "Preserves the shipped content's non-empty half-open validity invariant."
      })
    )
    .pipe(
      identity.annotate("DetectedContradiction", {
        description: "Pure emitted content and seals with a valid half-open interval, ready for caller-owned stamping."
      })
    )

  return { DetectedContradictionSchema }
}
