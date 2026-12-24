/// <reference path="../types/winkVendor.d.ts" />
/**
 * BM25 vectors from wink-nlp's vectorizer: bags of words, document vectors and term frequencies, learned over the
 * documents given.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { ItsHelpers } from "wink-nlp"
import type { BM25VectorizerInstance } from "wink-nlp/utilities/bm25-vectorizer.js"

import type { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import type { BM25Config } from "@beep/nlp-processing/Core/Vectorization"
import { BagOfWords, DefaultBM25Config, DocumentVector, TermFrequency } from "@beep/nlp-processing/Core/Vectorization"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { WinkEngineShape } from "./Wink.service.ts"
import { WinkEngine } from "./Wink.service.ts"
import { WinkStringArray } from "./WinkModels.schema.ts"
import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { loadBM25Vectorizer, normalizeTokenText } from "./internal/bm25.ts"
import { decodeOutput } from "./internal/decodeOutput.ts"
import { $I } from "./internal/identity.ts"

/**
 * Failure raised while learning or querying wink BM25 vectors.
 *
 * @see {@link VectorizerError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class VectorizerError extends S.TaggedError<VectorizerError, { readonly brand: unique symbol }>(
  $I.id("VectorizerError")
)(
  "VectorizerError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the vectorizer raised, when one did." }),
      S.overrideToEquivalence(alwaysEquivalent),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed." })),
    operation: S.String.pipe(S.annotateKey({ description: "The vectorizer operation that failed." }))
  },
  { description: "Failure raised while learning or querying wink BM25 vectors." }
) {
  static readonly encodeEffect = S.encodeEffect(VectorizerError)
  static readonly equivalence = S.toEquivalence(VectorizerError)

  /** The failure as JSON text, written by its own `encodeEffect`. */
  static readonly FromJson = S.fromJsonString(VectorizerError).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )

  /**
   * Make the failure of one vectorizer operation from the cause it raised.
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
     * import { VectorizerError } from "@beep/wink/WinkVectorizer"
     *
     * VectorizerError.fromCause("learn")("no tokens").operation
     * // => "learn"
     * ```
     */
    (operation: string): (cause: unknown) => VectorizerError
    /**
     * Data-first: the cause and the operation.
     *
     * **Example** (A vectorizer that failed)
     *
     * ```ts
     * import { VectorizerError } from "@beep/wink/WinkVectorizer"
     *
     * VectorizerError.fromCause("no tokens", "learn").message
     * // => "Wink vectorizer learn failed: no tokens"
     * ```
     */
    (cause: unknown, operation: string): VectorizerError
  } = dual(2, (cause: unknown, operation: string): VectorizerError =>
    VectorizerError.make({
      cause: O.some(cause),
      message: `Wink vectorizer ${operation} failed: ${Inspectable.toStringUnknown(cause)}`,
      operation
    })
  )

  /**
   * Make the failure of one vectorizer operation from what went wrong, with no cause.
   *
   * @category constructors
   */
  static readonly fromMessage: {
    /**
     * Data-last: the operation first, the message applied last.
     *
     * **Example** (Name the operation, then the message)
     *
     * ```ts
     * import { VectorizerError } from "@beep/wink/WinkVectorizer"
     *
     * VectorizerError.fromMessage("getDocumentTermFrequencies")("No document at index 3").operation
     * // => "getDocumentTermFrequencies"
     * ```
     */
    (operation: string): (message: string) => VectorizerError
    /**
     * Data-first: the message and the operation.
     *
     * **Example** (A query out of range)
     *
     * ```ts
     * import { VectorizerError } from "@beep/wink/WinkVectorizer"
     *
     * VectorizerError.fromMessage("No document at index 3", "getDocumentTermFrequencies").message
     * // => "No document at index 3"
     * ```
     */
    (message: string, operation: string): VectorizerError
  } = dual(2, (message: string, operation: string): VectorizerError => VectorizerError.make({ message, operation }))
}

