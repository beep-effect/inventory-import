/**
 * Lossless annotation handoff, its producer and candidate readings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { makeDocumentCodec } from "@beep/annotation/AnnotationDocument"
import { AnnotationId } from "@beep/annotation/AnnotationId"
import { ExtractionDocument, ExtractionKinds } from "@beep/annotation/Kinds"
import { ActivityStart } from "@beep/jsonc/ActivityStart"
import { ActivityId } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { TextAnchor } from "@beep/text/TextAnchor"

import { AlignmentStatus, ExtractionCandidate } from "../Extraction/ExtractionModel.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Why an extraction candidate remains residual.
 *
 * **Example** (Inspect residual reasons)
 *
 * ```ts
 * import { ResidualReason } from "@beep/langextract/Handoff/HandoffModel"
 *
 * ResidualReason.is.Unaligned("Unaligned") // => true
 * ```
 *
 * @see {@link ResidualReason.Encoded} for the input alternatives including `"Unaligned"` and `"UnmappedLabel"`
 * @category models
 */
export const ResidualReason = LiteralKit([
  "Unaligned",
  "UnmappedLabel",
  "VerificationRefused",
  "RelationAttributeMissing",
  "UnmappedPredicate",
  "RelationEndpointUnresolved",
  "OverExtractionCap"
]).pipe($I.annotate("ResidualReason", { description: "Why an extraction candidate remains residual." }))

export type ResidualReason = typeof ResidualReason.Type

export declare namespace ResidualReason {
  /**
   * Encoded representation of {@link ResidualReason}.
   *
   * @see {@link ResidualReason} for the schema that distinguishes the cases including `"Unaligned"` and `"UnmappedLabel"`
   * @category models
   */
  export type Encoded =
    | "Unaligned"
    | "UnmappedLabel"
    | "VerificationRefused"
    | "RelationAttributeMissing"
    | "UnmappedPredicate"
    | "RelationEndpointUnresolved"
    | "OverExtractionCap"
}

const CandidateFields = {
  candidate: S.Natural.annotateKey({ description: "The candidate's index in the parsed model output." }),
  ...ExtractionCandidate.fields
}

interface CandidateEncoded extends ExtractionCandidate.Encoded {
  readonly candidate: number
}

/**
 * The model reading that became one annotation.
 *
 * **Example** (Read a candidate)
 *
 * ```ts
 * import { ExtractionReading } from "@beep/langextract/Handoff/HandoffModel"
 *
 * const reading = ExtractionReading.make({ candidate: 0, label: "person", text: "Ada", alignment: "MatchExact" })
 * reading.candidate // => 0
 * ```
 *
 * @see {@link ExtractionReading.Encoded} for the candidate fields and their alignment
 * @category models
 */
export class ExtractionReading extends S.Opaque<ExtractionReading, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CandidateFields,
    alignment: AlignmentStatus.pick(["MatchExact", "MatchLesser", "MatchMinimalFold", "MatchFuzzy"])
  }).pipe($I.annotate("ExtractionReading", { description: "The model reading that became one annotation." }))
) {}

export declare namespace ExtractionReading {
  /**
   * Encoded representation of {@link ExtractionReading}.
   *
   * @see {@link ExtractionReading} for how the schema checks the candidate fields and their alignment
   * @category models
   */
  export interface Encoded extends CandidateEncoded {
    readonly alignment: "MatchExact" | "MatchLesser" | "MatchMinimalFold" | "MatchFuzzy"
  }
}

/**
 * An unrepresented extraction candidate and its refusal.
 *
 * **Details**
 *
 * Alignment is `Unaligned` when there is no aligned proof, and the anchor is kept exactly when alignment found one.
 * For an `OverExtractionCap` reason, alignment was not attempted; the reason distinguishes it from a failed
 * alignment.
 *
 * **Example** (Keep an unaligned candidate)
 *
 * ```ts
 * import { ResidualCandidate } from "@beep/langextract/Handoff/HandoffModel"
 *
 * const residual = ResidualCandidate.make({
 *   candidate: 0,
 *   label: "person",
 *   text: "Ada",
 *   alignment: "Unaligned",
 *   reason: "Unaligned"
 * })
 * residual.reason // => "Unaligned"
 * ```
 *
 * @see {@link ResidualCandidate.Encoded} for fields such as `alignment` and `anchor`
 * @see {@link ResidualReason} for the reasons a candidate can remain unresolved
 * @category models
 */
