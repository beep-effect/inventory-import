/**
 * How documents become vectors: the BM25 settings, a document's dense vector, its bag of words and one term's weight.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { $I } from "../internal/identity.ts"
import { DocumentId } from "./Document.schema.ts"

/**
 * A numeric value greater than 0.
 *
 * **Details**
 *
 * The BM25 saturation settings take it.
 *
 * **Example** (Checking a positive number)
 *
 * ```ts
 * import { PositiveNumber } from "@beep/nlp-processing/Core/Vectorization"
 *
 * PositiveNumber.is(1.2) // => true
 * PositiveNumber.is(0) // => false
 * ```
 *
 * @see {@link PositiveNumber.Encoded} for the positive number supplied as a number
 * @see {@link BM25Config} for how the ranking parameters use this constraint
 * @category models
 */
export const PositiveNumber = S.Finite.check(
  S.isGreaterThan(0, { description: "A number greater than 0.", expected: "a number greater than 0" })
).pipe(
  $I.annotate("PositiveNumber", { description: "A numeric value greater than 0." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type PositiveNumber = typeof PositiveNumber.Type

export declare namespace PositiveNumber {
  /**
   * Encoded representation of {@link PositiveNumber}.
   *
   * @see {@link PositiveNumber} for the schema that checks the positive number supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Vector normalization mode used by BM25-compatible vectorizers.
 *
 * **Example** (Checking a normalization mode)
 *
 * ```ts
 * import { BM25Norm } from "@beep/nlp-processing/Core/Vectorization"
 *
 * BM25Norm.is.l2("l2") // => true
 * ```
 *
 * @see {@link BM25Norm.Encoded} for the input alternatives including `"none"` and `"l1"`
 * @category models
 */
// literal-case: the norm options of the wink-nlp BM25 vectorizer, which its configuration takes unchanged
export const BM25Norm = LiteralKit(["none", "l1", "l2"]).pipe(
  $I.annotate("BM25Norm", {
    description: "Vector normalization mode used by BM25-compatible vectorizers."
  })
)

export type BM25Norm = typeof BM25Norm.Type

export declare namespace BM25Norm {
  /**
   * Encoded representation of {@link BM25Norm}.
   *
   * @see {@link BM25Norm} for the schema that distinguishes the cases including `"none"` and `"l1"`
   * @category models
   */
  // literal-case: the norm options of the wink-nlp BM25 vectorizer
  export type Encoded = "none" | "l1" | "l2"
}

/**
 * Resolved BM25 hyperparameters used by vectorization services.
 *
 * **Example** (Making a BM25 configuration)
 *
 * ```ts
 * import { BM25Config, PositiveNumber } from "@beep/nlp-processing/Core/Vectorization"
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 *
 * const config = BM25Config.make({
 *   b: UnitInterval.make(0.5),
 *   k: PositiveNumber.make(1),
 *   k1: PositiveNumber.make(1.5),
 *   norm: "l2"
 * })
 * config.norm // => "l2"
 * ```
 *
 * @see {@link BM25Config.Encoded} for fields such as `b` and `k`
 * @category models
 */
export class BM25Config extends S.Opaque<BM25Config, { readonly brand: unique symbol }>()(
  S.Struct({
    b: UnitInterval.pipe(S.annotateKey({ description: "How much a document's length normalizes its term weights." })),
    k: PositiveNumber.pipe(S.annotateKey({ description: "The inverse document frequency smoothing." })),
    k1: PositiveNumber.pipe(S.annotateKey({ description: "How quickly a term's weight saturates." })),
    norm: BM25Norm.pipe(S.annotateKey({ description: "How the resulting vector is normalized." }))
  }).pipe(
    $I.annotate("BM25Config", {
      description: "Resolved BM25 hyperparameters used by vectorization services."
    })
  )
) {}

export declare namespace BM25Config {
  /**
   * Encoded representation of {@link BM25Config}.
   *
   * @see {@link BM25Config} for the schema that checks fields such as `b` and `k`
   * @category models
   */
  export interface Encoded {
    readonly b: number
    readonly k: number
    readonly k1: number
    readonly norm: BM25Norm.Encoded
  }
}

/**
 * The BM25 settings a vectorizer uses when none are given: b 0.75, k 1, k1 1.2 and no normalization.
 *
 * **Example** (Reading the default settings)
 *
 * ```ts
 * import { DefaultBM25Config } from "@beep/nlp-processing/Core/Vectorization"
 *
 * DefaultBM25Config.k1 // => 1.2
 * ```
 *
 * @category constants
 */
export const DefaultBM25Config: BM25Config = BM25Config.make({
  b: UnitInterval.make(0.75),
  k: PositiveNumber.make(1),
  k1: PositiveNumber.make(1.2),
  norm: "none"
})

/**
 * Dense vector representation for a document-like input.
 *
 * **Example** (Making a document vector)
 *
 * ```ts
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { DocumentVector } from "@beep/nlp-processing/Core/Vectorization"
 *
 * const vector = DocumentVector.make({ documentId: DocumentId.make("doc-1"), terms: ["ada"], vector: [0.4] })
 * vector.vector // => [0.4]
 * ```
 *
 * @see {@link DocumentVector.Encoded} for fields such as `documentId` and `terms`
 * @category models
 */
export class DocumentVector extends S.Opaque<DocumentVector, { readonly brand: unique symbol }>()(
  S.Struct({
    documentId: DocumentId.pipe(S.annotateKey({ description: "The document the vector describes." })),
    terms: S.Array(S.String).pipe(S.annotateKey({ description: "The term of each of the vector's dimensions." })),
    vector: S.Array(S.Finite).pipe(S.annotateKey({ description: "The weight of each term, in the terms' order." }))
  }).pipe(
    $I.annotate("DocumentVector", {
      description: "Dense vector representation for a document-like input."
    })
  )
) {}

export declare namespace DocumentVector {
  /**
   * Encoded representation of {@link DocumentVector}.
   *
   * @see {@link DocumentVector} for the schema that checks fields such as `documentId` and `terms`
   * @category models
   */
  export interface Encoded {
    readonly documentId: string
    readonly terms: ReadonlyArray<string>
    readonly vector: ReadonlyArray<number>
  }
}

/**
 * Bag-of-words term-frequency representation for a document-like input.
 *
 * **Example** (Making a bag of words)
 *
 * ```ts
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { BagOfWords } from "@beep/nlp-processing/Core/Vectorization"
 *
 * const bag = BagOfWords.make({ bow: { ada: 2 }, documentId: DocumentId.make("doc-1") })
 * bag.bow["ada"] // => 2
 * ```
 *
 * @see {@link BagOfWords.Encoded} for the `bow` and `documentId` fields
 * @category models
 */
export class BagOfWords extends S.Opaque<BagOfWords, { readonly brand: unique symbol }>()(
  S.Struct({
    bow: S.Record(S.String, S.Finite).pipe(S.annotateKey({ description: "Each term's frequency in the document." })),
    documentId: DocumentId.pipe(S.annotateKey({ description: "The document the terms came from." }))
  }).pipe(
    $I.annotate("BagOfWords", {
      description: "Bag-of-words term-frequency representation for a document-like input."
    })
  )
) {}

export declare namespace BagOfWords {
  /**
   * Encoded representation of {@link BagOfWords}.
   *
   * @see {@link BagOfWords} for the schema that checks the `bow` and `documentId` fields
   * @category models
   */
  export interface Encoded {
    readonly bow: { readonly [x: string]: number }
    readonly documentId: string
  }
}

/**
 * Normalized term contribution for a learned document.
 *
 * **Example** (Making a term frequency)
 *
 * ```ts
 * import { TermFrequency } from "@beep/nlp-processing/Core/Vectorization"
 *
 * const entry = TermFrequency.make({ frequency: 0.25, term: "ada" })
 * entry.term // => "ada"
 * ```
 *
 * @see {@link TermFrequency.Encoded} for the `frequency` and `term` fields
 * @category models
 */
export class TermFrequency extends S.Opaque<TermFrequency, { readonly brand: unique symbol }>()(
  S.Struct({
    frequency: S.Finite.pipe(S.annotateKey({ description: "The term's normalized weight in the document." })),
    term: S.String.pipe(S.annotateKey({ description: "The term." }))
  }).pipe(
    $I.annotate("TermFrequency", {
      description: "Normalized term contribution for a learned document."
    })
  )
) {}

export declare namespace TermFrequency {
  /**
   * Encoded representation of {@link TermFrequency}.
   *
   * @see {@link TermFrequency} for the schema that checks the `frequency` and `term` fields
   * @category models
   */
  export interface Encoded {
    readonly frequency: number
    readonly term: string
  }
}
