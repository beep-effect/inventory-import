/**
 * Alignment data model: match lattice schemas, the alignment source context,
 * and the schema transformations that ground extraction candidates.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { TextAnchor } from "@beep/text/TextAnchor"
import { getSomesStruct } from "@beep/utils/Option"

import type { LangExtractRequest } from "../Extraction/ExtractionModel.schema.ts"
import {
  AlignmentStatus,
  ExtractionCandidate,
  GroundedExtraction,
  LangExtractOptions
} from "../Extraction/ExtractionModel.schema.ts"
import { $I } from "../internal/identity.ts"
import { alignCandidate, alignCandidates } from "./AlignmentBehavior.ts"
import { DEFAULT_FUZZY_THRESHOLD, DEFAULT_MAX_EXTRACTIONS } from "./AlignmentConfig.schema.ts"

/**
 * Alignment status of a successfully matched candidate; absence of a match is Option.none, never a member.
 *
 * **Details**
 *
 * Derived from {@link AlignmentStatus} minus `Unaligned`, so the "no match" case
 * cannot leak into a matched tuple.
 *
 * **Example** (Check aligned status membership)
 *
 * ```ts
 * import { AlignedStatus } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * AlignedStatus.is.MatchExact("MatchExact") // => true
 * ```
 *
 * @see {@link AlignedStatus.Encoded} for the input alternatives including `"MatchExact"` and `"MatchLesser"`
 * @category models
 */
export const AlignedStatus = AlignmentStatus.pick(["MatchExact", "MatchLesser", "MatchMinimalFold", "MatchFuzzy"]).pipe(
  $I.annotate("AlignedStatus", {
    description:
      "Alignment status of a successfully matched candidate; absence of a match is Option.none, never a member."
  })
)

export type AlignedStatus = typeof AlignedStatus.Type

export declare namespace AlignedStatus {
  /**
   * Encoded representation of {@link AlignedStatus}.
   *
   * @see {@link AlignedStatus} for the schema that distinguishes the cases including `"MatchExact"` and `"MatchLesser"`
   * @category models
   */
  export type Encoded = "MatchExact" | "MatchLesser" | "MatchMinimalFold" | "MatchFuzzy"
}

/**
 * A raw source slice located by one match attempt: start offset plus the exact matched text.
 *
 * **Example** (Type a matched slice)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import type { MatchedText } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const match: MatchedText = [S.Natural.make(4), "Lovelace"]
 * match[1] // => "Lovelace"
 * ```
 *
 * @see {@link MatchedText.Encoded} for the number paired with the matching text
 * @category models
 */
export const MatchedText = S.Tuple([
  S.Natural.pipe(S.annotateKey({ description: "UTF-16 start offset of the matched slice in the source text." })),
  S.String.pipe(S.annotateKey({ description: "Exact raw source slice the candidate query matched." }))
]).pipe(
  $I.annotate("MatchedText", {
    description: "A raw source slice located by one match attempt: start offset plus the exact matched text."
  })
)

export type MatchedText = typeof MatchedText.Type

export declare namespace MatchedText {
  /**
   * Encoded representation of {@link MatchedText}.
   *
   * @see {@link MatchedText} for the schema that checks the number paired with the matching text
   * @category models
   */
  export type Encoded = readonly [number, string]
}

/**
 * A fuzzy match window with its similarity score in [0, 1].
 *
 * **Example** (Type a scored match)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import type { ScoredMatch } from "@beep/langextract/Alignment/AlignmentModel"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const scored: ScoredMatch = [S.Natural.make(0), "Acme.", UnitInterval.make(0.8)]
 * scored[2] // => 0.8
 * ```
 *
 * @see {@link ScoredMatch.Encoded} for the tuple containing the match text and two numbers
 * @category models
 */
