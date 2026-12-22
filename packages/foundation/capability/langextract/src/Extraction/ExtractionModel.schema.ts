/**
 * Extraction request, candidate, and result models.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"

import { ExtractionExample, ExtractionTarget } from "../Target/TargetModel.schema.ts"
import { $I } from "../internal/identity.ts"
import {
  MAX_CANDIDATE_ATTRIBUTES,
  MAX_CANDIDATE_TEXT_LENGTH,
  MAX_REQUEST_EXAMPLES,
  MAX_REQUEST_TEXT_LENGTH
} from "./ExtractionConfig.data.ts"

const nonBlankBounded = (noun: string) =>
  S.NonEmptyString.check(
    S.isPattern(/\S/u, {
      description: `Checks that an extraction candidate ${noun} contains at least one non-whitespace character.`
    }),
    S.isMaxLength(MAX_CANDIDATE_TEXT_LENGTH, {
      description: `Checks that an extraction candidate ${noun} stays within the bounded model-output length.`
    })
  )

const ExtractionCandidateLabel = nonBlankBounded("label").pipe(
  $I.annotate("ExtractionCandidateLabel", {
    description: "Non-blank, bounded label emitted for one extraction candidate."
  })
)

const ExtractionCandidateText = nonBlankBounded("text").pipe(
  $I.annotate("ExtractionCandidateText", {
    description: "Non-blank, bounded source evidence emitted for one extraction candidate."
  })
)

/**
 * Deterministic source-alignment status for a parsed extraction candidate.
 *
 * **Example** (Check the exact-match status)
 *
 * ```ts
 * import { AlignmentStatus } from "@beep/langextract/Extraction/ExtractionModel"
 *
 * AlignmentStatus.is.MatchExact("MatchExact") // => true
 * ```
 *
 * @see {@link AlignmentStatus.Encoded} for the input alternatives including `"MatchExact"` and `"MatchLesser"`
 * @category models
 */
export const AlignmentStatus = LiteralKit([
  "MatchExact",
  "MatchLesser",
  "MatchMinimalFold",
  "MatchFuzzy",
  "Unaligned"
]).pipe(
  $I.annotate("AlignmentStatus", {
    description: "Deterministic source-alignment status for a parsed extraction candidate."
  })
)

export type AlignmentStatus = typeof AlignmentStatus.Type

export declare namespace AlignmentStatus {
  /**
   * Encoded representation of {@link AlignmentStatus}.
   *
   * @see {@link AlignmentStatus} for the schema that distinguishes the cases including `"MatchExact"` and `"MatchLesser"`
   * @category models
   */
  export type Encoded = "MatchExact" | "MatchLesser" | "MatchMinimalFold" | "MatchFuzzy" | "Unaligned"
}

/**
 * Options for model parsing and deterministic source alignment.
 *
 * **Example** (Build extraction options)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { LangExtractOptions } from "@beep/langextract/Extraction/ExtractionModel"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const options = LangExtractOptions.make({
 *   fuzzyThreshold: UnitInterval.makeOption(0.9),
 *   maxExtractions: S.Natural.makeOption(5)
 * })
 * O.isSome(options.maxExtractions) // => true
 * ```
 *
 * @see {@link LangExtractOptions.Encoded} for the `fuzzyThreshold` and `maxExtractions` fields
 * @category models
 */
