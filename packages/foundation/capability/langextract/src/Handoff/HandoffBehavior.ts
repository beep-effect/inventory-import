/**
 * Produce verified annotations without losing any model candidate.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Model from "effect/ai/Model"
import * as Digest from "effect/crypto/Digest"

import type { AnnotationId } from "@beep/annotation/AnnotationId"
import type { Annotation } from "@beep/annotation/Kind"
import { mintAnnotationId } from "@beep/annotation/Kind"
import { CorefCandidate, ExtractionKinds, Mention, RelationCandidate } from "@beep/annotation/Kinds"
import { IRI } from "@beep/iri/Iri"
import { ActivityPin, ActivityStart, mintActivityId } from "@beep/jsonc/ActivityStart"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import * as Span from "@beep/observability/Span"
import { iri } from "@beep/rdf/Registry"
import type { TermIri } from "@beep/rdf/Term"
import { ContentHash } from "@beep/schema/ContentHash"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { mintCaptureId } from "@beep/text/Capture"
import type { OccurrenceId } from "@beep/text/Occurrence"
import { Anchored, mintOccurrenceId } from "@beep/text/Occurrence"
import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
import {
  VerifyTextAnchorAgainstVerifiedSourceInput,
  toTextAnchorVerificationReceipt,
  verifyTextAnchorAgainstVerifiedSource
} from "@beep/text/VerifiedTextAnchor"

import { alignCandidate } from "../Alignment/AlignmentBehavior.ts"
import { AlignmentSource } from "../Alignment/AlignmentModel.ts"
import { ExtractionInvariant } from "../Extraction/Extraction.errors.ts"
import type {
  GroundedExtractionMatchExact,
  GroundedExtractionMatchFuzzy,
  GroundedExtractionMatchLesser,
  GroundedExtractionMatchMinimalFold
} from "../Extraction/ExtractionModel.schema.ts"
import { ExtractionCandidate, GroundedExtraction } from "../Extraction/ExtractionModel.schema.ts"
import type { ExtractionTarget } from "../Target/TargetModel.schema.ts"
import { TargetAnnotation } from "../Target/TargetModel.schema.ts"
import {
  ExtractionActivity,
  ExtractionHandoff,
  ExtractionReading,
  ResidualCandidate,
  ResidualReason,
  extractionDocumentCodec
} from "./HandoffModel.schema.ts"

type ExtractionAnnotation = Annotation<typeof ExtractionKinds>

type AlignedExtraction =
  | GroundedExtractionMatchExact
  | GroundedExtractionMatchLesser
  | GroundedExtractionMatchMinimalFold
  | GroundedExtractionMatchFuzzy

interface MentionDeclaration {
  readonly class: TermIri
  readonly coreference: O.Option<string>
}

interface RelationDeclaration {
  readonly subject: string
  readonly predicate: string
  readonly object: string
  readonly predicates: R.ReadonlyRecord<string, TermIri>
  readonly endpoint: TermIri
}

interface PendingRelation {
  readonly candidate: number
  readonly extraction: AlignedExtraction
  readonly declaration: RelationDeclaration
  readonly evidence: Anchored
}

// The run's tables, filled in candidate order and read once when the document is assembled.
interface HandoffState {
  readonly anchors: MutableList.MutableList<Anchored>
  readonly annotations: MutableList.MutableList<ExtractionAnnotation>
  readonly annotationRows: MutableHashMap.MutableHashMap<AnnotationId, ExtractionAnnotation>
  readonly readings: MutableHashMap.MutableHashMap<AnnotationId, A.NonEmptyReadonlyArray<ExtractionReading>>
  readonly residual: MutableList.MutableList<ResidualCandidate>
  readonly clusters: MutableHashMap.MutableHashMap<string, HashSet.HashSet<AnnotationId>>
  readonly relations: MutableList.MutableList<PendingRelation>
}

interface HandoffInput {
  readonly targets: A.NonEmptyReadonlyArray<ExtractionTarget>
  readonly verified: VerifiedSourceText
  readonly candidates: ReadonlyArray<GroundedExtraction>
  readonly overCap?: ReadonlyArray<ExtractionCandidate>
  readonly activity: ExtractionActivity
  readonly at: DateTime.Utc
}

interface CandidateStep {
  readonly state: HandoffState
  readonly input: HandoffInput
  readonly candidate: number
}

const mintAnnotation = mintAnnotationId(ExtractionKinds)
const utf8 = new TextEncoder()

/**
 * Mint the extraction activity before calling the model.
 *
 * **Details**
 *
 * The activity names the model provider and model it runs under, the digest of the prompt, the capture of the
 * source it reads and when it started, and its id is the hash of those facts.
 *
 * **Example** (Inspect the start constructor)
 *
 * ```ts
 * import { startExtraction } from "@beep/langextract/Handoff/HandoffBehavior"
 * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 *
 * const startFor = (source: SourceTextIdentity) => startExtraction({ prompt: "Extract named people", source, started: 0 })
 * typeof startFor // => "function"
 * ```
 *
 * @category constructors
 */
