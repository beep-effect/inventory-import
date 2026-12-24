/// <reference path="../types/winkVendor.d.ts" />
/**
 * Managed BM25 corpora over wink-nlp: create a corpus, learn documents into it, query it by vector cosine and read
 * its statistics.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { ItsHelpers } from "wink-nlp"
import type { BM25VectorizerInstance } from "wink-nlp/utilities/bm25-vectorizer.js"

import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import {
  BM25Config,
  BM25Norm,
  DefaultBM25Config,
  DocumentVector,
  PositiveNumber
} from "@beep/nlp-processing/Core/Vectorization"
import { PosInt } from "@beep/schema/PosInt"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { WinkEngine } from "./Wink.service.ts"
import { WinkStringArray } from "./WinkModels.schema.ts"
import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { WinkSimilarity } from "./WinkSimilarity.service.ts"
import { loadBM25Vectorizer, normalizeTokenText } from "./internal/bm25.ts"
import { decodeOutput } from "./internal/decodeOutput.ts"
import { $I } from "./internal/identity.ts"
import { ascendingNumber, ascendingString, descendingNumber } from "./internal/order.ts"

/**
 * Where a corpus failure happened, when it concerns one corpus.
 *
 * @category models
 */
export interface CorpusManagerErrorOptions {
  /** The corpus the failure concerns, when it concerns one. */
  readonly corpusId?: string | undefined
}

/**
 * Failure raised while managing a stateful wink BM25 corpus.
 *
 * @see {@link CorpusManagerError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class CorpusManagerError extends S.TaggedError<CorpusManagerError, { readonly brand: unique symbol }>(
  $I.id("CorpusManagerError")
)(
  "CorpusManagerError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the corpus operation raised, when one did." }),
      S.overrideToEquivalence(alwaysEquivalent),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    corpusId: S.String.pipe(
      S.annotateKey({ description: "The corpus the failure concerns, when it concerns one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed." }))
  },
  { description: "Failure raised while managing a stateful wink BM25 corpus." }
) {
  static readonly encodeEffect = S.encodeEffect(CorpusManagerError)
  static readonly equivalence = S.toEquivalence(CorpusManagerError)

  /** The failure as JSON text, written by its own `encodeEffect`. */
  static readonly FromJson = S.fromJsonString(CorpusManagerError).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )

  /**
   * Make the failure of one corpus operation from the cause it raised, what failed and the corpus.
   *
   * @category constructors
   */
  static readonly fromCause: {
    /**
     * Data-last: the message and its options first, for a `catch` handler.
     *
     * **Example** (Name what failed, then the cause)
     *
     * ```ts
     * import { CorpusManagerError } from "@beep/wink/WinkCorpus"
     *
     * CorpusManagerError.fromCause("Failed to learn documents", { corpusId: "products" })("no tokens").message
     * // => "Failed to learn documents"
     * ```
     */
    (message: string, options: CorpusManagerErrorOptions): (cause: unknown) => CorpusManagerError
    /**
     * Data-first: the cause, the message and its options.
     *
     * **Example** (A corpus that failed to learn)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { CorpusManagerError } from "@beep/wink/WinkCorpus"
     *
     * const error = CorpusManagerError.fromCause("no tokens", "Failed to learn documents", { corpusId: "products" })
     * O.isSome(error.corpusId)
     * // => true
     * ```
     */
    (cause: unknown, message: string, options: CorpusManagerErrorOptions): CorpusManagerError
  } = dual(3, (cause: unknown, message: string, options: CorpusManagerErrorOptions): CorpusManagerError =>
    CorpusManagerError.make({ cause: O.some(cause), corpusId: O.fromUndefinedOr(options.corpusId), message })
  )

  /**
   * Make the failure of one corpus operation from what went wrong and the corpus, with no cause.
   *
   * @category constructors
   */
  static readonly fromMessage: {
    /**
     * Data-last: the corpus first, the message applied last.
     *
     * **Example** (Name the corpus, then the message)
     *
     * ```ts
     * import { CorpusManagerError } from "@beep/wink/WinkCorpus"
     *
     * CorpusManagerError.fromMessage("products")("Corpus not found").message
     * // => "Corpus not found"
     * ```
     */
    (corpusId: string): (message: string) => CorpusManagerError
    /**
     * Data-first: the message and the corpus.
     *
     * **Example** (A corpus that is not there)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { CorpusManagerError } from "@beep/wink/WinkCorpus"
     *
     * O.isSome(CorpusManagerError.fromMessage("Corpus not found", "products").corpusId)
     * // => true
     * ```
     */
    (message: string, corpusId: string): CorpusManagerError
  } = dual(2, (message: string, corpusId: string): CorpusManagerError =>
    CorpusManagerError.make({ corpusId: O.some(corpusId), message })
  )
}

