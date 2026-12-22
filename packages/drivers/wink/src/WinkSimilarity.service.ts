/// <reference path="../types/winkVendor.d.ts" />
/**
 * Similarity scores from wink-nlp's similarity utilities: bag-of-words cosine, set Tversky and vector cosine.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { TermSet } from "wink-nlp/utilities/similarity.js"
import similarity from "wink-nlp/utilities/similarity.js"

import type { DocumentTermSet, TverskyParams } from "@beep/nlp-processing/Core/Similarity"
import { SimilarityScore } from "@beep/nlp-processing/Core/Similarity"
import type { BagOfWords, DocumentVector } from "@beep/nlp-processing/Core/Vectorization"
import * as Span from "@beep/observability/Span"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Failure raised while computing wink-backed similarity scores.
 *
 * @see {@link SimilarityError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class SimilarityError extends S.TaggedError<SimilarityError, { readonly brand: unique symbol }>(
  $I.id("SimilarityError")
)(
  "SimilarityError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the similarity utility raised." }),
      S.overrideToEquivalence(alwaysEquivalent)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered." })),
    operation: S.String.pipe(S.annotateKey({ description: "The similarity operation that failed." }))
  },
  { description: "Failure raised while computing wink-backed similarity scores." }
) {
  static readonly equivalence = S.toEquivalence(SimilarityError)

  /**
   * Make the failure of one similarity operation from the cause it raised.
   *
   * @category constructors
   */
  static readonly fromCause: {
    /**
     * Data-last: the operation first, for a `catch` handler.
     *
     * **Example** (Name the operation, then the cause)
     *
     * ```ts
     * import { SimilarityError } from "@beep/wink/WinkSimilarity"
     *
     * SimilarityError.fromCause("bowCosine")("not a bag of words").operation
     * // => "bowCosine"
     * ```
     */
    (operation: string): (cause: unknown) => SimilarityError
    /**
     * Data-first: the cause and the operation.
     *
     * **Example** (A score that could not be computed)
     *
     * ```ts
     * import { SimilarityError } from "@beep/wink/WinkSimilarity"
     *
     * SimilarityError.fromCause("not a bag of words", "bowCosine").message
     * // => "Wink similarity bowCosine failed: not a bag of words"
     * ```
     */
    (cause: unknown, operation: string): SimilarityError
  } = dual(2, (cause: unknown, operation: string): SimilarityError =>
    SimilarityError.make({
      cause,
      message: `Wink similarity ${operation} failed: ${Inspectable.toStringUnknown(cause)}`,
      operation
    })
  )
}