export const startExtraction = Effect.fn("LangExtract.startExtraction")(function* (input: {
  readonly prompt: string
  readonly source: SourceTextIdentity
  readonly started: number
}): Effect.fn.Return<ExtractionActivity, PreimageMintError, Model.ProviderName | Model.ModelName | Digest.Digest> {
  const engine = yield* Model.ProviderName
  const edition = yield* Model.ModelName
  const digest = yield* Digest.Digest
  const capture = yield* mintCaptureId(input.source)
  const promptHex = yield* digest.digestHex(Digest.sha256, utf8.encode(input.prompt))
  const start = ActivityStart.make({
    operation: IRI.make(iri("operation:Extract")),
    pin: ActivityPin.cases.Engine.make({ engine, edition }),
    promptDigest: O.some(Sha256PrefixedDigest.make(`sha256:${promptHex}`)),
    used: HashSet.make(ContentHash.make(capture)),
    started: DateTime.makeUnsafe(input.started)
  })
  const id = yield* mintActivityId(start)
  return ExtractionActivity.make({ id, start })
})

const verify = (proof: { readonly verified: VerifiedSourceText; readonly anchor: TextAnchor }) =>
  verifyTextAnchorAgainstVerifiedSource(
    VerifyTextAnchorAgainstVerifiedSourceInput.make({ anchor: proof.anchor, verifiedSource: proof.verified })
  ).pipe(
    Effect.map((verified) => Anchored.make({ receipt: toTextAnchorVerificationReceipt(verified) })),
    Effect.option
  )

const endpointAnchor = (endpoint: {
  readonly evidence: TextAnchor
  readonly surface: string
}): O.Option<TextAnchor> => {
  const candidate = ExtractionCandidate.makeOption({ label: "endpoint", text: endpoint.surface })
  if (O.isNone(candidate)) return O.none()
  const extraction = alignCandidate(
    candidate.value,
    AlignmentSource.make({ sourceText: endpoint.evidence.quote, fuzzyThreshold: UnitInterval.make(1) })
  )
  if (!GroundedExtraction.isAnyOf(["MatchExact", "MatchLesser", "MatchMinimalFold"])(extraction)) return O.none()
  return TextAnchor.makeOption({
    startChar: S.Natural.make(endpoint.evidence.startChar + extraction.anchor.startChar),
    endChar: S.Natural.make(endpoint.evidence.startChar + extraction.anchor.endChar),
    quote: extraction.anchor.quote
  })
}

const mintOccurrence = (anchored: Anchored) =>
  mintOccurrenceId(anchored).pipe(Effect.catch(() => Effect.die(ExtractionInvariant.make({ step: "occurrence mint" }))))

