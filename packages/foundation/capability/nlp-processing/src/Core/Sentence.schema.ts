/**
 * The sentence: a run of tokens with its own text, its place among the document's sentences and optional scores.
 *
 * **Details**
 *
 * A sentence's `start` and `end` are the document-wide indexes of its first and last tokens, so a range lookup on a
 * sentence takes document token indexes, not positions inside the sentence.
 *
 * @packageDocumentation
 */

import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"
import { Token, TokenIndex } from "./Token.ts"

/**
 * Non-negative ordered index for an NLP sentence.
 *
 * **Example** (Making a sentence index)
 *
 * ```ts
 * import { SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
 *
 * SentenceIndex.make(1) // => 1
 * ```
 *
 * @see {@link SentenceIndex.Encoded} for the sentence index supplied as a number
 * @category models
 */
export const SentenceIndex = S.Natural.pipe(
  S.brand("SentenceIndex"),
  $I.annotate("SentenceIndex", {
    description: "Non-negative ordered index for an NLP sentence."
  })
)

export type SentenceIndex = typeof SentenceIndex.Type

export declare namespace SentenceIndex {
  /**
   * Encoded representation of {@link SentenceIndex}.
   *
   * @see {@link SentenceIndex} for the schema that checks the sentence index supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Makes a sentence index from a non-negative integer, failing on any other number.
 *
 * **Example** (Building a sentence index)
 *
 * ```ts
 * import { sentenceIndex } from "@beep/nlp-processing/Core/Sentence"
 *
 * sentenceIndex(2) // => 2
 * ```
 *
 * @category constructors
 */
export const sentenceIndex = (value: number): SentenceIndex => SentenceIndex.make(value)

/**
 * Immutable NLP sentence with token offsets and optional scoring metadata.
 *
 * **Example** (Making a sentence)
 *
 * ```ts
 * import * as Chunk from "effect/Chunk"
 * import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
 * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const token = Token.make({
 *   index: TokenIndex.make(0),
 *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
 *   tags: [],
 *   text: "Ada"
 * })
 * const sentence = Sentence.make({
 *   end: TokenIndex.make(0),
 *   index: SentenceIndex.make(0),
 *   start: TokenIndex.make(0),
 *   text: "Ada",
 *   tokens: Chunk.of(token)
 * })
 * sentence.tokenCount // => 1
 * ```
 *
 * @see {@link Sentence.Encoded} for fields such as `text` and `index`
 * @category models
 */
export class Sentence extends S.Class<Sentence, { readonly brand: unique symbol }>($I.id("Sentence"))(
  {
    text: S.String.pipe(S.annotateKey({ description: "The sentence's text." })),
    index: SentenceIndex.pipe(S.annotateKey({ description: "The sentence's place among the document's sentences." })),
    tokens: S.Chunk(Token).pipe(S.annotateKey({ description: "The sentence's tokens, in order." })),
    start: TokenIndex.pipe(S.annotateKey({ description: "The document-wide index of the sentence's first token." })),
    end: TokenIndex.pipe(S.annotateKey({ description: "The document-wide index of the sentence's last token." })),
    sentiment: S.Finite.pipe(
      S.annotateKey({ description: "The sentence's sentiment score, when the backend supplies one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    importance: S.Finite.pipe(
      S.annotateKey({ description: "The sentence's importance score, when the backend supplies one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    negationFlag: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the sentence is negated, when the backend says." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    markedUpText: S.String.pipe(
      S.annotateKey({ description: "The sentence's text with the backend's markup, when it supplies one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Immutable NLP sentence with token offsets and optional scoring metadata."
  }
) {
  /**
   * Decodes a sentence from its wire form, failing with the schema's error on a form it refuses.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(Sentence)

  /**
   * Encodes a sentence to its wire form, failing with the schema's error on a value it refuses.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(Sentence)

  /**
   * Encodes a value of unknown type as a sentence, failing with the schema's error when it is not one.
   *
   * @category converting
   */
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(Sentence)

  /**
   * The number of UTF-16 code units in the sentence's text.
   *
   * @category getters
   */
  get characterCount(): number {
    return Str.length(this.text)
  }

  /**
   * How many tokens the sentence holds.
   *
   * @category getters
   */
  get tokenCount(): number {
    return Chunk.size(this.tokens)
  }

  /**
   * Whether the sentence carries a sentiment score.
   *
   * @category getters
   */
  get hasSentiment(): boolean {
    return O.isSome(this.sentiment)
  }

  /**
   * The sentence's tokens whose document-wide index lies between two indexes, both included.
   *
   * @category getters
   */
  static readonly getTokensInRange: {
    /**
     * Data-last: the range first, giving a function over sentences.
     *
     * **Example** (Taking a token range in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(4),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 20, end: 23 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * const sentence = Sentence.make({
     *   end: TokenIndex.make(4),
     *   index: SentenceIndex.make(1),
     *   start: TokenIndex.make(4),
     *   text: "Ada",
     *   tokens: Chunk.of(token)
     * })
     * Chunk.size(pipe(sentence, Sentence.getTokensInRange(4, { end: 4 }))) // => 1
     * ```
     */
    (startIdx: number, options: { readonly end: number }): (sentence: Sentence) => Chunk.Chunk<Token>
    /**
     * Data-first: the sentence and the range in one call.
     *
     * **Example** (Taking a token range)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(4),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 20, end: 23 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * const sentence = Sentence.make({
     *   end: TokenIndex.make(4),
     *   index: SentenceIndex.make(1),
     *   start: TokenIndex.make(4),
     *   text: "Ada",
     *   tokens: Chunk.of(token)
     * })
     * Chunk.size(Sentence.getTokensInRange(sentence, 0, { end: 3 })) // => 0
     * ```
     */
    (sentence: Sentence, startIdx: number, options: { readonly end: number }): Chunk.Chunk<Token>
  } = dual(3, (sentence: Sentence, startIdx: number, options: { readonly end: number }): Chunk.Chunk<Token> =>
    Chunk.filter(sentence.tokens, (token) => token.index >= startIdx && token.index <= options.end)
  )

  /**
   * The sentence's token at a position inside the sentence, counted from zero.
   *
   * @category getters
   */
  static readonly getToken: {
    /**
     * Data-last: the position first, giving a function over sentences.
     *
     * **Example** (Reading a token in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(4),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 20, end: 23 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * const sentence = Sentence.make({
     *   end: TokenIndex.make(4),
     *   index: SentenceIndex.make(1),
     *   start: TokenIndex.make(4),
     *   text: "Ada",
     *   tokens: Chunk.of(token)
     * })
     * pipe(sentence, Sentence.getToken(0))._tag // => "Some"
     * ```
     */
    (index: number): (sentence: Sentence) => O.Option<Token>
    /**
     * Data-first: the sentence and the position in one call.
     *
     * **Example** (Reading a token)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(4),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 20, end: 23 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * const sentence = Sentence.make({
     *   end: TokenIndex.make(4),
     *   index: SentenceIndex.make(1),
     *   start: TokenIndex.make(4),
     *   text: "Ada",
     *   tokens: Chunk.of(token)
     * })
     * Sentence.getToken(sentence, 1)._tag // => "None"
     * ```
     */
    (sentence: Sentence, index: number): O.Option<Token>
  } = dual(2, (sentence: Sentence, index: number): O.Option<Token> => Chunk.get(sentence.tokens, index))
}

export declare namespace Sentence {
  /**
   * Encoded representation of {@link Sentence}.
   *
   * @see {@link Sentence} for the schema that checks fields such as `text` and `index`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly index: number
    readonly tokens: Chunk.Chunk<Token.Encoded>
    readonly start: number
    readonly end: number
    readonly sentiment?: number
    readonly importance?: number
    readonly negationFlag?: boolean
    readonly markedUpText?: string
  }
}