export class LangExtractOptions extends S.Opaque<LangExtractOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    fuzzyThreshold: UnitInterval.pipe(
      S.annotateKey({ description: "The fuzzy-match acceptance threshold, when the caller sets one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    maxExtractions: S.Natural.pipe(
      S.annotateKey({ description: "The most candidates the parse keeps, when the caller sets a cap." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("LangExtractOptions", {
      description: "Options for model parsing and deterministic source alignment."
    })
  )
) {}

export declare namespace LangExtractOptions {
  /**
   * Encoded representation of {@link LangExtractOptions}.
   *
   * @see {@link LangExtractOptions} for the schema that checks the `fuzzyThreshold` and `maxExtractions` fields
   * @category models
   */
  export interface Encoded {
    readonly fuzzyThreshold?: number
    readonly maxExtractions?: number
  }
}

/**
 * Model-emitted extraction candidate before deterministic source alignment.
 *
 * **Example** (Create extraction candidate)
 *
 * ```ts
 * import { ExtractionCandidate } from "@beep/langextract/Extraction/ExtractionModel"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const candidate = ExtractionCandidate.make({
 *   label: "person",
 *   text: "Ada Lovelace",
 *   confidence: UnitInterval.makeOption(0.98)
 * })
 * candidate.label // => "person"
 * ```
 *
 * @see {@link ExtractionCandidate.Encoded} for fields such as `attributes` and `confidence`
 * @category models
 */
export class ExtractionCandidate extends S.Opaque<ExtractionCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    attributes: S.Record(S.String, S.String).pipe(
      S.check(
        S.isMaxProperties(MAX_CANDIDATE_ATTRIBUTES, {
          description: "Checks that one extraction candidate stays within the bounded attribute count."
        })
      ),
      S.annotateKey({ description: "The attribute values the model gave, when it gave any." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confidence: UnitInterval.pipe(
      S.annotateKey({ description: "The model's confidence, when it gave one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    label: ExtractionCandidateLabel,
    text: ExtractionCandidateText
  }).pipe(
    $I.annotate("ExtractionCandidate", {
      description: "Model-emitted extraction candidate before deterministic source alignment."
    })
  )
) {}

export declare namespace ExtractionCandidate {
  /**
   * Encoded representation of {@link ExtractionCandidate}.
   *
   * @see {@link ExtractionCandidate} for the schema that checks fields such as `attributes` and `confidence`
   * @category models
   */
  export interface Encoded {
    readonly attributes?: { readonly [name: string]: string }
    readonly confidence?: number
    readonly label: string
    readonly text: string
  }
}

const GroundedExtractionCommonFields = {
  attributes: ExtractionCandidate.fields.attributes,
  confidence: ExtractionCandidate.fields.confidence,
  label: ExtractionCandidate.fields.label,
  text: ExtractionCandidate.fields.text
}

const GroundedExtractionAlignedFields = {
  ...GroundedExtractionCommonFields,
  anchor: TextAnchor.annotateKey({
    description: "The aligned source slice: its UTF-16 range and the exact raw text it covers."
  })
}

interface GroundedCommonEncoded {
  readonly attributes?: { readonly [name: string]: string }
  readonly confidence?: number
  readonly label: string
  readonly text: string
}

interface GroundedAlignedEncoded extends GroundedCommonEncoded {
  readonly anchor: TextAnchor.Encoded
}

/**
 * Source-grounded extraction aligned by an exact text match.
 *
 * **Example** (Ground a party name found verbatim)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GroundedExtraction, GroundedExtractionMatchExact } from "@beep/langextract/Extraction/ExtractionModel"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const party = GroundedExtractionMatchExact.make({
 *   label: "party",
 *   text: "Acme Robotics, Inc.",
 *   anchor: TextAnchor.make({ startChar: S.Natural.make(17), endChar: S.Natural.make(36), quote: "Acme Robotics, Inc." })
 * })
 *
 * party.alignmentStatus // => "MatchExact"
 * GroundedExtraction.guards.MatchExact(party) // => true
 * ```
 *
 * @see {@link GroundedExtractionMatchExact.Encoded} for the extraction fields and the required alignment status
 * @see {@link GroundedExtraction} for all alignment cases
 * @category models
 */
export class GroundedExtractionMatchExact extends S.Opaque<
  GroundedExtractionMatchExact,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GroundedExtractionAlignedFields,
    alignmentStatus: S.tag(AlignmentStatus.Enum.MatchExact)
  }).pipe(
    $I.annotate("GroundedExtractionMatchExact", {
      description: "Source-grounded extraction aligned by an exact text match."
    })
  )
) {}

export declare namespace GroundedExtractionMatchExact {
  /**
   * Encoded representation of {@link GroundedExtractionMatchExact}.
   *
   * @see {@link GroundedExtractionMatchExact} for the schema that checks the `alignmentStatus` field
   * @category models
   */
  export interface Encoded extends GroundedAlignedEncoded {
    readonly alignmentStatus: "MatchExact"
  }
}

/**
 * Source-grounded extraction aligned by a case-insensitive text match.
 *
 * **Example** (Ground a claim term that differs only in case)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GroundedExtractionMatchLesser } from "@beep/langextract/Extraction/ExtractionModel"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const term = GroundedExtractionMatchLesser.make({
 *   label: "claim-term",
 *   text: "Robotic Arm",
 *   anchor: TextAnchor.make({ startChar: S.Natural.make(102), endChar: S.Natural.make(113), quote: "robotic arm" })
 * })
 *
 * term.text === term.anchor.quote // => false
 * term.alignmentStatus // => "MatchLesser"
 * ```
 *
 * @see {@link GroundedExtractionMatchLesser.Encoded} for the extraction fields and the required alignment status
 * @see {@link GroundedExtraction} for all alignment cases
 * @category models
 */
export class GroundedExtractionMatchLesser extends S.Opaque<
  GroundedExtractionMatchLesser,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GroundedExtractionAlignedFields,
    alignmentStatus: S.tag(AlignmentStatus.Enum.MatchLesser)
  }).pipe(
    $I.annotate("GroundedExtractionMatchLesser", {
      description: "Source-grounded extraction aligned by a case-insensitive text match."
    })
  )
) {}

