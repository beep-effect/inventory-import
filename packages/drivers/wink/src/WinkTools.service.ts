/**
 * The handlers of `@beep/nlp-processing`'s `NlpToolkit`, answered by the wink driver over one shared engine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { flow, pipe } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Tool from "effect/ai/Tool"

import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import { BracketStringToPatternElement } from "@beep/nlp-processing/Core/PatternParsers"
import { DocumentTermSet, TverskyParams } from "@beep/nlp-processing/Core/Similarity"
import type { Token } from "@beep/nlp-processing/Core/Token"
import { Tokenization, TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
import { BagOfWords } from "@beep/nlp-processing/Core/Vectorization"
import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import type { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import { AiPhoneticAlgorithm } from "@beep/nlp-processing/Tools/_schemas"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Position } from "@beep/text/OffsetUnit"

import { WinkEngineError, WinkEntityError, WinkTokenizationError } from "./Wink.errors.ts"
import { WinkEngine } from "./Wink.service.ts"
import { CorpusManagerError, WinkCorpusManager } from "./WinkCorpus.service.ts"
import type { WinkIntrinsicNounActivationError } from "./WinkIntrinsicNoun.errors.ts"
import { WinkLayerAllLive } from "./WinkLayer.schema.ts"
import { CustomEntityExample, EntityGroupName, WinkEngineCustomEntities } from "./WinkModels.schema.ts"
import type { WinkToolObservationInput } from "./WinkObservability.rules.ts"
import { observeWinkTool } from "./WinkObservability.rules.ts"
import { SimilarityError, WinkSimilarity } from "./WinkSimilarity.service.ts"
import { WinkUtils, WinkUtilsError } from "./WinkUtils.service.ts"
import { VectorizerError, WinkVectorizer } from "./WinkVectorizer.service.ts"
import { normalizeTokenText } from "./internal/bm25.ts"
import { $I } from "./internal/identity.ts"
import { ascendingNumber, ascendingString, descendingNumber } from "./internal/order.ts"

type NlpTools = typeof NlpToolkit.tools

type SuccessOf<Name extends keyof NlpTools> = Tool.Success<NlpTools[Name]>

type ParametersOf<Name extends keyof NlpTools> = Tool.Parameters<NlpTools[Name]>

type WinkNlpToolkitLiveError = CorpusManagerError | VectorizerError | WinkEngineError | WinkIntrinsicNounActivationError

/**
 * The failures a toolkit handler can raise, each known by its kind.
 *
 * **Details**
 *
 * `kindOf` names the kind of a failure this union holds and none for any other value: the toolkit hands it to
 * `observeWinkTool`, so a tool error's reason names the failure's kind.
 *
 * **Example** (Naming a failure's kind)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { CorpusManagerError } from "@beep/wink/WinkCorpus"
 * import { WinkToolFailure } from "@beep/wink/WinkTools"
 *
 * WinkToolFailure.kindOf(CorpusManagerError.fromMessage("Corpus not found", "missing")).pipe(O.getOrElse(() => ""))
 * // => "CorpusManagerError"
 * WinkToolFailure.kindOf("Corpus not found").pipe(O.isNone)
 * // => true
 * ```
 *
 * @see {@link WinkToolFailure.Encoded} for the input alternatives including `CorpusManagerError.Encoded` and `SimilarityError.Encoded`
 * @category models
 */
export const WinkToolFailure = S.Union([
  CorpusManagerError,
  SimilarityError,
  TokenizationError,
  VectorizerError,
  WinkEngineError,
  WinkEntityError,
  WinkTokenizationError,
  WinkUtilsError
]).pipe(
  $I.annotate("WinkToolFailure", { description: "The failures a toolkit handler can raise, each known by its kind." }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => {
    const is = S.is(schema)
    const kindOfFailure = schema.match({
      CorpusManagerError: () => "CorpusManagerError",
      SimilarityError: () => "SimilarityError",
      TokenizationError: () => "TokenizationError",
      VectorizerError: () => "VectorizerError",
      WinkEngineError: () => "WinkEngineError",
      WinkEntityError: () => "WinkEntityError",
      WinkTokenizationError: () => "WinkTokenizationError",
      WinkUtilsError: () => "WinkUtilsError"
    })
    return {
      is,
      kindOf: (error: unknown): O.Option<string> => O.map(O.liftPredicate(error, is), kindOfFailure)
    }
  })
)

export type WinkToolFailure = typeof WinkToolFailure.Type

export declare namespace WinkToolFailure {
  /**
   * Encoded representation of {@link WinkToolFailure}.
   *
   * @see {@link WinkToolFailure} for the schema that distinguishes the cases including `CorpusManagerError.Encoded` and `SimilarityError.Encoded`
   * @category models
   */
  export type Encoded =
    | CorpusManagerError.Encoded
    | SimilarityError.Encoded
    | TokenizationError.Encoded
    | VectorizerError.Encoded
    | WinkEngineError.Encoded
    | WinkEntityError.Encoded
    | WinkTokenizationError.Encoded
    | WinkUtilsError.Encoded
}