const addAnnotation = Effect.fnUntraced(function* (input: {
  readonly state: HandoffState
  readonly annotation: ExtractionAnnotation
}): Effect.fn.Return<AnnotationId, never, Digest.Digest> {
  const id = yield* mintAnnotation(input.annotation).pipe(
    Effect.catch(() => Effect.die(ExtractionInvariant.make({ step: "annotation mint" })))
  )
  MutableList.append(input.state.annotations, input.annotation)
  MutableHashMap.set(input.state.annotationRows, id, input.annotation)
  return id
})

const addMention = Effect.fnUntraced(function* (input: {
  readonly state: HandoffState
  readonly anchored: Anchored
  readonly classIri: TermIri
}): Effect.fn.Return<AnnotationId, never, Digest.Digest> {
  MutableList.append(input.state.anchors, input.anchored)
  const target = yield* mintOccurrence(input.anchored)
  return yield* addAnnotation({
    state: input.state,
    annotation: ExtractionKinds.Mention.case.make({
      targets: HashSet.make(target),
      body: Mention.make({ class: input.classIri })
    })
  })
})

const addReading = (input: {
  readonly state: HandoffState
  readonly id: AnnotationId
  readonly extraction: AlignedExtraction
  readonly candidate: number
}): void => {
  const reading = ExtractionReading.make({
    candidate: S.Natural.make(input.candidate),
    label: input.extraction.label,
    text: input.extraction.text,
    attributes: input.extraction.attributes,
    confidence: input.extraction.confidence,
    alignment: input.extraction.alignmentStatus
  })
  const readings = MutableHashMap.get(input.state.readings, input.id).pipe(
    O.match({
      onNone: (): A.NonEmptyReadonlyArray<ExtractionReading> => A.of(reading),
      onSome: (existing) => A.append(existing, reading)
    })
  )
  MutableHashMap.set(input.state.readings, input.id, readings)
}

const refuse = (input: {
  readonly state: HandoffState
  readonly extraction: GroundedExtraction
  readonly candidate: number
  readonly reason: ResidualReason
}): void => {
  const extraction = input.extraction
  MutableList.append(
    input.state.residual,
    ResidualCandidate.make({
      candidate: S.Natural.make(input.candidate),
      label: extraction.label,
      text: extraction.text,
      attributes: extraction.attributes,
      confidence: extraction.confidence,
      alignment: extraction.alignmentStatus,
      reason: input.reason,
      anchor: GroundedExtraction.guards.Unaligned(extraction) ? O.none() : O.some(extraction.anchor)
    })
  )
}

const joinCluster = (input: {
  readonly state: HandoffState
  readonly key: string
  readonly id: AnnotationId
}): void => {
  const members = MutableHashMap.get(input.state.clusters, input.key).pipe(
    O.match({
      onNone: () => HashSet.make(input.id),
      onSome: (known) => HashSet.add(known, input.id)
    })
  )
  MutableHashMap.set(input.state.clusters, input.key, members)
}

const readMention = Effect.fnUntraced(function* (
  step: CandidateStep & {
    readonly extraction: AlignedExtraction
    readonly anchored: Anchored
    readonly declaration: MentionDeclaration
  }
): Effect.fn.Return<void, never, Digest.Digest> {
  const { candidate, declaration, extraction, state } = step
  const id = yield* addMention({ state, anchored: step.anchored, classIri: declaration.class })
  addReading({ state, id, extraction, candidate })
  const cluster = O.flatMap(declaration.coreference, (attribute) =>
    O.flatMap(extraction.attributes, (attributes) => R.get(attributes, attribute))
  )
  if (O.isSome(cluster)) joinCluster({ state, key: `${declaration.class}\u0000${cluster.value}`, id })
})