export declare namespace SimilarityError {
  /**
   * Encoded representation of {@link SimilarityError}.
   *
   * @see {@link SimilarityError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SimilarityError"
    readonly cause: S.Json
    readonly message: string
    readonly operation: string
  }
}

/**
 * The similarity operations of the wink driver.
 *
 * @category services
 */
export interface WinkSimilarityShape {
  /** The cosine similarity of two bags of words, the first compared with the second. */
  readonly bowCosine: {
    /**
     * Data-last: the second bag first, the first applied last.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { BagOfWords } from "@beep/nlp-processing/Core/Vectorization"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("left") })
     * const right = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("right") })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.bowCosine(right)(left)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (right: BagOfWords): (self: BagOfWords) => Effect.Effect<SimilarityScore, SimilarityError>
    /**
     * Data-first: the first bag, then the second.
     *
     * **Example** (Compare two bags)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { BagOfWords } from "@beep/nlp-processing/Core/Vectorization"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("left") })
     * const right = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("right") })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.bowCosine(left, right)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: BagOfWords, right: BagOfWords): Effect.Effect<SimilarityScore, SimilarityError>
  }
  /** The Tversky similarity of two term sets under the weights given. */
  readonly setTversky: {
    /**
     * Data-last: the second set and the weights first, the first set applied last.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { DocumentTermSet, TverskyParams } from "@beep/nlp-processing/Core/Similarity"
     * import { UnitInterval } from "@beep/schema/UnitInterval"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = DocumentTermSet.make({ documentId: DocumentId.make("left"), terms: ["ada", "code"] })
     * const right = DocumentTermSet.make({ documentId: DocumentId.make("right"), terms: ["ada"] })
     * const params = TverskyParams.make({ alpha: UnitInterval.make(0.5), beta: UnitInterval.make(0.5) })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.setTversky(right, params)(left)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      right: DocumentTermSet,
      params: TverskyParams
    ): (self: DocumentTermSet) => Effect.Effect<SimilarityScore, SimilarityError>
    /**
     * Data-first: the first set, the second and the weights.
     *
     * **Example** (Compare two term sets)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { DocumentTermSet, TverskyParams } from "@beep/nlp-processing/Core/Similarity"
     * import { UnitInterval } from "@beep/schema/UnitInterval"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = DocumentTermSet.make({ documentId: DocumentId.make("left"), terms: ["ada", "code"] })
     * const right = DocumentTermSet.make({ documentId: DocumentId.make("right"), terms: ["ada"] })
     * const params = TverskyParams.make({ alpha: UnitInterval.make(0.5), beta: UnitInterval.make(0.5) })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.setTversky(left, right, params)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: DocumentTermSet,
      right: DocumentTermSet,
      params: TverskyParams
    ): Effect.Effect<SimilarityScore, SimilarityError>
  }
  /** The cosine similarity of two document vectors. */
  readonly vectorCosine: {
    /**
     * Data-last: the second vector first, the first applied last.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { DocumentVector } from "@beep/nlp-processing/Core/Vectorization"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = DocumentVector.make({ documentId: DocumentId.make("left"), terms: ["ada"], vector: [1] })
     * const right = DocumentVector.make({ documentId: DocumentId.make("right"), terms: ["ada"], vector: [1] })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.vectorCosine(right)(left)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (right: DocumentVector): (self: DocumentVector) => Effect.Effect<SimilarityScore, SimilarityError>
    /**
     * Data-first: the first vector, then the second.
     *
     * **Example** (Compare two vectors)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { DocumentVector } from "@beep/nlp-processing/Core/Vectorization"
     * import { WinkSimilarity, type WinkSimilarityShape } from "@beep/wink/WinkSimilarity"
     *
     * const left = DocumentVector.make({ documentId: DocumentId.make("left"), terms: ["ada"], vector: [1] })
     * const right = DocumentVector.make({ documentId: DocumentId.make("right"), terms: ["ada"], vector: [1] })
     *
     * const program = WinkSimilarity.use((similarity: WinkSimilarityShape) =>
     *   similarity.vectorCosine(left, right)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: DocumentVector, right: DocumentVector): Effect.Effect<SimilarityScore, SimilarityError>
  }
}

/**
 * The wink similarity service.
 *
 * **Example** (Comparing two bags of words)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { BagOfWords } from "@beep/nlp-processing/Core/Vectorization"
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { WinkSimilarity, WinkSimilarityLive } from "@beep/wink/WinkSimilarity"
 *
 * const left = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("left") })
 * const right = BagOfWords.make({ bow: { ada: 1 }, documentId: DocumentId.make("right") })
 *
 * const work = Effect.gen(function* () {
 *   const service = yield* WinkSimilarity
 *   return yield* service.bowCosine(left, right)
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkSimilarityLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class WinkSimilarity extends Context.Service<WinkSimilarity, WinkSimilarityShape>()($I.id("WinkSimilarity")) {}

const termSetOf = (terms: ReadonlyArray<string>): TermSet => {
  const set = HashSet.fromIterable(terms)
  return {
    forEach: (visit) => {
      for (const element of set) {
        visit(element)
      }
    },
    has: (element) => HashSet.has(set, element),
    size: HashSet.size(set)
  }
}

const sanitizeScore = (score: number): UnitInterval =>
  UnitInterval.make(P.isNumber(score) && Number.isFinite(score) ? Num.clamp(score, { maximum: 1, minimum: 0 }) : 0)

const sanitizeScoreEffect: {
  (operation: string): (score: number) => Effect.Effect<UnitInterval>
  (score: number, operation: string): Effect.Effect<UnitInterval>
} = dual(2, (score: number, operation: string): Effect.Effect<UnitInterval> => {
  const sanitized = sanitizeScore(score)
  return score === sanitized
    ? Effect.succeed(sanitized)
    : Effect.logWarning("wink similarity score sanitized").pipe(
        Span.logAnnotations({ "app.nlp.operation": operation }),
        Effect.as(sanitized)
      )
})

const observeSimilarity = (operation: string) => observeWinkWorkflow({ name: `similarity.${operation}` })

const makeWinkSimilarity = Effect.gen(function* () {
  const bowCosine: WinkSimilarityShape["bowCosine"] = dual(
    2,
    Effect.fn("Wink.WinkSimilarity.bowCosine")(function* (
      self: BagOfWords,
      right: BagOfWords
    ): Effect.fn.Return<SimilarityScore, SimilarityError> {
      const rawScore = yield* Effect.try({
        try: () => similarity.bow.cosine(self.bow, right.bow),
        catch: SimilarityError.fromCause("bowCosine")
      })
      const score = yield* sanitizeScoreEffect(rawScore, "bowCosine")
      return SimilarityScore.make({
        document1Id: self.documentId,
        document2Id: right.documentId,
        method: "BowCosine",
        score
      })
    }, observeSimilarity("bow_cosine"))
  )

  const setTversky: WinkSimilarityShape["setTversky"] = dual(
    3,
    Effect.fn("Wink.WinkSimilarity.setTversky")(function* (
      self: DocumentTermSet,
      right: DocumentTermSet,
      params: TverskyParams
    ): Effect.fn.Return<SimilarityScore, SimilarityError> {
      const rawScore = yield* Effect.try({
        try: () => similarity.set.tversky(termSetOf(self.terms), termSetOf(right.terms), params.alpha, params.beta),
        catch: SimilarityError.fromCause("setTversky")
      })
      const score = yield* sanitizeScoreEffect(rawScore, "setTversky")
      return SimilarityScore.make({
        document1Id: self.documentId,
        document2Id: right.documentId,
        method: "SetTversky",
        parameters: O.some({ alpha: params.alpha, beta: params.beta }),
        score
      })
    }, observeSimilarity("set_tversky"))
  )

  const vectorCosine: WinkSimilarityShape["vectorCosine"] = dual(
    2,
    Effect.fn("Wink.WinkSimilarity.vectorCosine")(function* (
      self: DocumentVector,
      right: DocumentVector
    ): Effect.fn.Return<SimilarityScore, SimilarityError> {
      const rawScore = yield* Effect.try({
        try: () => similarity.vector.cosine(self.vector, right.vector),
        catch: SimilarityError.fromCause("vectorCosine")
      })
      const score = yield* sanitizeScoreEffect(rawScore, "vectorCosine")
      return SimilarityScore.make({
        document1Id: self.documentId,
        document2Id: right.documentId,
        method: "VectorCosine",
        score
      })
    }, observeSimilarity("vector_cosine"))
  )

  return WinkSimilarity.of({ bowCosine, setTversky, vectorCosine })
}).pipe(observeWinkWorkflow({ name: "similarity.make" }))

/**
 * The live wink similarity layer.
 *
 * @category layers
 */
export const WinkSimilarityLive = Layer.effect(WinkSimilarity, makeWinkSimilarity)