export const ScoredMatch = S.Tuple([
  MatchedText.elements[0].pipe(
    S.annotateKey({ description: "UTF-16 start offset of the scored window in the source text." })
  ),
  MatchedText.elements[1].pipe(
    S.annotateKey({ description: "Exact raw source window the similarity score was computed against." })
  ),
  UnitInterval.pipe(
    S.annotateKey({ description: "Levenshtein similarity of the window against the query, in [0, 1]." })
  )
]).pipe(
  $I.annotate("ScoredMatch", {
    description: "A fuzzy match window with its similarity score in [0, 1]."
  })
)

export type ScoredMatch = typeof ScoredMatch.Type

export declare namespace ScoredMatch {
  /**
   * Encoded representation of {@link ScoredMatch}.
   *
   * @see {@link ScoredMatch} for the schema that checks the tuple containing the match text and two numbers
   * @category models
   */
  export type Encoded = readonly [number, string, number]
}

/**
 * A successful match tagged with the alignment tier that produced it.
 *
 * **Example** (Type an aligned match)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import type { AlignedMatch } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const aligned: AlignedMatch = ["MatchExact", S.Natural.make(0), "Ada"]
 * aligned[0] // => "MatchExact"
 * ```
 *
 * @see {@link AlignedMatch.Encoded} for the alignment status, number and text tuple
 * @category models
 */
export const AlignedMatch = S.Tuple([
  AlignedStatus.pipe(
    S.annotateKey({
      description: "Alignment tier (exact, lesser, minimal fold, or fuzzy) that produced the match."
    })
  ),
  MatchedText.elements[0].pipe(
    S.annotateKey({ description: "UTF-16 start offset of the matched slice in the source text." })
  ),
  MatchedText.elements[1].pipe(S.annotateKey({ description: "Exact raw source slice the candidate query matched." }))
]).pipe(
  $I.annotate("AlignedMatch", {
    description: "A successful match tagged with the alignment tier that produced it."
  })
)

export type AlignedMatch = typeof AlignedMatch.Type

export declare namespace AlignedMatch {
  /**
   * Encoded representation of {@link AlignedMatch}.
   *
   * @see {@link AlignedMatch} for the schema that checks the alignment status, number and text tuple
   * @category models
   */
  export type Encoded = readonly [AlignedStatus.Encoded, number, string]
}

/**
 * Source text plus resolved alignment options consumed by one deterministic alignment run.
 *
 * **Details**
 *
 * Both options resolve at construction time through schema constructor
 * defaults, so behavior never juggles an `Option` or recomputes fallbacks.
 *
 * **Example** (Construct an alignment source)
 *
 * ```ts
 * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const source = AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." })
 * source.fuzzyThreshold // => 0.82
 * ```
 *
 * @see {@link AlignmentSource.Encoded} for fields such as `fuzzyThreshold` and `maxExtractions`
 * @category models
 */
export class AlignmentSource extends S.Opaque<AlignmentSource, { readonly brand: unique symbol }>()(
  S.Struct({
    fuzzyThreshold: UnitInterval.pipe(
      S.annotateKey({ description: "The fuzzy-match acceptance threshold this run uses." }),
      S.withConstructorDefault(Effect.succeed(DEFAULT_FUZZY_THRESHOLD))
    ),
    maxExtractions: S.Natural.pipe(
      S.annotateKey({ description: "The most candidates this run aligns." }),
      S.withConstructorDefault(Effect.succeed(DEFAULT_MAX_EXTRACTIONS))
    ),
    sourceText: S.String
  }).pipe(
    $I.annotate("AlignmentSource", {
      description: "Source text plus resolved alignment options consumed by one deterministic alignment run."
    })
  )
) {
  /**
   * Resolve an alignment source from source text and decoded extraction options.
   *
   * @category constructors
   */
  static readonly fromOptions: {
    /**
     * Data-last: the options first, giving a function over the source text.
     *
     * **Example** (Resolve a source in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
     * import { LangExtractOptions } from "@beep/langextract/Extraction/ExtractionModel"
     *
     * pipe("Ada", AlignmentSource.fromOptions(LangExtractOptions.make({}))).maxExtractions // => 256
     * ```
     */
    (options: LangExtractOptions): (sourceText: string) => AlignmentSource
    /**
     * Data-first: the source text and options in one call.
     *
     * **Example** (Resolve a source directly)
     *
     * ```ts
     * import * as S from "effect/Schema"
     * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
     * import { LangExtractOptions } from "@beep/langextract/Extraction/ExtractionModel"
     *
     * const options = LangExtractOptions.make({ maxExtractions: S.Natural.makeOption(5) })
     * AlignmentSource.fromOptions("Ada", options).maxExtractions // => 5
     * ```
     */
    (sourceText: string, options: LangExtractOptions): AlignmentSource
  } = dual(2, (sourceText: string, options: LangExtractOptions): AlignmentSource =>
    AlignmentSource.make({
      sourceText,
      ...getSomesStruct({
        fuzzyThreshold: options.fuzzyThreshold,
        maxExtractions: options.maxExtractions
      })
    })
  )

  /**
   * Resolve an alignment source from a provider-neutral extraction request.
   *
   * @category constructors
   */
  static readonly fromRequest = (request: LangExtractRequest): AlignmentSource =>
    AlignmentSource.fromOptions(request.text, LangExtractOptions.make(request.options))
}