export declare namespace GroundedExtractionMatchLesser {
  /**
   * Encoded representation of {@link GroundedExtractionMatchLesser}.
   *
   * @see {@link GroundedExtractionMatchLesser} for the schema that checks the `alignmentStatus` field
   * @category models
   */
  export interface Encoded extends GroundedAlignedEncoded {
    readonly alignmentStatus: "MatchLesser"
  }
}

/**
 * Source-grounded extraction aligned by case folding, whitespace collapse, or end-of-line hyphen folding.
 *
 * **Example** (Ground text split by an end-of-line hyphen)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GroundedExtractionMatchMinimalFold } from "@beep/langextract/Extraction/ExtractionModel"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const term = GroundedExtractionMatchMinimalFold.make({
 *   label: "component",
 *   text: "end effector",
 *   anchor: TextAnchor.make({ startChar: S.Natural.make(240), endChar: S.Natural.make(254), quote: "end ef-\nfector" })
 * })
 *
 * term.anchor.endChar - term.anchor.startChar // => 14
 * ```
 *
 * @see {@link GroundedExtractionMatchMinimalFold.Encoded} for the extraction fields and the required alignment status
 * @see {@link GroundedExtraction} for all alignment cases
 * @category models
 */
export class GroundedExtractionMatchMinimalFold extends S.Opaque<
  GroundedExtractionMatchMinimalFold,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GroundedExtractionAlignedFields,
    alignmentStatus: S.tag(AlignmentStatus.Enum.MatchMinimalFold)
  }).pipe(
    $I.annotate("GroundedExtractionMatchMinimalFold", {
      description:
        "Source-grounded extraction aligned by case folding, whitespace collapse, or end-of-line hyphen folding."
    })
  )
) {}

export declare namespace GroundedExtractionMatchMinimalFold {
  /**
   * Encoded representation of {@link GroundedExtractionMatchMinimalFold}.
   *
   * @see {@link GroundedExtractionMatchMinimalFold} for the schema that checks the `alignmentStatus` field
   * @category models
   */
  export interface Encoded extends GroundedAlignedEncoded {
    readonly alignmentStatus: "MatchMinimalFold"
  }
}

/**
 * Source-grounded extraction aligned by a bounded fuzzy text match.
 *
 * **Example** (Ground an OCR-damaged date with model confidence)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { GroundedExtractionMatchFuzzy } from "@beep/langextract/Extraction/ExtractionModel"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const filingDate = GroundedExtractionMatchFuzzy.make({
 *   label: "filing-date",
 *   text: "March 3, 2024",
 *   anchor: TextAnchor.make({ startChar: S.Natural.make(58), endChar: S.Natural.make(71), quote: "Rarch 3, 2O24" }),
 *   confidence: UnitInterval.makeOption(0.82)
 * })
 *
 * O.isSome(filingDate.confidence) // => true
 * ```
 *
 * @see {@link GroundedExtractionMatchFuzzy.Encoded} for the extraction fields and the required alignment status
 * @see {@link GroundedExtraction} for all alignment cases
 * @category models
 */
export class GroundedExtractionMatchFuzzy extends S.Opaque<
  GroundedExtractionMatchFuzzy,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GroundedExtractionAlignedFields,
    alignmentStatus: S.tag(AlignmentStatus.Enum.MatchFuzzy)
  }).pipe(
    $I.annotate("GroundedExtractionMatchFuzzy", {
      description: "Source-grounded extraction aligned by a bounded fuzzy text match."
    })
  )
) {}

