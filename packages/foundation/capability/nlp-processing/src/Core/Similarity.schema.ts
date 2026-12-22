/**
 * How two documents are compared: the similarity methods, the Tversky weights, a document's term set and the score a
 * comparison yields.
 *
 * **Details**
 *
 * A score is a unit-interval value: 0 for nothing shared, 1 for the same.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { $I } from "../internal/identity.ts"
import { DocumentId } from "./Document.schema.ts"

/**
 * Similarity methods exposed by NLP services.
 *
 * **Example** (Checking a similarity method)
 *
 * ```ts
 * import { SimilarityMethod } from "@beep/nlp-processing/Core/Similarity"
 *
 * SimilarityMethod.is.BowCosine("BowCosine") // => true
 * ```
 *
 * @see {@link SimilarityMethod.Encoded} for the input alternatives including `"VectorCosine"` and `"SetTversky"`
 * @category models
 */
export const SimilarityMethod = LiteralKit(["VectorCosine", "SetTversky", "BowCosine"]).pipe(
  $I.annotate("SimilarityMethod", {
    description: "Similarity methods exposed by NLP services."
  })
)

export type SimilarityMethod = typeof SimilarityMethod.Type

export declare namespace SimilarityMethod {
  /**
   * Encoded representation of {@link SimilarityMethod}.
   *
   * @see {@link SimilarityMethod} for the schema that distinguishes the cases including `"VectorCosine"` and `"SetTversky"`
   * @category models
   */
  export type Encoded = "VectorCosine" | "SetTversky" | "BowCosine"
}

/**
 * Weights used when computing the asymmetric Tversky set similarity.
 *
 * **Example** (Weighting a Tversky comparison)
 *
 * ```ts
 * import { TverskyParams } from "@beep/nlp-processing/Core/Similarity"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const params = TverskyParams.make({ alpha: UnitInterval.make(0.5), beta: UnitInterval.make(0.5) })
 * params.alpha // => 0.5
 * ```
 *
 * @see {@link TverskyParams.Encoded} for the `alpha` and `beta` fields
 * @category models
 */
export class TverskyParams extends S.Opaque<TverskyParams, { readonly brand: unique symbol }>()(
  S.Struct({
    alpha: UnitInterval.pipe(S.annotateKey({ description: "The weight of terms only the first set holds." })),
    beta: UnitInterval.pipe(S.annotateKey({ description: "The weight of terms only the second set holds." }))
  }).pipe(
    $I.annotate("TverskyParams", {
      description: "Weights used when computing the asymmetric Tversky set similarity."
    })
  )
) {}

export declare namespace TverskyParams {
  /**
   * Encoded representation of {@link TverskyParams}.
   *
   * @see {@link TverskyParams} for the schema that checks the `alpha` and `beta` fields
   * @category models
   */
  export interface Encoded {
    readonly alpha: number
    readonly beta: number
  }
}

/**
 * Normalized term set extracted from a document for set-based similarity.
 *
 * **Example** (Making a term set)
 *
 * ```ts
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { DocumentTermSet } from "@beep/nlp-processing/Core/Similarity"
 *
 * const termSet = DocumentTermSet.make({ documentId: DocumentId.make("doc-1"), terms: ["ada", "code"] })
 * termSet.terms.length // => 2
 * ```
 *
 * @see {@link DocumentTermSet.Encoded} for the `documentId` and `terms` fields
 * @category models
 */
export class DocumentTermSet extends S.Opaque<DocumentTermSet, { readonly brand: unique symbol }>()(
  S.Struct({
    documentId: DocumentId.pipe(S.annotateKey({ description: "The document the terms came from." })),
    terms: S.Array(S.String).pipe(S.annotateKey({ description: "The document's normalized terms." }))
  }).pipe(
    $I.annotate("DocumentTermSet", {
      description: "Normalized term set extracted from a document for set-based similarity."
    })
  )
) {}

export declare namespace DocumentTermSet {
  /**
   * Encoded representation of {@link DocumentTermSet}.
   *
   * @see {@link DocumentTermSet} for the schema that checks the `documentId` and `terms` fields
   * @category models
   */
  export interface Encoded {
    readonly documentId: string
    readonly terms: ReadonlyArray<string>
  }
}

/**
 * Similarity score comparing two document-like inputs.
 *
 * **Example** (Making a similarity score)
 *
 * ```ts
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { SimilarityScore } from "@beep/nlp-processing/Core/Similarity"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const score = SimilarityScore.make({
 *   document1Id: DocumentId.make("doc-a"),
 *   document2Id: DocumentId.make("doc-b"),
 *   method: "SetTversky",
 *   score: UnitInterval.make(0.8)
 * })
 * score.score // => 0.8
 * ```
 *
 * @see {@link SimilarityScore.Encoded} for fields such as `document1Id` and `document2Id`
 * @category models
 */
export class SimilarityScore extends S.Opaque<SimilarityScore, { readonly brand: unique symbol }>()(
  S.Struct({
    document1Id: DocumentId.pipe(S.annotateKey({ description: "The first document compared." })),
    document2Id: DocumentId.pipe(S.annotateKey({ description: "The second document compared." })),
    method: SimilarityMethod.pipe(S.annotateKey({ description: "The method the comparison used." })),
    parameters: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The method's parameters, when it takes any." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    score: UnitInterval.pipe(S.annotateKey({ description: "How alike the two documents are, from 0 to 1." }))
  }).pipe(
    $I.annotate("SimilarityScore", {
      description: "Similarity score comparing two document-like inputs."
    })
  )
) {}

export declare namespace SimilarityScore {
  /**
   * Encoded representation of {@link SimilarityScore}.
   *
   * @see {@link SimilarityScore} for the schema that checks fields such as `document1Id` and `document2Id`
   * @category models
   */
  export interface Encoded {
    readonly document1Id: string
    readonly document2Id: string
    readonly method: SimilarityMethod.Encoded
    readonly parameters?: { readonly [x: string]: unknown }
    readonly score: number
  }
}
