/**
 * The `Tokenization` service of `@beep/nlp-processing`, answered by the live wink engine: tokens with their source
 * offsets, sentences with their token spans, and documents.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ItemSentence, ItemToken, ItsHelpers, Document as WinkDocument } from "wink-nlp"

import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
import type { TokenizationShape } from "@beep/nlp-processing/Core/Tokenization"
import { Tokenization, TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
import { Position } from "@beep/text/OffsetUnit"

import type { WinkEngineError, WinkTokenizationError } from "./Wink.errors.ts"
import { WinkEngine, WinkEngineLive } from "./Wink.service.ts"
import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { $I } from "./internal/identity.ts"
import { itemsOf } from "./internal/items.ts"

/**
 * Failure raised when wink sentence spans cannot be derived from token positions.
 *
 * @see {@link SentenceSpanFailure.Encoded} for fields such as `_tag` and `reason`
 * @category models
 */
export class SentenceSpanFailure extends S.Opaque<SentenceSpanFailure, { readonly brand: unique symbol }>()(
  S.TaggedStruct("SentenceSpanFailure", {
    reason: S.String.pipe(S.annotateKey({ description: "Why the sentence's token span could not be derived." })),
    sentenceIndex: SentenceIndex.pipe(S.annotateKey({ description: "The place of the sentence in the document." })),
    sentenceText: S.String.pipe(S.annotateKey({ description: "The sentence's text." }))
  }).pipe(
    $I.annotate("SentenceSpanFailure", {
      description: "Failure raised when wink sentence spans cannot be derived from token positions."
    })
  )
) {}

export declare namespace SentenceSpanFailure {
  /**
   * Encoded representation of {@link SentenceSpanFailure}.
   *
   * @see {@link SentenceSpanFailure} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SentenceSpanFailure"
    readonly reason: string
    readonly sentenceIndex: number
    readonly sentenceText: string
  }
}

type TokenSpan = readonly [number, number]

const makeTokenizationError =
  (operation: string) =>
  (cause: unknown): TokenizationError =>
    TokenizationError.make({ cause, operation })

const observeTokenizer = (operation: string) => observeWinkWorkflow({ name: `tokenizer.${operation}` })

const spanOf = (value: unknown): O.Option<TokenSpan> =>
  A.isArray(value) ? O.all([O.filter(A.get(value, 0), P.isNumber), O.filter(A.get(value, 1), P.isNumber)]) : O.none()

const sequentialSpan = (input: {
  readonly sentence: ItemSentence
  readonly nextTokenStart: number
  readonly totalTokenCount: number
}): O.Option<TokenSpan> => {
  const sentenceTokenCount = input.sentence.tokens().length()
  const end = input.nextTokenStart + sentenceTokenCount - 1
  return sentenceTokenCount <= 0 || end >= input.totalTokenCount ? O.none() : O.some([input.nextTokenStart, end])
}

const resolveSentenceSpan = (input: {
  readonly sentence: ItemSentence
  readonly its: ItsHelpers
  readonly nextTokenStart: number
  readonly totalTokenCount: number
}): O.Option<TokenSpan> =>
  spanOf(input.sentence.out(input.its.span)).pipe(
    O.filter(
      ([start, end]) =>
        Num.between(start, { maximum: end, minimum: 0 }) &&
        Num.between(end, { maximum: input.totalTokenCount - 1, minimum: start })
    ),
    O.orElse(() => sequentialSpan(input))
  )

const outOf = (read: { readonly token: ItemToken; readonly its: unknown }): O.Option<unknown> =>
  Result.getSuccess(Result.try(() => Reflect.apply(read.token.out, read.token, [read.its])))

const stringOut = (read: { readonly token: ItemToken; readonly its: unknown }): O.Option<string> =>
  O.filter(outOf(read), P.isString)

const booleanOut = (read: { readonly token: ItemToken; readonly its: unknown }): O.Option<boolean> =>
  O.filter(outOf(read), P.isBoolean)

const numberOut = (read: { readonly token: ItemToken; readonly its: unknown }): O.Option<number> =>
  O.filter(outOf(read), P.isNumber)

const makeToken = (input: {
  readonly source: string
  readonly token: ItemToken
  readonly index: number
  readonly its: ItsHelpers
  readonly previousEnd: number
}): readonly [number, Token] => {
  const { its, previousEnd, source, token } = input
  const text = token.out()
  const precedingSpaces = O.filter(stringOut({ its: its.precedingSpaces, token }), Str.isNonEmpty)
  const spacesLength = O.match(precedingSpaces, { onNone: () => 0, onSome: Str.length })
  const located = pipe(source, Str.slice(previousEnd), Str.indexOf(text), O.map(Num.sum(previousEnd)))
  const start = O.isSome(located) ? located.value : previousEnd + spacesLength
  const end = start + Str.length(text)

  return [
    end,
    Token.make({
      abbrevFlag: booleanOut({ its: its.abbrevFlag, token }),
      case: stringOut({ its: its.case, token }),
      contractionFlag: booleanOut({ its: its.contractionFlag, token }),
      index: TokenIndex.make(input.index),
      lemma: stringOut({ its: its.lemma, token }),
      negationFlag: booleanOut({ its: its.negationFlag, token }),
      normal: stringOut({ its: its.normal, token }),
      pos: stringOut({ its: its.pos, token }),
      prefix: stringOut({ its: its.prefix, token }),
      precedingSpaces,
      shape: stringOut({ its: its.shape, token }),
      span: Position.make({ end, start, unit: "Utf16CodeUnit" }),
      stem: stringOut({ its: its.stem, token }),
      stopWordFlag: booleanOut({ its: its.stopWordFlag, token }),
      suffix: stringOut({ its: its.suffix, token }),
      tags: A.empty(),
      text,
      uniqueId: numberOut({ its: its.uniqueId, token })
    })
  ]
}

const collectTokens = (input: {
  readonly document: WinkDocument
  readonly its: ItsHelpers
  readonly source: string
}): Chunk.Chunk<Token> => {
  const [, tokens] = A.mapAccum(itemsOf<ItemToken>(input.document.tokens()), 0, (previousEnd, token, index) =>
    makeToken({ index, its: input.its, previousEnd, source: input.source, token })
  )
  return Chunk.fromIterable(tokens)
}

interface SentenceFold {
  /** The index of the first token the next sentence may start at. */
  readonly nextTokenStart: number
  /** The sentences read so far. */
  readonly sentences: ReadonlyArray<Sentence>
}