/** Observes one toolkit handler, its failures' reason named by {@link WinkToolFailure}. */
const observeTool = (
  options: WinkToolObservationInput
): (<A, E, R>(handler: Effect.Effect<A, E, R>) => Effect.Effect<A, AiToolError, R>) =>
  observeWinkTool({ ...options, kindOf: WinkToolFailure.kindOf })

const TransformOperation = LiteralKit([
  "Lowercase",
  "Uppercase",
  "Trim",
  "RemoveHtml",
  "RemovePunctuation",
  "RemoveExtraSpaces",
  "RemoveSpecialChars",
  "RetainAlphaNums",
  "RemoveElisions"
]).pipe($I.annotate("TransformOperation", { description: "Valid transformation operations for text manipulation." }))

type TransformOperation = typeof TransformOperation.Type

// literal-case: the n-gram modes an AI tool caller sends
const NGramMode = LiteralKit(["bag", "edge", "set"]).pipe(
  $I.annotate("NGramMode", { description: "How n-grams are counted: a bag, edge n-grams or a set." })
)

// literal-case: the learning modes an AI tool caller sends
const LearnMode = LiteralKit(["append", "replace"]).pipe(
  $I.annotate("LearnMode", { description: "How learned custom entities join the engine's current ones." })
)

const PatternStrings = S.NonEmptyArray(BracketStringToPatternElement).pipe(
  $I.annotate("PatternStrings", { description: "Bracket pattern strings, each one pattern element." }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const NonBlankTerm = S.Trim.check(S.isNonEmpty()).pipe(
  $I.annotate("NonBlankTerm", { description: "A term with its outer spaces removed, never empty." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const NonBlankLowerTerm = S.Trim.check(S.isNonEmpty()).pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("NonBlankLowerTerm", { description: "A lower-cased term with its outer spaces removed, never empty." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const cleanTerms = (values: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.getSomes(A.map(values, (value) => NonBlankTerm.decodeOption(value)))

const alphaNumericShape = /[Xxd]/

const letterOrNumber = /[\p{L}\p{N}]/u

const textOf = (value: O.Option<string>): string => (O.isSome(value) ? value.value : "")

const isPunctuationToken = (token: Token): boolean =>
  O.isSome(token.shape) && !alphaNumericShape.test(token.shape.value)

const isWordLikeToken = (token: Token): boolean => !isPunctuationToken(token) && letterOrNumber.test(token.text)

const isStopWordToken = (token: Token): boolean => O.isSome(token.stopWordFlag) && token.stopWordFlag.value

const normalizeTerm = (token: Token): O.Option<string> => NonBlankTerm.decodeOption(normalizeTokenText(token))

const tokenBagOfWords = (tokens: ReadonlyArray<Token>): Record<string, number> =>
  A.reduce(
    A.getSomes(A.map(A.filter(tokens, isWordLikeToken), normalizeTerm)),
    R.empty<string, number>(),
    (bag, term) => {
      const held = R.get(bag, term)
      return R.set(bag, term, (O.isSome(held) ? held.value : 0) + 1)
    }
  )

interface CountedValue {
  readonly count: number
  readonly value: string
}

const rankedCounts = (counts: R.ReadonlyRecord<string, number>): ReadonlyArray<CountedValue> =>
  pipe(
    R.collect(counts, (value, count): CountedValue => ({ count, value })),
    A.sortBy(
      descendingNumber((entry: CountedValue) => entry.count),
      ascendingString((entry: CountedValue) => entry.value)
    )
  )

const tokenToAi = (token: Token) => ({
  isPunctuation: isPunctuationToken(token),
  isStopWord: isStopWordToken(token),
  lemma: textOf(token.lemma),
  pos: textOf(token.pos),
  span: token.span,
  stem: textOf(token.stem),
  text: token.text
})

const uniqueNormalizedTerms: (tokens: ReadonlyArray<Token>) => ReadonlyArray<string> = flow(
  A.map(normalizeTerm),
  A.getSomes,
  A.dedupe,
  A.sort(Order.String)
)

const sortStrings: (values: ReadonlyArray<string>) => ReadonlyArray<string> = flow(
  cleanTerms,
  A.dedupe,
  A.sort(Order.String)
)

const setJaccard = (sets: { readonly left: ReadonlyArray<string>; readonly right: ReadonlyArray<string> }): number => {
  const left = A.dedupe(sets.left)
  const right = A.dedupe(sets.right)
  const combined = pipe(left, A.union(right))
  return A.match(combined, {
    onEmpty: () => 0,
    onNonEmpty: () => pipe(left, A.intersection(right), A.length) / A.length(combined)
  })
}

const renderEntityValue = (value: unknown): string =>
  P.isUndefined(value) ? "" : P.isString(value) ? value : Inspectable.toStringUnknown(value)

const entityField =
  (detail: unknown) =>
  (key: "type" | "value"): string =>
    P.hasProperty(detail, key) ? renderEntityValue(detail[key]) : ""

interface EntityDetail {
  readonly type: string
  readonly value: string
}

const decodeEntityDetails = (value: unknown): ReadonlyArray<EntityDetail> =>
  A.isArray(value)
    ? A.map(value, (detail): EntityDetail => ({
        type: entityField(detail)("type"),
        value: entityField(detail)("value")
      }))
    : A.empty()

const decodeEntitySpans = (value: unknown): ReadonlyArray<ReadonlyArray<number>> =>
  A.isArray(value)
    ? A.map(value, (span): ReadonlyArray<number> => (A.isArray(span) && A.every(span, P.isNumber) ? span : A.empty()))
    : A.empty()

interface TokenRange {
  readonly end: number
  readonly start: number
}

const tokenRangeOf = (input: {
  readonly span: O.Option<ReadonlyArray<number>>
  readonly tokenCount: number
}): TokenRange => {
  const last = input.tokenCount - 1
  const pair = O.flatMap(input.span, (span) =>
    A.length(span) >= 2 ? O.all([A.get(span, 0), A.get(span, 1)]) : O.none()
  )
  if (O.isNone(pair)) {
    return { end: 0, start: 0 }
  }
  const [first, second] = pair.value
  const start = Num.clamp(Math.floor(first), { maximum: last, minimum: 0 })
  return { end: Num.clamp(Math.floor(second), { maximum: last, minimum: start }), start }
}

// literal-case: the entity source words an AI tool caller reads
const EntitySource = LiteralKit(["builtin", "custom"]).pipe(
  $I.annotate("EntitySource", {
    description: "Whether an entity came from wink's built-in or the learned custom ones."
  })
)

type EntitySource = typeof EntitySource.Type

const mapEntityOutput = (input: {
  readonly details: ReadonlyArray<EntityDetail>
  readonly spans: ReadonlyArray<ReadonlyArray<number>>
  readonly tokens: ReadonlyArray<Token>
  readonly source: EntitySource
}) =>
  A.getSomes(
    A.map(input.details, (detail, index) => {
      const { end, start } = tokenRangeOf({ span: A.get(input.spans, index), tokenCount: A.length(input.tokens) })
      return O.map(O.all([A.get(input.tokens, start), A.get(input.tokens, end)]), ([first, last]) => ({
        endTokenIndex: end,
        source: input.source,
        span: Position.make({ end: last.span.end, start: first.span.start, unit: "Utf16CodeUnit" }),
        startTokenIndex: start,
        type: detail.type,
        value: detail.value
      }))
    })
  )

const limitOf = (input: { readonly requested: number | undefined; readonly available: number }): number => {
  const requested = O.fromUndefinedOr(input.requested)
  return O.isSome(requested) ? requested.value : input.available
}

interface OpenChunk {
  readonly end: number
  readonly start: number
  readonly text: string
}

interface SentenceChunk {
  readonly charCount: number
  readonly endSentenceIndex: number
  readonly sentenceCount: number
  readonly startSentenceIndex: number
  readonly text: string
}

const toChunk = (open: OpenChunk): SentenceChunk => ({
  charCount: Str.length(open.text),
  endSentenceIndex: open.end,
  sentenceCount: open.end - open.start + 1,
  startSentenceIndex: open.start,
  text: open.text
})

const chunkSentences = (input: {
  readonly sentences: ReadonlyArray<{ readonly index: number; readonly text: string }>
  readonly maxChunkChars: number
}): ReadonlyArray<SentenceChunk> => {
  const folded = A.reduce(
    input.sentences,
    { chunks: A.empty<SentenceChunk>(), open: O.none<OpenChunk>() },
    (fold, sentence) => {
      const fresh = O.some<OpenChunk>({ end: sentence.index, start: sentence.index, text: sentence.text })
      if (O.isNone(fold.open)) {
        return { chunks: fold.chunks, open: fresh }
      }
      const candidate = `${fold.open.value.text} ${sentence.text}`
      return Str.length(candidate) <= input.maxChunkChars
        ? { chunks: fold.chunks, open: O.some({ end: sentence.index, start: fold.open.value.start, text: candidate }) }
        : { chunks: A.append(fold.chunks, toChunk(fold.open.value)), open: fresh }
    }
  )
  return O.isSome(folded.open) ? A.append(folded.chunks, toChunk(folded.open.value)) : folded.chunks
}

const makeToolkitHandlers = Effect.gen(function* () {
  const corpusManager = yield* WinkCorpusManager
  const engine = yield* WinkEngine
  const similarity = yield* WinkSimilarity
  const tokenization = yield* Tokenization
  const utils = yield* WinkUtils
  const { trim: trimText } = utils
  const vectorizer = yield* WinkVectorizer

  const documentFor = Effect.fnUntraced(function* (input: {
    readonly text: string
    readonly id: string
  }): Effect.fn.Return<Document, TokenizationError> {
    const document = yield* tokenization.document(input.text)
    return Document.make({
      id: DocumentId.make(input.id),
      sentences: document.sentences,
      sentiment: document.sentiment,
      text: document.text,
      tokens: document.tokens
    })
  })

  const applyTransform = (input: {
    readonly operation: TransformOperation
    readonly text: string
  }): Effect.Effect<string, WinkUtilsError> =>
    TransformOperation.match(input.operation, {
      Lowercase: () => utils.lowerCase(input.text),
      Uppercase: () => utils.upperCase(input.text),
      Trim: () => trimText(input.text),
      RemoveHtml: () => utils.removeHTMLTags(input.text),
      RemovePunctuation: () => utils.removePunctuations(input.text),
      RemoveExtraSpaces: () => utils.removeExtraSpaces(input.text),
      RemoveSpecialChars: () => utils.removeSplChars(input.text),
      RetainAlphaNums: () => utils.retainAlphaNums(input.text),
      RemoveElisions: () => utils.removeElisions(input.text)
    })

  const Analyze = Effect.fn("WinkNlpToolkit.Analyze")(
    function* ({ text }: ParametersOf<"Analyze">): Effect.fn.Return<SuccessOf<"Analyze">, unknown> {
      const document = yield* documentFor({ id: "analyze", text })
      const tokens = Chunk.toReadonlyArray(document.tokens)
      return {
        characterCount: Str.length(text),
        sentenceCount: document.sentenceCount,
        sentences: document.sentences.pipe(
          Chunk.toReadonlyArray,
          A.map((sentence) => sentence.text)
        ),
        tokenCount: A.length(tokens),
        tokens: A.map(tokens, tokenToAi),
        wordCount: A.length(A.filter(tokens, isWordLikeToken))
      }
    },
    observeTool({ operation: "analyze", toolName: "Analyze" })
  )

  const BagOfWordsHandler = Effect.fn("WinkNlpToolkit.BagOfWords")(
    function* ({ text }: ParametersOf<"BagOfWords">): Effect.fn.Return<SuccessOf<"BagOfWords">, unknown> {
      const document = yield* documentFor({ id: "bag-of-words", text })
      const terms = document.tokens.pipe(Chunk.toReadonlyArray, tokenBagOfWords, rankedCounts)
      return {
        terms,
        totalTerms: Num.sumAll(A.map(terms, (entry) => entry.count)),
        uniqueTerms: A.length(terms)
      }
    },
    observeTool({ operation: "bag_of_words", toolName: "BagOfWords" })
  )

  const BowCosineSimilarity = Effect.fn("WinkNlpToolkit.BowCosineSimilarity")(
    function* ({
      text1,
      text2
    }: ParametersOf<"BowCosineSimilarity">): Effect.fn.Return<SuccessOf<"BowCosineSimilarity">, unknown> {
      const left = yield* documentFor({ id: "bow-text-1", text: text1 })
      const right = yield* documentFor({ id: "bow-text-2", text: text2 })
      const score = yield* similarity.bowCosine(
        BagOfWords.make({ bow: left.tokens.pipe(Chunk.toReadonlyArray, tokenBagOfWords), documentId: left.id }),
        BagOfWords.make({ bow: right.tokens.pipe(Chunk.toReadonlyArray, tokenBagOfWords), documentId: right.id })
      )
      return { method: "BowCosine", score: score.score }
    },
    observeTool({ operation: "similarity.bow_cosine", toolName: "BowCosineSimilarity" })
  )

  const ChunkBySentences = Effect.fn("WinkNlpToolkit.ChunkBySentences")(
    function* ({
      maxChunkChars,
      text
    }: ParametersOf<"ChunkBySentences">): Effect.fn.Return<SuccessOf<"ChunkBySentences">, unknown> {
      const document = yield* documentFor({ id: "sentence-chunks", text })
      const sentences = pipe(
        Chunk.toReadonlyArray(document.sentences),
        A.map((sentence) =>
          O.map(NonBlankTerm.decodeOption(sentence.text), (text) => ({ index: sentence.index, text }))
        ),
        A.getSomes
      )
      const chunks = chunkSentences({ maxChunkChars, sentences })
      return { chunkCount: A.length(chunks), chunks, originalSentenceCount: A.length(sentences) }
    },
    observeTool({ operation: "chunk.by_sentences", toolName: "ChunkBySentences" })
  )

  const CorpusStats = Effect.fn("WinkNlpToolkit.CorpusStats")(
    function* (params: ParametersOf<"CorpusStats">): Effect.fn.Return<SuccessOf<"CorpusStats">, unknown> {
      return yield* corpusManager.getStats(params)
    },
    observeTool({ operation: "corpus.stats", toolName: "CorpusStats" })
  )

  const CreateCorpus = Effect.fn("WinkNlpToolkit.CreateCorpus")(
    function* (params: ParametersOf<"CreateCorpus">): Effect.fn.Return<SuccessOf<"CreateCorpus">, unknown> {
      return yield* corpusManager.createCorpus(params)
    },
    observeTool({ operation: "corpus.create", toolName: "CreateCorpus" })
  )

  const DeleteCorpus = Effect.fn("WinkNlpToolkit.DeleteCorpus")(
    function* ({ corpusId }: ParametersOf<"DeleteCorpus">): Effect.fn.Return<SuccessOf<"DeleteCorpus">, unknown> {
      const deleted = yield* corpusManager.deleteCorpus(corpusId)
      return { corpusId, deleted }
    },
    observeTool({ operation: "corpus.delete", toolName: "DeleteCorpus" })
  )

  const DocumentStats = Effect.fn("WinkNlpToolkit.DocumentStats")(
    function* ({ text }: ParametersOf<"DocumentStats">): Effect.fn.Return<SuccessOf<"DocumentStats">, unknown> {
      const document = yield* documentFor({ id: "document-stats", text })
      const wordCount = document.tokens.pipe(Chunk.toReadonlyArray, A.filter(isWordLikeToken), A.length)
      return {
        avgSentenceLength: document.sentenceCount > 0 ? wordCount / document.sentenceCount : 0,
        charCount: Str.length(text),
        sentenceCount: document.sentenceCount,
        wordCount
      }
    },
    observeTool({ operation: "document.stats", toolName: "DocumentStats" })
  )

  const ExtractEntities = Effect.fn("WinkNlpToolkit.ExtractEntities")(
    function* ({
      includeCustom,
      text
    }: ParametersOf<"ExtractEntities">): Effect.fn.Return<SuccessOf<"ExtractEntities">, unknown> {
      const document = yield* documentFor({ id: "entities", text })
      const its = yield* engine.its
      const winkDocument = yield* engine.getWinkDoc(text)
      const tokens = Chunk.toReadonlyArray(document.tokens)
      const builtinEntities = mapEntityOutput({
        details: decodeEntityDetails(winkDocument.entities().out(its.detail)),
        source: EntitySource.Enum.builtin,
        spans: decodeEntitySpans(winkDocument.entities().out(its.span)),
        tokens
      })
      const wantsCustom = O.fromUndefinedOr(includeCustom)
      const customEntities =
        O.isSome(wantsCustom) && !wantsCustom.value
          ? A.empty<(typeof builtinEntities)[number]>()
          : mapEntityOutput({
              details: decodeEntityDetails(winkDocument.customEntities().out(its.detail)),
              source: EntitySource.Enum.custom,
              spans: decodeEntitySpans(winkDocument.customEntities().out(its.span)),
              tokens
            })
      const allEntities = pipe(
        builtinEntities,
        A.appendAll(customEntities),
        A.sortBy(
          ascendingNumber((entity: (typeof builtinEntities)[number]) => entity.span.start),
          ascendingNumber((entity: (typeof builtinEntities)[number]) => entity.span.end),
          ascendingNumber((entity: (typeof builtinEntities)[number]) => entity.startTokenIndex)
        )
      )
      return {
        allEntities,
        allEntityCount: A.length(allEntities),
        customEntities,
        customEntityCount: A.length(customEntities),
        customEntityTypes: sortStrings(A.map(customEntities, (entity) => entity.type)),
        entities: builtinEntities,
        entityCount: A.length(builtinEntities),
        entityTypes: sortStrings(A.map(builtinEntities, (entity) => entity.type))
      }
    },
    observeTool({ operation: "entities.extract", toolName: "ExtractEntities" })
  )

  const ExtractKeywords = Effect.fn("WinkNlpToolkit.ExtractKeywords")(
    function* ({
      text,
      topN
    }: ParametersOf<"ExtractKeywords">): Effect.fn.Return<SuccessOf<"ExtractKeywords">, unknown> {
      return yield* vectorizer.withFreshInstance(
        Effect.fnUntraced(function* (isolated): Effect.fn.Return<
          SuccessOf<"ExtractKeywords">,
          TokenizationError | VectorizerError
        > {
          const document = yield* documentFor({ id: "keywords", text })
          yield* isolated.learnDocument(document)
          const frequencies = yield* isolated.getDocumentTermFrequencies(0)
          return {
            keywords: pipe(
              frequencies,
              A.sortBy(
                descendingNumber((frequency: (typeof frequencies)[number]) => frequency.frequency),
                ascendingString((frequency: (typeof frequencies)[number]) => frequency.term)
              ),
              A.take(limitOf({ available: 10, requested: topN })),
              A.map((frequency) => ({ score: frequency.frequency, term: frequency.term }))
            )
          }
        })
      )
    },
    observeTool({ operation: "keywords.extract", toolName: "ExtractKeywords" })
  )

  const LearnCorpus = Effect.fn("WinkNlpToolkit.LearnCorpus")(
    function* (params: ParametersOf<"LearnCorpus">): Effect.fn.Return<SuccessOf<"LearnCorpus">, unknown> {
      const nowMs = yield* Clock.currentTimeMillis
      const documents = yield* Effect.forEach(
        params.documents,
        (document, index) => {
          const given = O.fromUndefinedOr(document.id)
          return documentFor({
            id: O.isSome(given) ? given.value : `${params.corpusId}-doc-${nowMs}-${index}`,
            text: document.text
          })
        },
        { concurrency: 1 }
      )
      return yield* corpusManager.learnDocuments(Struct.assign(params, { documents }))
    },
    observeTool({ operation: "corpus.learn", toolName: "LearnCorpus" })
  )

  const LearnCustomEntities = Effect.fn("WinkNlpToolkit.LearnCustomEntities")(
    function* ({
      entities,
      groupName,
      mode
    }: ParametersOf<"LearnCustomEntities">): Effect.fn.Return<SuccessOf<"LearnCustomEntities">, unknown> {
      yield* PatternStrings.decodeEffect(A.flatMap(entities, (entity) => entity.patterns))
      const givenGroup = O.fromUndefinedOr(groupName)
      const givenMode = O.fromUndefinedOr(mode)
      const resolvedMode = O.isSome(givenMode) ? givenMode.value : LearnMode.Enum.append
      const incoming = WinkEngineCustomEntities.make({
        name: EntityGroupName.make(O.isSome(givenGroup) ? givenGroup.value : "custom-entities"),
        patterns: A.map(entities, (entity) =>
          CustomEntityExample.make({
            mark: O.fromUndefinedOr(entity.mark),
            name: entity.name,
            patterns: entity.patterns
          })
        )
      })
      const currentCustomEntities = yield* engine.getCurrentCustomEntities
      const nextEntities = LearnMode.match(resolvedMode, {
        append: () =>
          O.match(currentCustomEntities, {
            onNone: () => incoming,
            onSome: (existing) => existing.merge({ name: incoming.name, other: incoming })
          }),
        replace: () => incoming
      })
      yield* engine.learnCustomEntities(nextEntities)
      return {
        entityNames: sortStrings(A.map(nextEntities.toArray(), (entity) => entity.name)),
        groupName: nextEntities.name,
        learnedEntityCount: incoming.size(),
        mode: resolvedMode,
        totalEntityCount: nextEntities.size()
      }
    },
    observeTool({ operation: "entities.learn_custom", toolName: "LearnCustomEntities" })
  )

  const NGrams = Effect.fn("WinkNlpToolkit.NGrams")(
    function* ({ mode, size, text, topN }: ParametersOf<"NGrams">): Effect.fn.Return<SuccessOf<"NGrams">, unknown> {
      const givenMode = O.fromUndefinedOr(mode)
      const resolvedMode = O.isSome(givenMode) ? givenMode.value : NGramMode.Enum.bag
      const result = yield* NGramMode.match(resolvedMode, {
        bag: () => utils.bagOfNGrams(text, size),
        edge: () => utils.edgeNGrams(text, size),
        set: () => utils.setOfNGrams(text, size)
      })
      const ngrams = pipe(
        rankedCounts(result.ngrams),
        A.take(limitOf({ available: result.uniqueNGrams, requested: topN }))
      )
      return {
        mode: resolvedMode,
        ngrams,
        size,
        totalNGrams: result.totalNGrams,
        uniqueNGrams: result.uniqueNGrams
      }
    },
    observeTool({ operation: "ngrams.extract", toolName: "NGrams" })
  )

  const Paragraphize = Effect.fn("WinkNlpToolkit.Paragraphize")(
    function* ({ text }: ParametersOf<"Paragraphize">): Effect.fn.Return<SuccessOf<"Paragraphize">, unknown> {
      const paragraphs = cleanTerms(Str.split(/\n\s*\n/)(text))
      return { count: A.length(paragraphs), paragraphs }
    },
    observeTool({ operation: "paragraphize", toolName: "Paragraphize" })
  )

  const PhoneticMatch = Effect.fn("WinkNlpToolkit.PhoneticMatch")(
    function* ({
      algorithm,
      minTokenLength,
      text1,
      text2
    }: ParametersOf<"PhoneticMatch">): Effect.fn.Return<SuccessOf<"PhoneticMatch">, unknown> {
      const givenAlgorithm = O.fromUndefinedOr(algorithm)
      const resolvedAlgorithm = O.isSome(givenAlgorithm) ? givenAlgorithm.value : AiPhoneticAlgorithm.Enum.soundex
      const minimumLength = limitOf({ available: 2, requested: minTokenLength })
      const encode = (tokens: ReadonlyArray<string>) =>
        AiPhoneticAlgorithm.match(resolvedAlgorithm, {
          soundex: () => utils.soundex(tokens),
          phonetize: () => utils.phonetize(tokens)
        })
      const toCandidateTokens = flow(
        A.filter<Token>(isWordLikeToken),
        A.map((token: Token) => NonBlankLowerTerm.decodeOption(normalizeTokenText(token))),
        A.getSomes,
        A.filter((token: string) => Str.length(token) >= minimumLength)
      )
      const leftTokens = yield* tokenization.tokenize(text1)
      const rightTokens = yield* tokenization.tokenize(text2)
      const leftCodes = yield* encode(toCandidateTokens(leftTokens))
      const rightCodes = yield* encode(toCandidateTokens(rightTokens))
      const sortedLeft = sortStrings(leftCodes)
      const sortedRight = sortStrings(rightCodes)
      return {
        algorithm: resolvedAlgorithm,
        leftCodes: sortedLeft,
        rightCodes: sortedRight,
        score: setJaccard({ left: sortedLeft, right: sortedRight }),
        sharedCodes: pipe(sortedLeft, A.intersection(sortedRight))
      }
    },
    observeTool({ operation: "phonetic.match", toolName: "PhoneticMatch" })
  )

  const QueryCorpus = Effect.fn("WinkNlpToolkit.QueryCorpus")(
    function* (params: ParametersOf<"QueryCorpus">): Effect.fn.Return<SuccessOf<"QueryCorpus">, unknown> {
      return yield* corpusManager.query(params)
    },
    observeTool({ operation: "corpus.query", toolName: "QueryCorpus" })
  )

  const RankByRelevance = Effect.fn("WinkNlpToolkit.RankByRelevance")(
    function* ({
      query,
      texts,
      topN
    }: ParametersOf<"RankByRelevance">): Effect.fn.Return<SuccessOf<"RankByRelevance">, unknown> {
      if (A.isReadonlyArrayEmpty(texts)) {
        return { ranked: A.empty(), returned: 0, totalTexts: 0 }
      }
      return yield* vectorizer.withFreshInstance(
        Effect.fnUntraced(function* (isolated): Effect.fn.Return<
          SuccessOf<"RankByRelevance">,
          SimilarityError | TokenizationError | VectorizerError
        > {
          const documents = yield* Effect.forEach(texts, (text, index) => documentFor({ id: `rank-${index}`, text }), {
            concurrency: 1
          })
          yield* Effect.forEach(documents, isolated.learnDocument, { concurrency: 1, discard: true })
          const queryDocument = yield* documentFor({ id: "rank-query", text: query })
          const queryVector = yield* isolated.vectorizeDocument(queryDocument)
          const scores = yield* Effect.forEach(
            documents,
            (document, index) =>
              isolated.vectorizeDocument(document).pipe(
                Effect.flatMap((candidateVector) => similarity.vectorCosine(queryVector, candidateVector)),
                Effect.map((score) => ({ index, score: score.score }))
              ),
            { concurrency: 1 }
          )
          const ranked = pipe(
            scores,
            A.sortBy(
              descendingNumber((entry: { readonly index: number; readonly score: number }) => entry.score),
              ascendingNumber((entry: { readonly index: number; readonly score: number }) => entry.index)
            ),
            A.take(limitOf({ available: A.length(texts), requested: topN }))
          )
          return { ranked, returned: A.length(ranked), totalTexts: A.length(texts) }
        })
      )
    },
    observeTool({ operation: "relevance.rank", toolName: "RankByRelevance" })
  )

  const RemoveStopWords = Effect.fn("WinkNlpToolkit.RemoveStopWords")(
    function* ({ text }: ParametersOf<"RemoveStopWords">): Effect.fn.Return<SuccessOf<"RemoveStopWords">, unknown> {
      const document = yield* documentFor({ id: "remove-stop-words", text })
      const wordLike = document.tokens.pipe(Chunk.toReadonlyArray, A.filter(isWordLikeToken))
      const tokens = pipe(
        wordLike,
        A.filter((token) => !isStopWordToken(token)),
        A.map((token) => token.text)
      )
      return { count: A.length(tokens), removedCount: A.length(wordLike) - A.length(tokens), tokens }
    },
    observeTool({ operation: "remove_stop_words", toolName: "RemoveStopWords" })
  )

  const Sentences = Effect.fn("WinkNlpToolkit.Sentences")(
    function* ({ text }: ParametersOf<"Sentences">): Effect.fn.Return<SuccessOf<"Sentences">, unknown> {
      const document = yield* documentFor({ id: "sentences", text })
      const sentences = document.sentences.pipe(
        Chunk.toReadonlyArray,
        A.map((sentence) => {
          const tokens = Chunk.toReadonlyArray(sentence.tokens)
          return O.map(O.all([A.head(tokens), A.last(tokens)]), ([first, last]) => ({
            index: sentence.index,
            span: Position.make({ end: last.span.end, start: first.span.start, unit: "Utf16CodeUnit" }),
            text: sentence.text,
            tokenCount: A.length(tokens)
          }))
        }),
        A.getSomes
      )
      return { sentenceCount: A.length(sentences), sentences }
    },
    observeTool({ operation: "sentences.extract", toolName: "Sentences" })
  )

  const Stem = Effect.fn("WinkNlpToolkit.Stem")(
    function* ({ text }: ParametersOf<"Stem">): Effect.fn.Return<SuccessOf<"Stem">, unknown> {
      const document = yield* documentFor({ id: "stem", text })
      const stems = pipe(
        Chunk.toReadonlyArray(document.tokens),
        A.filter(isWordLikeToken),
        A.map((token) => textOf(token.stem)),
        A.filter(Str.isNonEmpty)
      )
      return { count: A.length(stems), stems }
    },
    observeTool({ operation: "stem", toolName: "Stem" })
  )

  const TextSimilarity = Effect.fn("WinkNlpToolkit.TextSimilarity")(
    function* ({
      text1,
      text2
    }: ParametersOf<"TextSimilarity">): Effect.fn.Return<SuccessOf<"TextSimilarity">, unknown> {
      return yield* vectorizer.withFreshInstance(
        Effect.fnUntraced(function* (isolated): Effect.fn.Return<
          SuccessOf<"TextSimilarity">,
          SimilarityError | TokenizationError | VectorizerError
        > {
          const left = yield* documentFor({ id: "text-similarity-1", text: text1 })
          const right = yield* documentFor({ id: "text-similarity-2", text: text2 })
          yield* isolated.learnDocument(left)
          yield* isolated.learnDocument(right)
          const leftVector = yield* isolated.vectorizeDocument(left)
          const rightVector = yield* isolated.vectorizeDocument(right)
          const score = yield* similarity.vectorCosine(leftVector, rightVector)
          return { method: "VectorCosine", score: score.score }
        })
      )
    },
    observeTool({ operation: "similarity.vector_cosine", toolName: "TextSimilarity" })
  )

  const Tokenize = Effect.fn("WinkNlpToolkit.Tokenize")(
    function* ({ text }: ParametersOf<"Tokenize">): Effect.fn.Return<SuccessOf<"Tokenize">, unknown> {
      const tokens = yield* tokenization.tokenize(text)
      return { tokenCount: A.length(tokens), tokens: A.map(tokens, tokenToAi) }
    },
    observeTool({ operation: "tokenize", toolName: "Tokenize" })
  )

  const TransformText = Effect.fn("WinkNlpToolkit.TransformText")(
    function* ({
      operations,
      text
    }: ParametersOf<"TransformText">): Effect.fn.Return<SuccessOf<"TransformText">, unknown> {
      const transformed = yield* Effect.reduce(
        operations,
        () => ({ operationsApplied: A.empty<string>(), result: text }),
        (state, operation) =>
          applyTransform({ operation, text: state.result }).pipe(
            Effect.map((result) => ({ operationsApplied: A.append(state.operationsApplied, operation), result }))
          )
      )
      return { operationsApplied: transformed.operationsApplied, result: transformed.result }
    },
    observeTool({ operation: "text.transform", toolName: "TransformText" })
  )

  const TverskySimilarity = Effect.fn("WinkNlpToolkit.TverskySimilarity")(
    function* ({
      alpha,
      beta,
      text1,
      text2
    }: ParametersOf<"TverskySimilarity">): Effect.fn.Return<SuccessOf<"TverskySimilarity">, unknown> {
      const leftTokens = yield* tokenization.tokenize(text1)
      const rightTokens = yield* tokenization.tokenize(text2)
      const params = TverskyParams.make({ alpha, beta })
      const score = yield* similarity.setTversky(
        DocumentTermSet.make({ documentId: DocumentId.make("tversky-left"), terms: uniqueNormalizedTerms(leftTokens) }),
        DocumentTermSet.make({
          documentId: DocumentId.make("tversky-right"),
          terms: uniqueNormalizedTerms(rightTokens)
        }),
        params
      )
      return { alpha: params.alpha, beta: params.beta, method: "SetTversky", score: score.score }
    },
    observeTool({ operation: "similarity.tversky", toolName: "TverskySimilarity" })
  )

  const WordCount = Effect.fn("WinkNlpToolkit.WordCount")(
    function* ({ text }: ParametersOf<"WordCount">): Effect.fn.Return<SuccessOf<"WordCount">, unknown> {
      const document = yield* documentFor({ id: "word-count", text })
      return {
        characterCount: Str.length(text),
        wordCount: document.tokens.pipe(Chunk.toReadonlyArray, A.filter(isWordLikeToken), A.length)
      }
    },
    observeTool({ operation: "word_count", toolName: "WordCount" })
  )

  return {
    Analyze,
    BagOfWords: BagOfWordsHandler,
    BowCosineSimilarity,
    ChunkBySentences,
    CorpusStats,
    CreateCorpus,
    DeleteCorpus,
    DocumentStats,
    ExtractEntities,
    ExtractKeywords,
    LearnCorpus,
    LearnCustomEntities,
    NGrams,
    Paragraphize,
    PhoneticMatch,
    QueryCorpus,
    RankByRelevance,
    RemoveStopWords,
    Sentences,
    Stem,
    TextSimilarity,
    Tokenize,
    TransformText,
    TverskySimilarity,
    WordCount
  }
})

/**
 * The handlers of every `NlpToolkit` tool, over the wink driver's whole bundle on one shared engine.
 *
 * **Details**
 *
 * A handler's failure is returned to the caller as an `AiToolError` naming the tool, the driver operation and, for a
 * failure {@link WinkToolFailure} holds, the failure's kind as its reason.
 *
 * **Example** (Counting words through the toolkit)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as Stream from "effect/Stream"
 * import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
 * import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"
 *
 * const work = Effect.gen(function* () {
 *   const toolkit = yield* NlpToolkit
 *   const stream = yield* toolkit.handle("WordCount", { text: "Hello brave new world." })
 *   return yield* Stream.runCollect(stream)
 * })
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkNlpToolkitLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category layers
 */
export const WinkNlpToolkitLive: Layer.Layer<Tool.HandlersFor<NlpTools>, WinkNlpToolkitLiveError> = NlpToolkit.toLayer(
  makeToolkitHandlers
).pipe(Layer.provide(WinkLayerAllLive))