export class ResidualCandidate extends S.Opaque<ResidualCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    ...CandidateFields,
    alignment: AlignmentStatus,
    anchor: TextAnchor.pipe(
      S.annotateKey({ description: "The aligned anchor, kept when alignment found one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: ResidualReason
  })
    .check(
      S.makeFilter((candidate) => O.isSome(candidate.anchor) === !AlignmentStatus.is.Unaligned(candidate.alignment), {
        title: "Residual Anchor Matches Alignment",
        description: "Exactly aligned residuals retain their anchor."
      })
    )
    .pipe($I.annotate("ResidualCandidate", { description: "An unrepresented extraction candidate and its refusal." }))
) {}

export declare namespace ResidualCandidate {
  /**
   * Encoded representation of {@link ResidualCandidate}.
   *
   * @see {@link ResidualCandidate} for the schema that checks fields such as `alignment` and `anchor`
   * @category models
   */
  export interface Encoded extends CandidateEncoded {
    readonly alignment: AlignmentStatus.Encoded
    readonly anchor?: TextAnchor.Encoded
    readonly reason: ResidualReason.Encoded
  }
}

/**
 * The extraction activity minted before the model call.
 *
 * **Example** (Read an activity id)
 *
 * ```ts
 * import type { ExtractionActivity } from "@beep/langextract/Handoff/HandoffModel"
 *
 * const idOf = (activity: ExtractionActivity) => activity.id
 * typeof idOf // => "function"
 * ```
 *
 * @see {@link ExtractionActivity.Encoded} for the `id` and `start` fields
 * @category models
 */
export class ExtractionActivity extends S.Opaque<ExtractionActivity, { readonly brand: unique symbol }>()(
  S.Struct({ id: ActivityId, start: ActivityStart }).pipe(
    $I.annotate("ExtractionActivity", { description: "The extraction activity minted before the model call." })
  )
) {}

export declare namespace ExtractionActivity {
  /**
   * Encoded representation of {@link ExtractionActivity}.
   *
   * @see {@link ExtractionActivity} for the schema that checks the `id` and `start` fields
   * @category models
   */
  export interface Encoded {
    readonly id: `sha256:${string}`
    readonly start: ActivityStart.Encoded
  }
}

interface CandidateAccount {
  readonly candidateCount: number
  readonly readings: HashMap.HashMap<AnnotationId, ReadonlyArray<ExtractionReading>>
  readonly residual: ReadonlyArray<ResidualCandidate>
}

const keepsCandidates = (handoff: CandidateAccount): boolean => {
  const residualIndices = A.map(handoff.residual, (candidate) => candidate.candidate)
  const indices = pipe(
    HashMap.toValues(handoff.readings),
    A.flatMap(A.map((reading: ExtractionReading) => reading.candidate)),
    A.appendAll(residualIndices),
    A.sort(Order.Number)
  )
  return indices.length === handoff.candidateCount && A.every(indices, (index, position) => index === position)
}

/**
 * Verified annotations and lossless per-candidate readings and residual.
 *
 * **Details**
 *
 * A checked document, its activity, readings and residual, accounting for every parsed candidate: each reading key
 * is an annotation, every generation names this run, and the candidate indices are exactly zero through
 * `candidateCount` minus one, each once.
 *
 * **Example** (Count candidates)
 *
 * ```ts
 * import type { ExtractionHandoff } from "@beep/langextract/Handoff/HandoffModel"
 *
 * const count = (handoff: ExtractionHandoff) => handoff.candidateCount
 * typeof count // => "function"
 * ```
 *
 * @see {@link ExtractionHandoff.Encoded} for fields such as `document` and `activity`
 * @category models
 */