const spanFailure = (input: {
  readonly reason: string
  readonly sentence: ItemSentence
  readonly index: number
}): SentenceSpanFailure =>
  SentenceSpanFailure.make({
    reason: input.reason,
    sentenceIndex: SentenceIndex.make(input.index),
    sentenceText: input.sentence.out()
  })

const collectSentences = (input: {
  readonly document: WinkDocument
  readonly tokens: Chunk.Chunk<Token>
  readonly its: ItsHelpers
}): Effect.Effect<Chunk.Chunk<Sentence>, SentenceSpanFailure> => {
  const tokenArray = Chunk.toReadonlyArray(input.tokens)
  const initial: Result.Result<SentenceFold, SentenceSpanFailure> = Result.succeed({
    nextTokenStart: 0,
    sentences: A.empty()
  })
  const folded = A.reduce(itemsOf<ItemSentence>(input.document.sentences()), initial, (accumulated, sentence, index) =>
    Result.flatMap(accumulated, (fold): Result.Result<SentenceFold, SentenceSpanFailure> => {
      const resolved = resolveSentenceSpan({
        its: input.its,
        nextTokenStart: fold.nextTokenStart,
        sentence,
        totalTokenCount: tokenArray.length
      })
      if (O.isNone(resolved)) {
        return Result.fail(spanFailure({ index, reason: "Unable to derive a stable sentence token span.", sentence }))
      }
      const [safeStart, safeEnd] = resolved.value
      return A.match(pipe(tokenArray, A.drop(safeStart), A.take(safeEnd - safeStart + 1)), {
        onEmpty: () =>
          Result.fail(spanFailure({ index, reason: "Resolved sentence span produced no tokens.", sentence })),
        onNonEmpty: (sentenceTokens) =>
          Result.succeed({
            nextTokenStart: safeEnd + 1,
            sentences: A.append(
              fold.sentences,
              Sentence.make({
                end: A.lastNonEmpty(sentenceTokens).index,
                index: SentenceIndex.make(index),
                start: A.headNonEmpty(sentenceTokens).index,
                text: sentence.out(),
                tokens: Chunk.fromIterable(sentenceTokens)
              })
            )
          })
      })
    })
  )
  return Effect.fromResult(folded).pipe(Effect.map((fold) => Chunk.fromIterable(fold.sentences)))
}