export declare namespace GroundedExtractionMatchFuzzy {
  /**
   * Encoded representation of {@link GroundedExtractionMatchFuzzy}.
   *
   * @see {@link GroundedExtractionMatchFuzzy} for the schema that checks the `alignmentStatus` field
   * @category models
   */
  export interface Encoded extends GroundedAlignedEncoded {
    readonly alignmentStatus: "MatchFuzzy"
  }
}

/**
 * Extraction candidate for which deterministic source alignment found no match.
 *
 * **Example** (Keep a candidate the source text never mentions)
 *
 * ```ts
 * import { GroundedExtraction, GroundedExtractionUnaligned } from "@beep/langextract/Extraction/ExtractionModel"
 *
 * const hallucinated = GroundedExtractionUnaligned.make({ label: "inventor", text: "Grace Hopper" })
 *
 * GroundedExtraction.isAnyOf(["Unaligned"])(hallucinated) // => true
 * "anchor" in hallucinated // => false
 * ```
 *
 * @see {@link GroundedExtractionUnaligned.Encoded} for the extraction fields and the required alignment status
 * @see {@link GroundedExtraction} for all alignment cases
 * @category models
 */
export class GroundedExtractionUnaligned extends S.Opaque<
  GroundedExtractionUnaligned,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...GroundedExtractionCommonFields,
    alignmentStatus: S.tag(AlignmentStatus.Enum.Unaligned)
  }).pipe(
    $I.annotate("GroundedExtractionUnaligned", {
      description: "Extraction candidate for which deterministic source alignment found no match."
    })
  )
) {}

export declare namespace GroundedExtractionUnaligned {
  /**
   * Encoded representation of {@link GroundedExtractionUnaligned}.
   *
   * @see {@link GroundedExtractionUnaligned} for the schema that checks the `alignmentStatus` field
   * @category models
   */
  export interface Encoded extends GroundedCommonEncoded {
    readonly alignmentStatus: "Unaligned"
  }
}

/**
 * Extraction candidate with deterministic source-alignment metadata.
 *
 * **Example** (Create grounded extraction)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GroundedExtraction } from "@beep/langextract/Extraction/ExtractionModel"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const anchor = TextAnchor.make({ startChar: S.Natural.make(0), endChar: S.Natural.make(12), quote: "Ada Lovelace" })
 * const grounded = GroundedExtraction.cases.MatchExact.make({ label: "person", anchor, text: "Ada Lovelace" })
 * grounded.alignmentStatus // => "MatchExact"
 * ```
 *
 * @see {@link GroundedExtraction.Encoded} for the input alternatives including `GroundedExtractionMatchExact.Encoded` and `GroundedExtractionMatchLesser.Encoded`
 * @category models
 */
export const GroundedExtraction = S.Union([
  GroundedExtractionMatchExact,
  GroundedExtractionMatchLesser,
  GroundedExtractionMatchMinimalFold,
  GroundedExtractionMatchFuzzy,
  GroundedExtractionUnaligned
]).pipe(
  S.toTaggedUnion("alignmentStatus"),
  $I.annotate("GroundedExtraction", {
    description: "Extraction candidate with deterministic source-alignment metadata."
  })
)

export type GroundedExtraction = typeof GroundedExtraction.Type

export declare namespace GroundedExtraction {
  /**
   * Encoded representation of {@link GroundedExtraction}.
   *
   * @see {@link GroundedExtraction} for the schema that distinguishes the cases including `GroundedExtractionMatchExact.Encoded` and `GroundedExtractionMatchLesser.Encoded`
   * @category models
   */
  export type Encoded =
    | GroundedExtractionMatchExact.Encoded
    | GroundedExtractionMatchLesser.Encoded
    | GroundedExtractionMatchMinimalFold.Encoded
    | GroundedExtractionMatchFuzzy.Encoded
    | GroundedExtractionUnaligned.Encoded
}