export class ExtractionHandoff extends S.Opaque<ExtractionHandoff, { readonly brand: unique symbol }>()(
  S.Struct({
    document: ExtractionDocument,
    activity: ExtractionActivity,
    candidateCount: S.Natural,
    readings: S.HashMap(AnnotationId, S.NonEmptyArray(ExtractionReading)),
    residual: S.Array(ResidualCandidate)
  })
    .check(
      S.makeFilter(
        (handoff) => HashMap.every(handoff.readings, (_, key) => HashMap.has(handoff.document.annotations, key)),
        { title: "Readings Resolve", description: "Each reading key is an annotation." }
      ),
      S.makeFilter(
        (handoff) =>
          HashMap.every(handoff.document.attribution, (generations) =>
            HashSet.every(generations, (generation) => generation.activity === handoff.activity.id)
          ),
        { title: "Generations Name Activity", description: "Every generation names this run." }
      ),
      S.makeFilter(keepsCandidates, {
        title: "Candidates Lossless",
        description: "Candidate indices are exactly zero through candidateCount minus one, each once."
      })
    )
    .pipe(
      $I.annotate("ExtractionHandoff", {
        description: "Verified annotations and lossless per-candidate readings and residual."
      })
    )
) {
  /**
   * Encode a handoff to its structural wire form, before the document's canonical JSON replaces its document.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ExtractionHandoff)

  /**
   * The handoff's JSON codec: the pure checks of every part, without the document's key verification.
   *
   * @category converting
   */
  static readonly Json = S.toCodecJson(ExtractionHandoff).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

export declare namespace ExtractionHandoff {
  /**
   * Encoded representation of {@link ExtractionHandoff}.
   *
   * @see {@link ExtractionHandoff} for the schema that checks fields such as `document` and `activity`
   * @category models
   */
  export interface Encoded {
    readonly document: ExtractionDocument.Encoded
    readonly activity: ExtractionActivity.Encoded
    readonly candidateCount: number
    readonly readings: HashMap.HashMap<
      AnnotationId.Encoded,
      readonly [ExtractionReading.Encoded, ...ReadonlyArray<ExtractionReading.Encoded>]
    >
    readonly residual: ReadonlyArray<ResidualCandidate.Encoded>
  }
}

/**
 * Why checked handoff decoding refused the wire input.
 *
 * **Example** (Inspect wire refusals)
 *
 * ```ts
 * import { HandoffRefusal } from "@beep/langextract/Handoff/HandoffModel"
 *
 * HandoffRefusal.literals // => ["ActivityIdMismatch", "ReadingsKeyRepeated"]
 * ```
 *
 * @see {@link HandoffRefusal.Encoded} for the input alternatives `"ActivityIdMismatch"` and `"ReadingsKeyRepeated"`
 * @category models
 */
export const HandoffRefusal = LiteralKit(["ActivityIdMismatch", "ReadingsKeyRepeated"]).pipe(
  $I.annotate("HandoffRefusal", { description: "Why checked handoff decoding refused the wire input." })
)

export type HandoffRefusal = typeof HandoffRefusal.Type

export declare namespace HandoffRefusal {
  /**
   * Encoded representation of {@link HandoffRefusal}.
   *
   * @see {@link HandoffRefusal} for the schema that distinguishes the cases `"ActivityIdMismatch"` and `"ReadingsKeyRepeated"`
   * @category models
   */
  export type Encoded = "ActivityIdMismatch" | "ReadingsKeyRepeated"
}

/**
 * A handoff's activity or readings keys failed verification.
 *
 * **Example** (Inspect a refusal)
 *
 * ```ts
 * import { HandoffRefused } from "@beep/langextract/Handoff/HandoffModel"
 *
 * HandoffRefused.make({ reason: "ReadingsKeyRepeated", key: "duplicate" }).reason // => "ReadingsKeyRepeated"
 * ```
 *
 * @see {@link HandoffRefused.Encoded} for fields such as `_tag` and `reason`
 * @category errors
 */
export class HandoffRefused extends S.TaggedError<HandoffRefused, { readonly brand: unique symbol }>(
  $I.id("HandoffRefused")
)(
  "HandoffRefused",
  { reason: HandoffRefusal, key: S.String },
  { description: "A handoff's activity or readings keys failed verification." }
) {}

export declare namespace HandoffRefused {
  /**
   * Encoded representation of {@link HandoffRefused}.
   *
   * @see {@link HandoffRefused} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HandoffRefused"
    readonly reason: HandoffRefusal.Encoded
    readonly key: string
  }
}

/**
 * The document codec used by both the producer and the wire path.
 *
 * **Example** (Inspect the checked codec)
 *
 * ```ts
 * import { extractionDocumentCodec } from "@beep/langextract/Handoff/HandoffModel"
 *
 * typeof extractionDocumentCodec.decode // => "function"
 * ```
 *
 * @category constants
 */
export const extractionDocumentCodec = makeDocumentCodec({ schema: ExtractionDocument, kinds: ExtractionKinds })