const makeWinkTokenization = Effect.gen(function* () {
  const engine = yield* WinkEngine
  const documentIdCounterRef = yield* Ref.make(0)

  const allocateDocumentId = Effect.fnUntraced(function* (): Effect.fn.Return<DocumentId> {
    const counter = yield* Ref.updateAndGet(documentIdCounterRef, Num.increment)
    const nowMs = yield* Clock.currentTimeMillis
    return DocumentId.make(`doc-${nowMs}-${counter}`)
  })

  const document: TokenizationShape["document"] = Effect.fn("Wink.WinkTokenizer.document")(
    function* (
      text: string
    ): Effect.fn.Return<Document, WinkTokenizationError | WinkEngineError | SentenceSpanFailure> {
      const winkDocument = yield* engine.getWinkDoc(text)
      const its = yield* engine.its
      const tokens = collectTokens({ document: winkDocument, its, source: text })
      const sentences = yield* collectSentences({ document: winkDocument, its, tokens })
      const id = yield* allocateDocumentId()
      const sentiment = winkDocument.out(its.sentiment)
      return Document.make({
        id,
        sentences,
        sentiment: P.isNumber(sentiment) ? O.some(sentiment) : O.none(),
        text,
        tokens
      })
    },
    (effect) => effect.pipe(Effect.mapError(makeTokenizationError("document")), observeTokenizer("document"))
  )

  const sentences: TokenizationShape["sentences"] = Effect.fn("Wink.WinkTokenizer.sentences")(
    function* (
      text: string
    ): Effect.fn.Return<ReadonlyArray<Sentence>, WinkTokenizationError | WinkEngineError | SentenceSpanFailure> {
      const winkDocument = yield* engine.getWinkDoc(text)
      const its = yield* engine.its
      const tokens = collectTokens({ document: winkDocument, its, source: text })
      return yield* collectSentences({ document: winkDocument, its, tokens }).pipe(Effect.map(Chunk.toReadonlyArray))
    },
    (effect) => effect.pipe(Effect.mapError(makeTokenizationError("sentences")), observeTokenizer("sentences"))
  )

  const tokenCount: TokenizationShape["tokenCount"] = Effect.fn("Wink.WinkTokenizer.tokenCount")(
    function* (text: string): Effect.fn.Return<number, WinkTokenizationError> {
      return yield* engine.getWinkTokenCount(text)
    },
    (effect) => effect.pipe(Effect.mapError(makeTokenizationError("tokenCount")), observeTokenizer("token_count"))
  )

  const tokenize: TokenizationShape["tokenize"] = Effect.fn("Wink.WinkTokenizer.tokenize")(
    function* (text: string): Effect.fn.Return<ReadonlyArray<Token>, WinkTokenizationError | WinkEngineError> {
      const winkDocument = yield* engine.getWinkDoc(text)
      const its = yield* engine.its
      return Chunk.toReadonlyArray(collectTokens({ document: winkDocument, its, source: text }))
    },
    (effect) => effect.pipe(Effect.mapError(makeTokenizationError("tokenize")), observeTokenizer("tokenize"))
  )

  return Tokenization.of({ document, sentences, tokenCount, tokenize })
}).pipe(observeWinkWorkflow({ name: "tokenizer.make" }))

/**
 * The wink `Tokenization` layer; it needs the `WinkEngine` service.
 *
 * @category layers
 */
export const WinkTokenization = Layer.effect(Tokenization, makeWinkTokenization)

/**
 * The wink `Tokenization` layer with its own live engine.
 *
 * **Example** (Counting tokens)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { tokenCount } from "@beep/nlp-processing/Core/Tokenization"
 * import { WinkTokenizationLive } from "@beep/wink/WinkTokenization"
 *
 * const work = tokenCount("Ada wrote code.")
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkTokenizationLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category layers
 */
export const WinkTokenizationLive = WinkTokenization.pipe(Layer.provide(WinkEngineLive))