/**
 * Provider-neutral request for LangExtract-style structured extraction.
 *
 * **Details**
 *
 * `examples` starts and decodes empty, and `options` starts and decodes with no threshold and no cap, when the
 * input leaves them out.
 *
 * **Example** (Build extraction request)
 *
 * ```ts
 * import { LangExtractRequest } from "@beep/langextract/Extraction/ExtractionModel"
 * import { ExtractionTarget, TargetAnnotation } from "@beep/langextract/Target/TargetModel"
 * import { TermIri } from "@beep/rdf/Term"
 * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 *
 * const requestFor = (source: SourceTextIdentity, text: string) =>
 *   LangExtractRequest.make({
 *     source,
 *     text,
 *     targets: [
 *       ExtractionTarget.make({
 *         kind: "Entity",
 *         name: "person",
 *         annotates: TargetAnnotation.cases.Mention.make({
 *           class: TermIri.make("https://beep-effect.com/ns/semantica/person")
 *         })
 *       })
 *     ]
 *   })
 * typeof requestFor // => "function"
 * ```
 *
 * @see {@link LangExtractRequest.Encoded} for fields such as `source` and `examples`
 * @see {@link LangExtractOptions} for the options that control extraction
 * @category models
 */
export class LangExtractRequest extends S.Opaque<LangExtractRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    source: SourceTextIdentity,
    examples: S.Array(ExtractionExample).pipe(
      S.check(
        S.isMaxLength(MAX_REQUEST_EXAMPLES, {
          description: "Checks that one request stays within the bounded few-shot example count."
        })
      ),
      S.annotateKey({ description: "The few-shot examples the prompt shows the model." }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    options: LangExtractOptions.pipe(
      S.annotateKey({ description: "Parsing and alignment options." }),
      S.withConstructorDefault(Effect.sync(() => LangExtractOptions.make({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => LangExtractOptions.make({})))
    ),
    targets: S.NonEmptyArray(ExtractionTarget),
    text: S.String.check(
      S.isMaxLength(MAX_REQUEST_TEXT_LENGTH, {
        description: "Checks that the request text stays within the bounded source length."
      })
    )
  }).pipe(
    $I.annotate("LangExtractRequest", {
      description: "Provider-neutral request for LangExtract-style structured extraction."
    })
  )
) {}

export declare namespace LangExtractRequest {
  /**
   * Encoded representation of {@link LangExtractRequest}.
   *
   * @see {@link LangExtractRequest} for the schema that checks fields such as `source` and `examples`
   * @category models
   */
  export interface Encoded {
    readonly source: SourceTextIdentity.Encoded
    readonly examples?: ReadonlyArray<ExtractionExample.Encoded>
    readonly options?: LangExtractOptions.Encoded
    readonly targets: readonly [ExtractionTarget.Encoded, ...ReadonlyArray<ExtractionTarget.Encoded>]
    readonly text: string
  }
}

/**
 * Sanitized extraction diagnostics containing counts only.
 *
 * **Example** (Create diagnostics counts)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { LangExtractDiagnostics } from "@beep/langextract/Extraction/ExtractionModel"
 *
 * const diagnostics = LangExtractDiagnostics.make({
 *   alignedCount: S.Natural.make(1),
 *   candidateCount: S.Natural.make(1),
 *   promptChars: S.Natural.make(120),
 *   unalignedCount: S.Natural.make(0)
 * })
 * diagnostics.candidateCount // => 1
 * ```
 *
 * @see {@link LangExtractDiagnostics.Encoded} for fields such as `alignedCount` and `candidateCount`
 * @category models
 */
export class LangExtractDiagnostics extends S.Opaque<LangExtractDiagnostics, { readonly brand: unique symbol }>()(
  S.Struct({
    alignedCount: S.Natural,
    candidateCount: S.Natural,
    promptChars: S.Natural,
    unalignedCount: S.Natural
  }).pipe(
    $I.annotate("LangExtractDiagnostics", {
      description: "Sanitized extraction diagnostics containing counts only."
    })
  )
) {}

export declare namespace LangExtractDiagnostics {
  /**
   * Encoded representation of {@link LangExtractDiagnostics}.
   *
   * @see {@link LangExtractDiagnostics} for the schema that checks fields such as `alignedCount` and `candidateCount`
   * @category models
   */
  export interface Encoded {
    readonly alignedCount: number
    readonly candidateCount: number
    readonly promptChars: number
    readonly unalignedCount: number
  }
}