export declare namespace CorpusManagerError {
  /**
   * Encoded representation of {@link CorpusManagerError}.
   *
   * @see {@link CorpusManagerError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CorpusManagerError"
    readonly cause?: S.Json
    readonly corpusId?: string
    readonly message: string
  }
}

class CreateCorpusBM25Config extends S.Opaque<CreateCorpusBM25Config, { readonly brand: unique symbol }>()(
  S.Struct({
    b: UnitInterval.pipe(
      S.annotateKey({ description: "The BM25 length normalisation weight." }),
      S.withConstructorDefault(Effect.succeed(DefaultBM25Config.b)),
      S.withDecodingDefaultTypeKey(Effect.succeed(DefaultBM25Config.b))
    ),
    k: PositiveNumber.pipe(
      S.annotateKey({ description: "The BM25 IDF smoothing constant." }),
      S.withConstructorDefault(Effect.succeed(DefaultBM25Config.k)),
      S.withDecodingDefaultTypeKey(Effect.succeed(DefaultBM25Config.k))
    ),
    k1: PositiveNumber.pipe(
      S.annotateKey({ description: "The BM25 term frequency saturation." }),
      S.withConstructorDefault(Effect.succeed(DefaultBM25Config.k1)),
      S.withDecodingDefaultTypeKey(Effect.succeed(DefaultBM25Config.k1))
    ),
    norm: BM25Norm.pipe(
      S.annotateKey({ description: "The vector normalisation." }),
      S.withConstructorDefault(Effect.succeed(DefaultBM25Config.norm)),
      S.withDecodingDefaultTypeKey(Effect.succeed(DefaultBM25Config.norm))
    )
  }).pipe(
    $I.annotate("CreateCorpusBM25Config", {
      description: "Optional BM25 hyperparameter overrides used when creating a managed corpus."
    })
  )
) {}

class LearnCorpusParams extends S.Opaque<LearnCorpusParams, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.pipe(S.annotateKey({ description: "The corpus to learn into." })),
    dedupeById: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a document whose id the corpus holds is skipped." }),
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true))
    ),
    documents: S.Array(Document).pipe(S.annotateKey({ description: "The documents to learn, in order." }))
  }).pipe(
    $I.annotate("LearnCorpusParams", {
      description: "Parameters for learning a corpus with Wink."
    })
  )
) {}

class QueryCorpusParams extends S.Opaque<QueryCorpusParams, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.pipe(S.annotateKey({ description: "The corpus to query." })),
    includeText: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each ranked document carries its text." }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    query: S.String.pipe(S.annotateKey({ description: "The query text." })),
    topN: PosInt.pipe(S.annotateKey({ description: "The most documents to return." }), S.optionalKey)
  }).pipe(
    $I.annotate("QueryCorpusParams", {
      description: "Parameters for querying a managed Wink BM25 corpus session."
    })
  )
) {}

class CorpusStatsParams extends S.Opaque<CorpusStatsParams, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.pipe(S.annotateKey({ description: "The corpus to describe." })),
    includeIdf: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the IDF values are included." }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    includeMatrix: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the document-term matrix is included." }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    topIdfTerms: PosInt.pipe(S.annotateKey({ description: "The most IDF values to return." }), S.optionalKey)
  }).pipe(
    $I.annotate("CorpusStatsParams", {
      description: "Parameters for retrieving corpus statistics with Wink."
    })
  )
) {}

const corpusFields = {
  corpusId: S.String.pipe(S.annotateKey({ description: "The corpus identifier." })),
  totalDocuments: S.Natural.pipe(S.annotateKey({ description: "The number of documents the corpus holds." })),
  vocabularySize: S.Natural.pipe(S.annotateKey({ description: "The number of distinct normalised terms." }))
}

class CorpusSummary extends S.Opaque<CorpusSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    config: BM25Config.pipe(S.annotateKey({ description: "The corpus's BM25 configuration." })),
    corpusId: corpusFields.corpusId,
    createdAtMs: S.Natural.pipe(S.annotateKey({ description: "When the corpus was made, in epoch milliseconds." })),
    documentCount: S.Natural.pipe(S.annotateKey({ description: "The number of learned documents." })),
    vocabularySize: corpusFields.vocabularySize
  }).pipe(
    $I.annotate("CorpusSummary", {
      description: "Summary of a corpus learned with Wink."
    })
  )
) {}

class LearnCorpusResult extends S.Opaque<LearnCorpusResult, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: corpusFields.corpusId,
    learnedCount: S.Natural.pipe(S.annotateKey({ description: "The number of documents learned." })),
    reindexRequired: S.Boolean.pipe(S.annotateKey({ description: "Whether the corpus is compiled again on use." })),
    skippedCount: S.Natural.pipe(S.annotateKey({ description: "The number of documents skipped as held." })),
    totalDocuments: corpusFields.totalDocuments,
    vocabularySize: corpusFields.vocabularySize
  }).pipe(
    $I.annotate("LearnCorpusResult", {
      description: "Result metadata returned after learning documents into a managed corpus."
    })
  )
) {}

class RankedCorpusDocument extends S.Opaque<RankedCorpusDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The document identifier." })),
    index: S.Natural.pipe(S.annotateKey({ description: "The document's place in the corpus." })),
    score: UnitInterval.pipe(S.annotateKey({ description: "How alike the document and the query are." })),
    text: S.String.pipe(S.annotateKey({ description: "The document's text, when it was asked for." }), S.optionalKey)
  }).pipe(
    $I.annotate("RankedCorpusDocument", {
      description: "Single ranked corpus document returned from a corpus query."
    })
  )
) {}

class QueryCorpusResult extends S.Opaque<QueryCorpusResult, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: corpusFields.corpusId,
    method: S.tag("VectorCosine").pipe(S.annotateKey({ description: "The similarity the ranking used." })),
    query: S.String.pipe(S.annotateKey({ description: "The query text." })),
    ranked: S.Array(RankedCorpusDocument).pipe(S.annotateKey({ description: "The ranked documents, best first." })),
    returned: S.Natural.pipe(S.annotateKey({ description: "The number of documents returned." })),
    totalDocuments: corpusFields.totalDocuments
  }).pipe(
    $I.annotate("QueryCorpusResult", {
      description: "Ranked corpus query results and result-count metadata."
    })
  )
) {}

class CorpusIdfValue extends S.Opaque<CorpusIdfValue, { readonly brand: unique symbol }>()(
  S.Struct({
    idf: S.Finite.pipe(S.annotateKey({ description: "The term's inverse document frequency." })),
    term: S.String.pipe(S.annotateKey({ description: "The term." }))
  }).pipe(
    $I.annotate("CorpusIdfValue", {
      description: "Inverse document frequency value for a corpus term."
    })
  )
) {}

class CorpusMatrixShape extends S.Opaque<CorpusMatrixShape, { readonly brand: unique symbol }>()(
  S.Struct({
    cols: S.Natural.pipe(S.annotateKey({ description: "The number of columns, one a term." })),
    rows: S.Natural.pipe(S.annotateKey({ description: "The number of rows, one a document." }))
  }).pipe(
    $I.annotate("CorpusMatrixShape", {
      description: "Shape metadata for a corpus document-term matrix."
    })
  )
) {}

class CorpusStatsResult extends S.Opaque<CorpusStatsResult, { readonly brand: unique symbol }>()(
  S.Struct({
    averageDocumentLength: S.Finite.pipe(S.annotateKey({ description: "The mean number of tokens a document." })),
    corpusId: corpusFields.corpusId,
    documentTermMatrix: S.Finite.pipe(
      S.Array,
      S.Array,
      S.annotateKey({ description: "The document-term matrix, when it was asked for." })
    ),
    idfValues: S.Array(CorpusIdfValue).pipe(
      S.annotateKey({ description: "The IDF values, when they were asked for." })
    ),
    matrixShape: CorpusMatrixShape.pipe(S.annotateKey({ description: "The shape of the document-term matrix." })),
    terms: S.Array(S.String).pipe(S.annotateKey({ description: "The learned terms, in vector order." })),
    totalDocuments: corpusFields.totalDocuments,
    vocabularySize: corpusFields.vocabularySize
  }).pipe(
    $I.annotate("CorpusStatsResult", {
      description: "Detailed statistics for a managed Wink BM25 corpus session."
    })
  )
) {}

/**
 * What `createCorpus` takes: a corpus identifier and BM25 overrides, each optional.
 *
 * @category models
 */
export interface CreateCorpusParamsInput {
  /** The corpus identifier asked for; one is made when it is left out. */
  readonly corpusId?: string
  /** BM25 overrides; a value left out keeps the default configuration's. */
  readonly bm25Config?: {
    /** The BM25 length normalisation weight. */
    readonly b?: UnitInterval
    /** The BM25 IDF smoothing constant. */
    readonly k?: PositiveNumber
    /** The BM25 term frequency saturation. */
    readonly k1?: PositiveNumber
    /** The vector normalisation. */
    readonly norm?: BM25Norm
  }
}

/**
 * What `learnDocuments` takes: the corpus, the documents and whether held identifiers are skipped.
 *
 * @category models
 */
export type LearnCorpusParamsInput = (typeof LearnCorpusParams)["~type.make.in"]

/**
 * What `query` takes: the corpus, the query text, how many documents and whether their text comes back.
 *
 * @category models
 */
export type QueryCorpusParamsInput = (typeof QueryCorpusParams)["~type.make.in"]

/**
 * What `getStats` takes: the corpus and which optional statistics come back.
 *
 * @category models
 */
export type CorpusStatsParamsInput = (typeof CorpusStatsParams)["~type.make.in"]

/**
 * The operations of the corpus manager.
 *
 * @category services
 */
export interface WinkCorpusManagerShape {
  /** Makes an empty corpus; refused when the identifier asked for is held. */
  readonly createCorpus: (request: CreateCorpusParamsInput) => Effect.Effect<CorpusSummary, CorpusManagerError>
  /** Deletes a corpus, and says whether it existed. */
  readonly deleteCorpus: (corpusId: string) => Effect.Effect<boolean>
  /** The statistics of a corpus. */
  readonly getStats: (request: CorpusStatsParamsInput) => Effect.Effect<CorpusStatsResult, CorpusManagerError>
  /** Learns documents into a corpus. */
  readonly learnDocuments: (request: LearnCorpusParamsInput) => Effect.Effect<LearnCorpusResult, CorpusManagerError>
  /** The corpus's documents ranked by vector cosine against a query. */
  readonly query: (request: QueryCorpusParamsInput) => Effect.Effect<QueryCorpusResult, CorpusManagerError>
}

/**
 * The managed BM25 corpus service.
 *
 * **Example** (Creating a corpus)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { WinkEngineLive } from "@beep/wink/Wink"
 * import { WinkCorpusManager, WinkCorpusManagerLive } from "@beep/wink/WinkCorpus"
 * import { WinkSimilarityLive } from "@beep/wink/WinkSimilarity"
 *
 * const work = Effect.gen(function* () {
 *   const corpora = yield* WinkCorpusManager
 *   return yield* corpora.createCorpus({ corpusId: "support-docs" })
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(
 *     WinkCorpusManagerLive.pipe(Layer.provide(Layer.mergeAll(WinkEngineLive, WinkSimilarityLive)))
 *   )
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class WinkCorpusManager extends Context.Service<WinkCorpusManager, WinkCorpusManagerShape>()(
  $I.id("WinkCorpusManager")
) {}

interface CompiledCorpus {
  readonly documentVectors: ReadonlyArray<ReadonlyArray<number>>
  readonly terms: ReadonlyArray<string>
  readonly vectorizer: BM25VectorizerInstance
}

interface CorpusSessionState {
  readonly compiled: O.Option<CompiledCorpus>
  readonly config: BM25Config
  readonly corpusId: string
  readonly createdAtMs: number
  readonly documents: ReadonlyArray<Document>
  readonly totalTokenCount: number
  readonly updatedAtMs: number
  readonly vocabulary: HashSet.HashSet<string>
}

interface LearnFold {
  readonly existingIds: HashSet.HashSet<string>
  readonly learned: ReadonlyArray<Document>
  readonly skippedCount: number
  readonly totalTokenCount: number
  readonly vocabulary: HashSet.HashSet<string>
}

const WinkNumberArray = S.Array(S.Finite).pipe(
  $I.annotate("WinkNumberArray", {
    description: "Array of finite numeric values returned by wink vectorizer accessors."
  }),
  withStatics((schema) => ({ decodeUnknownResult: S.decodeUnknownResult(schema) }))
)

const WinkNumberMatrix = S.Finite.pipe(
  S.Array,
  S.Array,
  $I.annotate("WinkNumberMatrix", {
    description: "Rows of finite numeric values returned by wink vectorizer accessors."
  }),
  withStatics((schema) => ({ decodeUnknownResult: S.decodeUnknownResult(schema) }))
)

const TermScorePairs = S.Array(S.Tuple([S.String, S.Finite])).pipe(
  $I.annotate("TermScorePairs", {
    description: "Array of term and score pairs returned by wink vectorizer accessors."
  }),
  withStatics((schema) => ({ decodeUnknownResult: S.decodeUnknownResult(schema) }))
)

interface CorpusOutputFailure {
  readonly context: string
  readonly corpusId: string
  readonly expected: string
}

const invalidOutput = (input: CorpusOutputFailure) => (): CorpusManagerError =>
  CorpusManagerError.fromMessage(`Invalid ${input.context}: expected ${input.expected}`, input.corpusId)

const limitOf = (input: { readonly requested: number | undefined; readonly available: number }): number =>
  O.match(O.fromUndefinedOr(input.requested), {
    onNone: () => input.available,
    onSome: (limit) => Num.clamp(Math.floor(limit), { maximum: input.available, minimum: 1 })
  })

const newSessionState = (input: {
  readonly corpusId: string
  readonly config: BM25Config
  readonly nowMs: number
}): CorpusSessionState => ({
  compiled: O.none(),
  config: input.config,
  corpusId: input.corpusId,
  createdAtMs: input.nowMs,
  documents: A.empty(),
  totalTokenCount: 0,
  updatedAtMs: input.nowMs,
  vocabulary: HashSet.empty()
})

const observeCorpus = (operation: string) => observeWinkWorkflow({ name: `corpus.${operation}` })

const makeWinkCorpusManager = Effect.gen(function* () {
  const engine = yield* WinkEngine
  const similarity = yield* WinkSimilarity
  const bm25 = yield* Effect.try({
    try: loadBM25Vectorizer,
    catch: CorpusManagerError.fromCause("Failed to initialize BM25 vectorizer", {})
  })
  const sessionsRef = yield* Ref.make(HashMap.empty<string, CorpusSessionState>())
  const idCounterRef = yield* Ref.make(0)

  const makeGeneratedId = Effect.fnUntraced(function* (): Effect.fn.Return<string> {
    const counter = yield* Ref.updateAndGet(idCounterRef, Num.increment)
    const nowMs = yield* Clock.currentTimeMillis
    return `corpus-${nowMs}-${counter}`
  })

  const getState = Effect.fnUntraced(function* (
    corpusId: string
  ): Effect.fn.Return<CorpusSessionState, CorpusManagerError> {
    const sessions = yield* Ref.get(sessionsRef)
    return yield* Effect.fromOption(HashMap.get(sessions, corpusId), () =>
      CorpusManagerError.fromMessage(`Corpus "${corpusId}" does not exist`, corpusId)
    )
  })

  const setState = (state: CorpusSessionState): Effect.Effect<void> =>
    Ref.update(sessionsRef, HashMap.set(state.corpusId, state))

  const helpersFor = (corpusId: string) =>
    engine.its.pipe(Effect.mapError(CorpusManagerError.fromCause("Failed to access wink helpers", { corpusId })))

  const readNormalizedTokensFromWink = Effect.fn("Wink.WinkCorpusManager.readNormalizedTokensFromWink")(
    function* (read: {
      readonly document: Document
      readonly corpusId: string
    }): Effect.fn.Return<ReadonlyArray<string>, CorpusManagerError> {
      const its = yield* helpersFor(read.corpusId)
      const winkDocument = yield* engine
        .getWinkDoc(read.document.text)
        .pipe(
          Effect.mapError(CorpusManagerError.fromCause("Failed to tokenize document text", { corpusId: read.corpusId }))
        )
      return yield* decodeOutput({
        decode: WinkStringArray.decodeUnknownResult,
        invalid: invalidOutput({ context: "normalized token output", corpusId: read.corpusId, expected: "string[]" }),
        value: winkDocument.tokens().out(its.normal)
      })
    }
  )

  const readNormalizedTokens = (read: {
    readonly document: Document
    readonly corpusId: string
  }): Effect.Effect<ReadonlyArray<string>, CorpusManagerError> =>
    read.document.tokenCount > 0
      ? Effect.succeed(read.document.tokens.pipe(Chunk.toReadonlyArray, A.map(normalizeTokenText)))
      : readNormalizedTokensFromWink(read)

  const compileState = Effect.fnUntraced(function* (
    state: CorpusSessionState
  ): Effect.fn.Return<CompiledCorpus, CorpusManagerError> {
    const { corpusId } = state
    const its = yield* helpersFor(corpusId)
    const vectorizer = bm25(state.config)
    yield* Effect.forEach(
      state.documents,
      (document) =>
        readNormalizedTokens({ corpusId, document }).pipe(
          Effect.flatMap((tokens) =>
            Effect.try({
              try: () => vectorizer.learn(A.fromIterable(tokens)),
              catch: CorpusManagerError.fromCause("Failed to learn a document into the compiled corpus", { corpusId })
            })
          )
        ),
      { concurrency: 1, discard: true }
    )
    const terms = yield* Effect.try({
      try: () => vectorizer.out(its.terms),
      catch: CorpusManagerError.fromCause("Failed to compute corpus terms", { corpusId })
    }).pipe(
      Effect.flatMap((value) =>
        decodeOutput({
          decode: WinkStringArray.decodeUnknownResult,
          invalid: invalidOutput({ context: "corpus term output", corpusId, expected: "string[]" }),
          value
        })
      )
    )
    const documentVectors = yield* Effect.forEach(
      state.documents,
      (_document, index) =>
        Effect.try({
          try: () => vectorizer.doc(index).out(its.vector),
          catch: CorpusManagerError.fromCause("Failed to compute document vector", { corpusId })
        }).pipe(
          Effect.flatMap((value) =>
            decodeOutput({
              decode: WinkNumberArray.decodeUnknownResult,
              invalid: invalidOutput({ context: "document vector output", corpusId, expected: "number[]" }),
              value
            })
          )
        ),
      { concurrency: 1 }
    )
    return { documentVectors, terms, vectorizer }
  })

  const ensureCompiled = (
    state: CorpusSessionState
  ): Effect.Effect<{ readonly compiled: CompiledCorpus; readonly state: CorpusSessionState }, CorpusManagerError> =>
    O.match(state.compiled, {
      onNone: () =>
        compileState(state).pipe(
          Effect.flatMap((compiled) => {
            const compiledState: CorpusSessionState = { ...state, compiled: O.some(compiled) }
            return setState(compiledState).pipe(Effect.as({ compiled, state: compiledState }))
          })
        ),
      onSome: (compiled) => Effect.succeed({ compiled, state })
    })

  // A stored corpus with its compiled vectorizer, compiling it first when it has none yet.
  const compiledCorpus = (
    corpusId: string
  ): Effect.Effect<{ readonly compiled: CompiledCorpus; readonly state: CorpusSessionState }, CorpusManagerError> =>
    getState(corpusId).pipe(Effect.flatMap(ensureCompiled))

  // A corpus that holds documents, compiled, with the engine's helpers; none while it holds no document.
  const learnedCorpus = Effect.fnUntraced(function* (
    corpusId: string
  ): Effect.fn.Return<
    O.Option<{ readonly compiled: CompiledCorpus; readonly its: ItsHelpers; readonly state: CorpusSessionState }>,
    CorpusManagerError
  > {
    const { compiled, state } = yield* compiledCorpus(corpusId)
    if (A.isReadonlyArrayEmpty(state.documents)) return O.none()
    const its = yield* helpersFor(corpusId)
    return O.some({ compiled, its, state })
  })

  const createCorpus: WinkCorpusManagerShape["createCorpus"] = Effect.fn("Wink.WinkCorpusManager.createCorpus")(
    function* (request: CreateCorpusParamsInput): Effect.fn.Return<CorpusSummary, CorpusManagerError> {
      const requested = O.fromUndefinedOr(request.corpusId)
      const overrides = O.fromUndefinedOr(request.bm25Config)
      const bm25Config = CreateCorpusBM25Config.make(O.isSome(overrides) ? overrides.value : {})

      const corpusId = O.isSome(requested) ? requested.value : yield* makeGeneratedId()
      const nowMs = yield* Clock.currentTimeMillis
      const config = BM25Config.make({
        b: bm25Config.b,
        k: bm25Config.k,
        k1: bm25Config.k1,
        norm: bm25Config.norm
      })
      const inserted = yield* Ref.modify(
        sessionsRef,
        (current): readonly [boolean, HashMap.HashMap<string, CorpusSessionState>] =>
          HashMap.has(current, corpusId)
            ? [false, current]
            : [true, HashMap.set(current, corpusId, newSessionState({ config, corpusId, nowMs }))]
      )
      if (!inserted) {
        return yield* CorpusManagerError.fromMessage(`Corpus "${corpusId}" already exists`, corpusId)
      }
      return CorpusSummary.make({ config, corpusId, createdAtMs: nowMs, documentCount: 0, vocabularySize: 0 })
    },
    observeCorpus("create")
  )

  const deleteCorpus: WinkCorpusManagerShape["deleteCorpus"] = Effect.fn("Wink.WinkCorpusManager.deleteCorpus")(
    function* (corpusId: string): Effect.fn.Return<boolean> {
      return yield* Ref.modify(
        sessionsRef,
        (sessions): readonly [boolean, HashMap.HashMap<string, CorpusSessionState>] => [
          HashMap.has(sessions, corpusId),
          HashMap.remove(sessions, corpusId)
        ]
      )
    },
    observeCorpus("delete")
  )

  const getStats: WinkCorpusManagerShape["getStats"] = Effect.fn("Wink.WinkCorpusManager.getStats")(function* (
    request: CorpusStatsParamsInput
  ): Effect.fn.Return<CorpusStatsResult, CorpusManagerError> {
    const params = CorpusStatsParams.make(request)
    const learned = yield* learnedCorpus(params.corpusId)
    if (O.isNone(learned)) {
      return CorpusStatsResult.make({
        averageDocumentLength: 0,
        corpusId: params.corpusId,
        documentTermMatrix: A.empty(),
        idfValues: A.empty(),
        matrixShape: CorpusMatrixShape.make({ cols: 0, rows: 0 }),
        terms: A.empty(),
        totalDocuments: 0,
        vocabularySize: 0
      })
    }
    const { corpusId } = params
    const { compiled, its, state } = learned.value
    const idfValues = params.includeIdf
      ? yield* Effect.try({
          try: () => compiled.vectorizer.out(its.idf),
          catch: CorpusManagerError.fromCause("Failed to compute corpus idf values", { corpusId })
        }).pipe(
          Effect.flatMap((value) =>
            decodeOutput({
              decode: TermScorePairs.decodeUnknownResult,
              invalid: invalidOutput({ context: "corpus idf output", corpusId, expected: "[string, number][]" }),
              value
            })
          ),
          Effect.map((decoded) =>
            pipe(
              decoded,
              A.sortBy(
                descendingNumber(([, idf]: readonly [string, number]) => idf),
                ascendingString(([term]: readonly [string, number]) => term)
              ),
              A.take(limitOf({ available: A.length(decoded), requested: params.topIdfTerms })),
              A.map(([term, idf]) => CorpusIdfValue.make({ idf, term }))
            )
          )
        )
      : A.empty<CorpusIdfValue>()
    const documentTermMatrix = params.includeMatrix
      ? yield* Effect.try({
          try: () => compiled.vectorizer.out(its.docTermMatrix),
          catch: CorpusManagerError.fromCause("Failed to compute corpus matrix", { corpusId })
        }).pipe(
          Effect.flatMap((value) =>
            decodeOutput({
              decode: WinkNumberMatrix.decodeUnknownResult,
              invalid: invalidOutput({ context: "document-term matrix", corpusId, expected: "number[][]" }),
              value
            })
          )
        )
      : A.empty<ReadonlyArray<number>>()
    const documentCount = A.length(state.documents)
    return CorpusStatsResult.make({
      averageDocumentLength: state.totalTokenCount / documentCount,
      corpusId,
      documentTermMatrix,
      idfValues,
      matrixShape: CorpusMatrixShape.make({
        cols: A.length(compiled.terms),
        rows: params.includeMatrix ? A.length(documentTermMatrix) : documentCount
      }),
      terms: compiled.terms,
      totalDocuments: documentCount,
      vocabularySize: HashSet.size(state.vocabulary)
    })
  }, observeCorpus("stats"))

  const learnDocuments: WinkCorpusManagerShape["learnDocuments"] = Effect.fn("Wink.WinkCorpusManager.learnDocuments")(
    function* (request: LearnCorpusParamsInput): Effect.fn.Return<LearnCorpusResult, CorpusManagerError> {
      const params = LearnCorpusParams.make(request)
      const { corpusId, dedupeById } = params
      const state = yield* getState(corpusId)
      const initial: LearnFold = {
        existingIds: HashSet.fromIterable(A.map(state.documents, (document) => document.id)),
        learned: A.empty(),
        skippedCount: 0,
        totalTokenCount: state.totalTokenCount,
        vocabulary: state.vocabulary
      }
      const folded = yield* Effect.reduce(
        params.documents,
        () => initial,
        (fold, document): Effect.Effect<LearnFold, CorpusManagerError> =>
          dedupeById && HashSet.has(fold.existingIds, document.id)
            ? Effect.succeed({ ...fold, skippedCount: Num.increment(fold.skippedCount) })
            : readNormalizedTokens({ corpusId, document }).pipe(
                Effect.map((tokens): LearnFold => ({
                  existingIds: HashSet.add(fold.existingIds, document.id),
                  learned: A.append(fold.learned, document),
                  skippedCount: fold.skippedCount,
                  totalTokenCount: fold.totalTokenCount + A.length(tokens),
                  vocabulary: A.reduce(tokens, fold.vocabulary, (vocabulary, token) => HashSet.add(vocabulary, token))
                }))
              )
      )
      const updatedState: CorpusSessionState = {
        ...state,
        compiled: O.none(),
        documents: A.appendAll(state.documents, folded.learned),
        totalTokenCount: folded.totalTokenCount,
        updatedAtMs: yield* Clock.currentTimeMillis,
        vocabulary: folded.vocabulary
      }
      yield* setState(updatedState)
      return LearnCorpusResult.make({
        corpusId,
        learnedCount: A.length(folded.learned),
        reindexRequired: true,
        skippedCount: folded.skippedCount,
        totalDocuments: A.length(updatedState.documents),
        vocabularySize: HashSet.size(updatedState.vocabulary)
      })
    },
    observeCorpus("learn_documents")
  )

  const query: WinkCorpusManagerShape["query"] = Effect.fn("Wink.WinkCorpusManager.query")(function* (
    request: QueryCorpusParamsInput
  ): Effect.fn.Return<QueryCorpusResult, CorpusManagerError> {
    const params = QueryCorpusParams.make(request)
    const learned = yield* learnedCorpus(params.corpusId)
    if (O.isNone(learned)) {
      return QueryCorpusResult.make({
        corpusId: params.corpusId,
        method: "VectorCosine",
        query: params.query,
        ranked: A.empty(),
        returned: 0,
        totalDocuments: 0
      })
    }
    const { corpusId } = params
    const { compiled, its, state } = learned.value
    const queryDocument = yield* engine
      .getWinkDoc(params.query)
      .pipe(Effect.mapError(CorpusManagerError.fromCause("Failed to tokenize query text", { corpusId })))
    const queryTokens = yield* decodeOutput({
      decode: WinkStringArray.decodeUnknownResult,
      invalid: invalidOutput({ context: "query token output", corpusId, expected: "string[]" }),
      value: queryDocument.tokens().out(its.normal)
    })
    const nowMs = yield* Clock.currentTimeMillis
    const queryVector = DocumentVector.make({
      documentId: DocumentId.make(`${corpusId}-query-${nowMs}`),
      terms: compiled.terms,
      vector: compiled.vectorizer.vectorOf(A.fromIterable(queryTokens))
    })
    const scored = yield* Effect.forEach(
      A.zip(state.documents, compiled.documentVectors),
      ([document, vector], index) =>
        similarity
          .vectorCosine(queryVector, DocumentVector.make({ documentId: document.id, terms: compiled.terms, vector }))
          .pipe(
            Effect.mapBoth({
              onFailure: CorpusManagerError.fromCause("Failed to compute query similarity", { corpusId }),
              onSuccess: ({ score }) =>
                RankedCorpusDocument.make(
                  params.includeText
                    ? { id: document.id, index, score, text: document.text }
                    : { id: document.id, index, score }
                )
            })
          ),
      { concurrency: 1 }
    )
    const ranked = pipe(
      scored,
      A.sortBy(
        descendingNumber((entry: RankedCorpusDocument) => entry.score),
        ascendingNumber((entry: RankedCorpusDocument) => entry.index)
      ),
      A.take(limitOf({ available: A.length(scored), requested: params.topN }))
    )
    return QueryCorpusResult.make({
      corpusId,
      method: "VectorCosine",
      query: params.query,
      ranked,
      returned: A.length(ranked),
      totalDocuments: A.length(state.documents)
    })
  }, observeCorpus("query"))

  return WinkCorpusManager.of({ createCorpus, deleteCorpus, getStats, learnDocuments, query })
}).pipe(observeWinkWorkflow({ name: "corpus.make" }))

/**
 * The live corpus manager layer; it needs the `WinkEngine` and `WinkSimilarity` services.
 *
 * @category layers
 */
export const WinkCorpusManagerLive = Layer.effect(WinkCorpusManager, makeWinkCorpusManager)