export declare namespace AlignmentSource {
  /**
   * Encoded representation of {@link AlignmentSource}.
   *
   * @see {@link AlignmentSource} for the schema that checks fields such as `fuzzyThreshold` and `maxExtractions`
   * @category models
   */
  export interface Encoded {
    readonly fuzzyThreshold: number
    readonly maxExtractions: number
    readonly sourceText: string
  }
}

/**
 * What {@link CurrentAlignmentSource} carries: the resolved alignment source of one decode run.
 *
 * @category services
 */
export interface CurrentAlignmentSourceShape extends AlignmentSource {}

/**
 * Ambient service carrying the {@link AlignmentSource} a decode run aligns against.
 *
 * **Details**
 *
 * Context-dependent transformations ({@link GroundedExtractionFromCandidate},
 * {@link GroundedExtractionsFromCandidates}) require this service through the
 * schema's decoding services; provide it with `Effect.provideService` around
 * the decode.
 *
 * **Example** (Provide the current alignment source)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { AlignmentSource, CurrentAlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const program = CurrentAlignmentSource.useSync((source) => source.sourceText).pipe(
 *   Effect.provideService(CurrentAlignmentSource, AlignmentSource.make({ sourceText: "Ada" }))
 * )
 * Effect.runSync(program) // => "Ada"
 * ```
 *
 * @category services
 */
export class CurrentAlignmentSource extends Context.Service<CurrentAlignmentSource, CurrentAlignmentSourceShape>()(
  $I.id("CurrentAlignmentSource")
) {}

/**
 * Bidirectional codec between matched source slices and the text anchors they cover.
 *
 * **Details**
 *
 * Decoding is pure: `[start, text]` becomes the anchor whose range covers the
 * matched text's UTF-16 length and whose quote is that text, so the anchor's
 * width check holds by construction. An empty slice is refused, since an
 * anchor is never empty. Encoding is pure as well: the anchor carries its own
 * quote, so `[startChar, quote]` is the matched slice.
 *
 * **Example** (Decode a matched slice into an anchor)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { SpanFromMatch } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * Effect.runSync(SpanFromMatch.decodeEffect([4, "Lovelace"])).endChar // => 12
 * ```
 *
 * @see {@link SpanFromMatch.Encoded} for the {@link MatchedText.Encoded} input for SpanFromMatch
 * @see {@link TextAnchor} for the result of decoding a match
 * @see {@link MatchedText} for the offset and text used to build the anchor
 * @category models
 */