export declare namespace VectorizerError {
  /**
   * Encoded representation of {@link VectorizerError}.
   *
   * @see {@link VectorizerError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VectorizerError"
    readonly cause?: S.Json
    readonly message: string
    readonly operation: string
  }
}

/**
 * A vectorizer of its own, learned only from the documents given to it, for one isolated computation.
 *
 * @category models
 */
export interface ScopedVectorizer {
  /** The term frequencies of the learned document at an index. */
  readonly getDocumentTermFrequencies: (
    docIndex: number
  ) => Effect.Effect<ReadonlyArray<TermFrequency>, VectorizerError>
  /** Learns one document. */
  readonly learnDocument: (document: Document) => Effect.Effect<void, VectorizerError>
  /** The BM25 vector of a document over the learned terms. */
  readonly vectorizeDocument: (document: Document) => Effect.Effect<DocumentVector, VectorizerError>
}

/**
 * The operations of the wink vectorizer service.
 *
 * @category services
 */
export interface WinkVectorizerShape {
  /** The bag of words of a document. */
  readonly getBagOfWords: (document: Document) => Effect.Effect<BagOfWords, VectorizerError>
  /** The BM25 configuration the vectorizer uses. */
  readonly getConfig: Effect.Effect<BM25Config>
  /** The term frequencies of the learned document at an index. */
  readonly getDocumentTermFrequencies: (
    docIndex: number
  ) => Effect.Effect<ReadonlyArray<TermFrequency>, VectorizerError>
  /** Learns one document. */
  readonly learnDocument: (document: Document) => Effect.Effect<void, VectorizerError>
  /** Learns documents, in order. */
  readonly learnDocuments: (documents: ReadonlyArray<Document>) => Effect.Effect<void, VectorizerError>
  /** Forgets every learned document. */
  readonly reset: Effect.Effect<void, VectorizerError>
  /** The BM25 vector of a document over the learned terms. */
  readonly vectorizeDocument: (document: Document) => Effect.Effect<DocumentVector, VectorizerError>
  /** Runs a computation with a vectorizer of its own, which the shared one never sees. */
  readonly withFreshInstance: <A, E, R>(
    f: (isolated: ScopedVectorizer) => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | VectorizerError, R>
}

/**
 * The wink BM25 vectorizer service.
 *
 * **Example** (Learning a document)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { tokenizeToDocument } from "@beep/nlp-processing/Core/Tokenization"
 * import { WinkEngineLive } from "@beep/wink/Wink"
 * import { WinkTokenization } from "@beep/wink/WinkTokenization"
 * import { WinkVectorizer, WinkVectorizerLive } from "@beep/wink/WinkVectorizer"
 *
 * const work = Effect.gen(function* () {
 *   const vectorizer = yield* WinkVectorizer
 *   const document = yield* tokenizeToDocument("Ada wrote code.")
 *   yield* vectorizer.learnDocument(document)
 *   return yield* vectorizer.vectorizeDocument(document)
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(
 *     Layer.mergeAll(WinkVectorizerLive, WinkTokenization).pipe(Layer.provide(WinkEngineLive))
 *   )
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class WinkVectorizer extends Context.Service<WinkVectorizer, WinkVectorizerShape>()($I.id("WinkVectorizer")) {}

const TermFrequencyPairs = S.Array(S.Tuple([S.String, S.Finite])).pipe(
  $I.annotate("TermFrequencyPairs", {
    description: "Array of term and frequency pairs returned by wink vectorizer accessors."
  }),
  withStatics((schema) => ({ decodeUnknownResult: S.decodeUnknownResult(schema) }))
)

interface VectorizerState {
  readonly documentIds: ReadonlyArray<DocumentId>
  readonly vectorizer: BM25VectorizerInstance
}

const invalidResult = (input: { readonly expected: string; readonly operation: string }) => (): VectorizerError =>
  VectorizerError.fromMessage(`Invalid ${input.operation} result: expected ${input.expected}`, input.operation)

const learnDocumentState = (input: {
  readonly state: VectorizerState
  readonly document: Document
  readonly tokens: ReadonlyArray<string>
}): VectorizerState => {
  input.state.vectorizer.learn(A.fromIterable(input.tokens))
  return { documentIds: A.append(input.state.documentIds, input.document.id), vectorizer: input.state.vectorizer }
}

const toFiniteRecord = (record: Record<string, number>): Record<string, number> =>
  R.map(record, (value) => (P.isNumber(value) ? value : 0))

const observeVectorizer = (operation: string) => observeWinkWorkflow({ name: `vectorizer.${operation}` })

const makeWinkVectorizer = Effect.gen(function* () {
  const engine: WinkEngineShape = yield* WinkEngine
  const its: ItsHelpers = yield* engine.its
  const bm25 = yield* Effect.try({ try: loadBM25Vectorizer, catch: VectorizerError.fromCause("initialize") })

  const config = DefaultBM25Config
  const vectorizerRef = yield* Ref.make<VectorizerState>({ documentIds: A.empty(), vectorizer: bm25(config) })

  const readNormalizedTokens = (document: Document): Effect.Effect<ReadonlyArray<string>, VectorizerError> =>
    document.tokenCount > 0
      ? Effect.succeed(document.tokens.pipe(Chunk.toReadonlyArray, A.map(normalizeTokenText)))
      : engine.getWinkDoc(document.text).pipe(
          Effect.flatMap((winkDocument) =>
            decodeOutput({
              decode: WinkStringArray.decodeUnknownResult,
              invalid: invalidResult({ expected: "string[]", operation: "readNormalizedTokens" }),
              value: winkDocument.tokens().out(its.normal)
            })
          ),
          Effect.mapError(VectorizerError.fromCause("readNormalizedTokens"))
        )

  const getTerms = (vectorizer: BM25VectorizerInstance): Effect.Effect<ReadonlyArray<string>, VectorizerError> =>
    Effect.try({ try: () => vectorizer.out(its.terms), catch: VectorizerError.fromCause("terms") }).pipe(
      Effect.flatMap((value) =>
        decodeOutput({
          decode: WinkStringArray.decodeUnknownResult,
          invalid: invalidResult({ expected: "string[]", operation: "terms" }),
          value
        })
      )
    )

  const getTermFrequencies = (read: {
    readonly vectorizer: BM25VectorizerInstance
    readonly docIndex: number
  }): Effect.Effect<ReadonlyArray<TermFrequency>, VectorizerError> =>
    Effect.try({
      try: () => read.vectorizer.doc(read.docIndex).out(its.tf),
      catch: VectorizerError.fromCause("tf")
    }).pipe(
      Effect.flatMap((value) =>
        decodeOutput({
          decode: TermFrequencyPairs.decodeUnknownResult,
          invalid: invalidResult({ expected: "[string, number][]", operation: "tf" }),
          value
        })
      ),
      Effect.map(A.map(([term, frequency]) => TermFrequency.make({ frequency, term })))
    )

  const learnOne = Effect.fnUntraced(function* (document: Document): Effect.fn.Return<void, VectorizerError> {
    const tokens = yield* readNormalizedTokens(document)
    yield* Ref.update(vectorizerRef, (state) => learnDocumentState({ document, state, tokens }))
  })

  const getBagOfWords: WinkVectorizerShape["getBagOfWords"] = Effect.fn("Wink.WinkVectorizer.getBagOfWords")(function* (
    document: Document
  ): Effect.fn.Return<BagOfWords, VectorizerError> {
    const state = yield* Ref.get(vectorizerRef)
    const tokens = yield* readNormalizedTokens(document)
    return BagOfWords.make({
      bow: toFiniteRecord(state.vectorizer.bowOf(A.fromIterable(tokens), true)),
      documentId: document.id
    })
  }, observeVectorizer("get_bag_of_words"))

  const getConfig: WinkVectorizerShape["getConfig"] = Effect.succeed(config)

  const getDocumentTermFrequencies: WinkVectorizerShape["getDocumentTermFrequencies"] = Effect.fn(
    "Wink.WinkVectorizer.getDocumentTermFrequencies"
  )(function* (docIndex: number): Effect.fn.Return<ReadonlyArray<TermFrequency>, VectorizerError> {
    const state = yield* Ref.get(vectorizerRef)
    return yield* getTermFrequencies({ docIndex, vectorizer: state.vectorizer })
  }, observeVectorizer("get_document_term_frequencies"))

  const learnDocument: WinkVectorizerShape["learnDocument"] = Effect.fn("Wink.WinkVectorizer.learnDocument")(function* (
    document: Document
  ): Effect.fn.Return<void, VectorizerError> {
    yield* learnOne(document)
  }, observeVectorizer("learn_document"))

  const learnDocuments: WinkVectorizerShape["learnDocuments"] = Effect.fn("Wink.WinkVectorizer.learnDocuments")(
    function* (documents: ReadonlyArray<Document>): Effect.fn.Return<void, VectorizerError> {
      yield* Effect.forEach(documents, learnOne, { concurrency: 1, discard: true })
    },
    observeVectorizer("learn_documents")
  )

  const reset: WinkVectorizerShape["reset"] = Ref.set(vectorizerRef, {
    documentIds: A.empty(),
    vectorizer: bm25(config)
  }).pipe(observeVectorizer("reset"))

  const vectorizeDocument: WinkVectorizerShape["vectorizeDocument"] = Effect.fn(
    "Wink.WinkVectorizer.vectorizeDocument"
  )(function* (document: Document): Effect.fn.Return<DocumentVector, VectorizerError> {
    const state = yield* Ref.get(vectorizerRef)
    const tokens = yield* readNormalizedTokens(document)
    const terms = yield* getTerms(state.vectorizer)
    return DocumentVector.make({
      documentId: document.id,
      terms,
      vector: state.vectorizer.vectorOf(A.fromIterable(tokens))
    })
  }, observeVectorizer("vectorize_document"))

  const withFreshInstance: WinkVectorizerShape["withFreshInstance"] = (f) => {
    const freshVectorizer = bm25(config)
    const isolated: ScopedVectorizer = {
      getDocumentTermFrequencies: (docIndex) => getTermFrequencies({ docIndex, vectorizer: freshVectorizer }),
      learnDocument: (document) =>
        readNormalizedTokens(document).pipe(
          Effect.flatMap((tokens) =>
            Effect.try({
              try: () => freshVectorizer.learn(A.fromIterable(tokens)),
              catch: VectorizerError.fromCause("freshLearnDocument")
            })
          )
        ),
      vectorizeDocument: (document) =>
        Effect.zipWith(readNormalizedTokens(document), getTerms(freshVectorizer), (tokens, terms) =>
          DocumentVector.make({
            documentId: document.id,
            terms,
            vector: freshVectorizer.vectorOf(A.fromIterable(tokens))
          })
        )
    }
    return f(isolated).pipe(
      observeVectorizer("with_fresh_instance"),
      Effect.withSpan("Wink.WinkVectorizer.withFreshInstance")
    )
  }

  return WinkVectorizer.of({
    getBagOfWords,
    getConfig,
    getDocumentTermFrequencies,
    learnDocument,
    learnDocuments,
    reset,
    vectorizeDocument,
    withFreshInstance
  })
}).pipe(observeWinkWorkflow({ name: "vectorizer.make" }))

/**
 * The live wink vectorizer layer; it needs the `WinkEngine` service.
 *
 * @category layers
 */
export const WinkVectorizerLive = Layer.effect(WinkVectorizer, makeWinkVectorizer)