const readCandidate = Effect.fnUntraced(function* (
  step: CandidateStep & { readonly extraction: GroundedExtraction }
): Effect.fn.Return<void, never, Digest.Digest> {
  const { candidate, extraction, input, state } = step
  if (GroundedExtraction.guards.Unaligned(extraction)) {
    return refuse({ state, extraction, candidate, reason: ResidualReason.Enum.Unaligned })
  }
  const target = A.findFirst(input.targets, (declared) => declared.name === extraction.label)
  if (O.isNone(target)) return refuse({ state, extraction, candidate, reason: ResidualReason.Enum.UnmappedLabel })
  const anchored = yield* verify({ verified: input.verified, anchor: extraction.anchor })
  if (O.isNone(anchored)) {
    return refuse({ state, extraction, candidate, reason: ResidualReason.Enum.VerificationRefused })
  }
  yield* TargetAnnotation.match(target.value.annotates, {
    Mention: (declaration) => readMention({ ...step, extraction, anchored: anchored.value, declaration }),
    Relation: (declaration) =>
      Effect.sync(() => {
        MutableList.append(state.relations, { candidate, extraction, declaration, evidence: anchored.value })
      })
  })
})

interface ResolvedRelation {
  readonly predicate: TermIri
  readonly subject: TextAnchor
  readonly object: TextAnchor
}

const resolveRelation = (relation: PendingRelation): Result.Result<ResolvedRelation, ResidualReason> => {
  const { declaration, extraction } = relation
  const attributes = O.flatMap(extraction.attributes, (values) =>
    O.all({
      subject: R.get(values, declaration.subject),
      object: R.get(values, declaration.object),
      predicate: R.get(values, declaration.predicate)
    })
  )
  if (O.isNone(attributes)) return Result.fail(ResidualReason.Enum.RelationAttributeMissing)
  const predicate = R.get(declaration.predicates, attributes.value.predicate)
  if (O.isNone(predicate)) return Result.fail(ResidualReason.Enum.UnmappedPredicate)
  const endpoints = O.all({
    subject: endpointAnchor({ evidence: extraction.anchor, surface: attributes.value.subject }),
    object: endpointAnchor({ evidence: extraction.anchor, surface: attributes.value.object })
  })
  if (O.isNone(endpoints)) return Result.fail(ResidualReason.Enum.RelationEndpointUnresolved)
  return Result.succeed({ predicate: predicate.value, ...endpoints.value })
}

const readRelation = Effect.fnUntraced(function* (step: {
  readonly state: HandoffState
  readonly input: HandoffInput
  readonly relation: PendingRelation
}): Effect.fn.Return<void, never, Digest.Digest> {
  const { input, relation, state } = step
  const { candidate, declaration, evidence, extraction } = relation
  const resolved = resolveRelation(relation)
  if (Result.isFailure(resolved)) return refuse({ state, extraction, candidate, reason: resolved.failure })
  const subject = yield* verify({ verified: input.verified, anchor: resolved.success.subject })
  const object = yield* verify({ verified: input.verified, anchor: resolved.success.object })
  const endpoints = O.all({ subject, object })
  if (O.isNone(endpoints)) {
    return refuse({ state, extraction, candidate, reason: ResidualReason.Enum.RelationEndpointUnresolved })
  }
  const subjectId = yield* addMention({ state, anchored: endpoints.value.subject, classIri: declaration.endpoint })
  const objectId = yield* addMention({ state, anchored: endpoints.value.object, classIri: declaration.endpoint })
  MutableList.append(state.anchors, evidence)
  const target = yield* mintOccurrence(evidence)
  const id = yield* addAnnotation({
    state,
    annotation: ExtractionKinds.RelationCandidate.case.make({
      targets: HashSet.make(target),
      body: RelationCandidate.make({ subject: subjectId, object: objectId, predicate: resolved.success.predicate })
    })
  })
  addReading({ state, id, extraction, candidate })
})