export const SpanFromMatch = MatchedText.pipe(
  S.decodeTo(TextAnchor, {
    decode: SchemaGetter.transform(([start, text]: MatchedText) => ({
      endChar: Num.sum(start, Str.length(text)),
      quote: text,
      startChar: start
    })),
    encode: SchemaGetter.transform((anchor: TextAnchor.Encoded): MatchedText => [
      S.Natural.make(anchor.startChar),
      anchor.quote
    ])
  }),
  $I.annotate("SpanFromMatch", {
    description: "Bidirectional codec between matched source slices and the text anchors they cover."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

export type SpanFromMatch = typeof SpanFromMatch.Type

export declare namespace SpanFromMatch {
  /**
   * Encoded representation of {@link SpanFromMatch}.
   *
   * @see {@link SpanFromMatch} for the schema that checks the {@link MatchedText.Encoded} input for SpanFromMatch
   * @category models
   */
  export type Encoded = MatchedText.Encoded
}

/**
 * One-way codec that projects a scored fuzzy window to its source match.
 *
 * **Details**
 *
 * Decoding drops the similarity score. Encoding is forbidden: a score cannot
 * be restored without re-running fuzzy alignment against the query.
 *
 * **Example** (Drop the score from a scored match)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { MatchedTextFromScored } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * Effect.runSync(MatchedTextFromScored.decodeEffect([0, "Acme.", 0.8]))[1] // => "Acme."
 * ```
 *
 * @see {@link MatchedTextFromScored.Encoded} for the {@link ScoredMatch.Encoded} input for MatchedTextFromScored
 * @see {@link MatchedText} for the result without the score
 * @see {@link ScoredMatch} for the match before the score is dropped
 * @category models
 */
export const MatchedTextFromScored = ScoredMatch.pipe(
  S.decodeTo(MatchedText, {
    decode: SchemaGetter.transform(([start, text]: ScoredMatch): MatchedText => [start, text]),
    encode: SchemaGetter.forbidden(
      () => "Cannot restore a similarity score from a matched slice; re-run fuzzy alignment."
    )
  }),
  $I.annotate("MatchedTextFromScored", {
    description: "One-way codec that projects a scored fuzzy window to its source match."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

export type MatchedTextFromScored = typeof MatchedTextFromScored.Type

export declare namespace MatchedTextFromScored {
  /**
   * Encoded representation of {@link MatchedTextFromScored}.
   *
   * @see {@link MatchedTextFromScored} for the schema that checks the {@link ScoredMatch.Encoded} input for MatchedTextFromScored
   * @category models
   */
  export type Encoded = ScoredMatch.Encoded
}

/**
 * Bidirectional codec between matched text and one alignment tier.
 *
 * **Details**
 *
 * The codec it returns has no name of its own: a caller that keeps one names it in its own declaration.
 *
 * **Example** (Tag a matched slice)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { AlignedMatchFromMatchedText } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const ExactMatch = AlignedMatchFromMatchedText("MatchExact")
 * Effect.runSync(ExactMatch.decodeEffect([0, "Ada"]))[0] // => "MatchExact"
 * ```
 *
 * @category constructors
 */
export const AlignedMatchFromMatchedText = (status: AlignedStatus) =>
  MatchedText.pipe(
    S.decodeTo(AlignedMatch, {
      decode: SchemaGetter.transform(([start, text]: MatchedText): AlignedMatch => [status, start, text]),
      encode: SchemaGetter.transform(([, start, text]: AlignedMatch.Encoded): MatchedText => [
        S.Natural.make(start),
        text
      ])
    }),
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )

const candidateFromGrounded = (grounded: GroundedExtraction): ExtractionCandidate =>
  ExtractionCandidate.make({
    attributes: grounded.attributes,
    confidence: grounded.confidence,
    label: grounded.label,
    text: grounded.text
  })

/**
 * Context-aware codec from a model candidate to a source-grounded extraction.
 *
 * **Details**
 *
 * Decoding aligns the candidate against {@link CurrentAlignmentSource} and
 * never fails: candidates with no match ground as `Unaligned`. Encoding
 * projects the grounded extraction back to the candidate type. Both schemas
 * share the same field definitions, so boundary invariants stay enforced.
 *
 * **Example** (Ground one candidate through the codec)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import {
 *   AlignmentSource,
 *   CurrentAlignmentSource,
 *   GroundedExtractionFromCandidate
 * } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const program = GroundedExtractionFromCandidate.decodeEffect({ label: "person", text: "Ada Lovelace" }).pipe(
 *   Effect.provideService(CurrentAlignmentSource, AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." }))
 * )
 * Effect.runSync(program).alignmentStatus // => "MatchExact"
 * ```
 *
 * @see {@link GroundedExtractionFromCandidate.Encoded} for the {@link ExtractionCandidate.Encoded} input for GroundedExtractionFromCandidate
 * @see {@link GroundedExtraction} for the decoded extraction and its alignment status
 * @category models
 */
export const GroundedExtractionFromCandidate = ExtractionCandidate.pipe(
  S.decodeTo(S.toType(GroundedExtraction), {
    decode: SchemaGetter.transformEffect((candidate: ExtractionCandidate) =>
      CurrentAlignmentSource.useSync((source) => alignCandidate(candidate, source))
    ),
    encode: SchemaGetter.transform(candidateFromGrounded)
  }),
  $I.annotate("GroundedExtractionFromCandidate", {
    description: "Context-aware codec from a model candidate to a source-grounded extraction."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

export type GroundedExtractionFromCandidate = typeof GroundedExtractionFromCandidate.Type

export declare namespace GroundedExtractionFromCandidate {
  /**
   * Encoded representation of {@link GroundedExtractionFromCandidate}.
   *
   * @see {@link GroundedExtractionFromCandidate} for the schema that checks the {@link ExtractionCandidate.Encoded} input for GroundedExtractionFromCandidate
   * @category models
   */
  export type Encoded = ExtractionCandidate.Encoded
}

/**
 * Context-aware codec from candidate batches to source-grounded extractions.
 *
 * **Details**
 *
 * Decoding caps the batch at the already-resolved `maxExtractions` of
 * {@link CurrentAlignmentSource} and aligns each surviving candidate. Encoding
 * projects every grounded extraction back to a validated candidate.
 *
 * **Example** (Ground a candidate batch through the codec)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import {
 *   AlignmentSource,
 *   CurrentAlignmentSource,
 *   GroundedExtractionsFromCandidates
 * } from "@beep/langextract/Alignment/AlignmentModel"
 *
 * const program = GroundedExtractionsFromCandidates.decodeEffect([{ label: "person", text: "Ada Lovelace" }]).pipe(
 *   Effect.provideService(CurrentAlignmentSource, AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." }))
 * )
 * program.pipe(Effect.runSync, A.length) // => 1
 * ```
 *
 * @see {@link GroundedExtractionsFromCandidates.Encoded} for the list of {@link ExtractionCandidate.Encoded} inputs
 * @see {@link GroundedExtraction} for the result for each candidate
 * @category models
 */
export const GroundedExtractionsFromCandidates = S.Array(ExtractionCandidate).pipe(
  S.decodeTo(GroundedExtraction.pipe(S.toType, S.Array), {
    decode: SchemaGetter.transformEffect((candidates: ReadonlyArray<ExtractionCandidate>) =>
      CurrentAlignmentSource.useSync((source) => alignCandidates(candidates, source))
    ),
    encode: SchemaGetter.transform(A.map(candidateFromGrounded))
  }),
  $I.annotate("GroundedExtractionsFromCandidates", {
    description: "Context-aware codec from candidate batches to source-grounded extractions."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

export type GroundedExtractionsFromCandidates = typeof GroundedExtractionsFromCandidates.Type

export declare namespace GroundedExtractionsFromCandidates {
  /**
   * Encoded representation of {@link GroundedExtractionsFromCandidates}.
   *
   * @see {@link GroundedExtractionsFromCandidates} for the schema that checks the list of extraction candidates
   * @category models
   */
  export type Encoded = ReadonlyArray<ExtractionCandidate.Encoded>
}