const corefTargets = (cluster: {
  readonly state: HandoffState
  readonly members: HashSet.HashSet<AnnotationId>
}): HashSet.HashSet<OccurrenceId> =>
  cluster.members.pipe(
    A.fromIterable,
    A.reduce(HashSet.empty<OccurrenceId>(), (targets, member) =>
      MutableHashMap.get(cluster.state.annotationRows, member).pipe(
        O.match({
          onNone: () => targets,
          onSome: (row) => HashSet.union(targets, row.targets)
        })
      )
    )
  )

const addCorefCandidates = (state: HandoffState): Effect.Effect<void, never, Digest.Digest> =>
  state.clusters.pipe(
    MutableHashMap.values,
    A.fromIterable,
    A.filter((members) => HashSet.size(members) >= 2),
    Effect.forEach(
      (members) =>
        addAnnotation({
          state,
          annotation: ExtractionKinds.CorefCandidate.case.make({
            targets: corefTargets({ state, members }),
            body: CorefCandidate.make({ members })
          })
        }),
      { concurrency: 1, discard: true }
    )
  )

const overCapResidual = (skipped: {
  readonly firstIndex: number
  readonly overCap: ReadonlyArray<ExtractionCandidate>
}): ReadonlyArray<ResidualCandidate> =>
  A.map(skipped.overCap, (candidate, index) =>
    ResidualCandidate.make({
      candidate: S.Natural.make(skipped.firstIndex + index),
      label: candidate.label,
      text: candidate.text,
      attributes: candidate.attributes,
      confidence: candidate.confidence,
      alignment: "Unaligned",
      reason: "OverExtractionCap"
    })
  )

/**
 * Verify the aligner's anchors, mint typed candidates and retain every unrepresented reading.
 *
 * **Details**
 *
 * `candidates` holds attempted alignments. Optional `overCap` holds parsed candidates
 * skipped by the alignment cap; they become `OverExtractionCap` residuals without
 * an anchor. Both lists contribute to the lossless candidate count.
 *
 * **Example** (Inspect the handoff producer)
 *
 * ```ts
 * import { handoff } from "@beep/langextract/Handoff/HandoffBehavior"
 *
 * typeof handoff // => "function"
 * ```
 *
 * @category constructors
 */
export const handoff = Effect.fn("LangExtract.handoff")(function* (
  input: HandoffInput
): Effect.fn.Return<ExtractionHandoff, never, Digest.Digest> {
  const state: HandoffState = {
    anchors: MutableList.make(),
    annotations: MutableList.make(),
    annotationRows: MutableHashMap.empty(),
    readings: MutableHashMap.empty(),
    residual: MutableList.make(),
    clusters: MutableHashMap.empty(),
    relations: MutableList.make()
  }
  yield* Effect.forEach(
    input.candidates,
    (extraction, candidate) => readCandidate({ state, input, candidate, extraction }),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(MutableList.toArray(state.relations), (relation) => readRelation({ state, input, relation }), {
    concurrency: 1,
    discard: true
  })
  yield* addCorefCandidates(state)
  const overCap = O.fromUndefinedOr(input.overCap).pipe(A.fromOption, A.flatten)
  const residual = A.appendAll(
    MutableList.toArray(state.residual),
    overCapResidual({ firstIndex: input.candidates.length, overCap })
  )
  const document = yield* extractionDocumentCodec
    .assemble({
      text: input.verified.source,
      anchors: MutableList.toArray(state.anchors),
      annotations: MutableList.toArray(state.annotations),
      generation: { activity: input.activity.id, at: O.some(input.at) }
    })
    .pipe(Effect.catch(() => Effect.die(ExtractionInvariant.make({ step: "document assembly" }))))
  yield* Span.note({
    "app.activity.id": input.activity.id,
    "app.activity.generated": HashMap.size(document.annotations)
  })
  return ExtractionHandoff.make({
    document,
    activity: input.activity,
    candidateCount: S.Natural.make(input.candidates.length + overCap.length),
    readings: HashMap.fromIterable(state.readings),
    residual
  })
})
