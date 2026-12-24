/**
 * The token: one word, number or mark of a text, with its place in the text and what an NLP backend learned about it.
 *
 * **Details**
 *
 * A token's span is a `Position` counted in UTF-16 code units. Every lexical annotation (part of speech, lemma,
 * stem, shape and the flags) is optional, because not every backend supplies it, and an absent one is left out of the
 * encoded form.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Position } from "@beep/text/OffsetUnit"

import { $I } from "../internal/identity.ts"

/**
 * Non-negative ordered index for an NLP token.
 *
 * **Example** (Making a token index)
 *
 * ```ts
 * import { TokenIndex } from "@beep/nlp-processing/Core/Token"
 *
 * TokenIndex.make(3) // => 3
 * ```
 *
 * @see {@link TokenIndex.Encoded} for the token index supplied as a number
 * @category models
 */
export const TokenIndex = S.Natural.pipe(
  S.brand("TokenIndex"),
  $I.annotate("TokenIndex", {
    description: "Non-negative ordered index for an NLP token."
  })
)

export type TokenIndex = typeof TokenIndex.Type

export declare namespace TokenIndex {
  /**
   * Encoded representation of {@link TokenIndex}.
   *
   * @see {@link TokenIndex} for the schema that checks the token index supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Whether a value is a token index.
 *
 * **Example** (Checking a token index)
 *
 * ```ts
 * import { isTokenIndex } from "@beep/nlp-processing/Core/Token"
 *
 * isTokenIndex(2) // => true
 * isTokenIndex(-1) // => false
 * ```
 *
 * @category predicates
 */
export const isTokenIndex: (u: unknown) => u is TokenIndex = S.is(TokenIndex)

/**
 * Makes a token index from a non-negative integer, failing on any other number.
 *
 * **Example** (Building a token index)
 *
 * ```ts
 * import { tokenIndex } from "@beep/nlp-processing/Core/Token"
 *
 * tokenIndex(4) // => 4
 * ```
 *
 * @category constructors
 */
export const tokenIndex = (value: number): TokenIndex => TokenIndex.make(value)

const optionalString = (description: string) =>
  S.String.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))

const optionalBoolean = (description: string) =>
  S.Boolean.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))

/**
 * Immutable NLP token with lexical annotations, offsets, and optional wink metadata.
 *
 * **Example** (Making a token)
 *
 * ```ts
 * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const token = Token.make({
 *   index: TokenIndex.make(0),
 *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
 *   tags: [],
 *   text: "Ada"
 * })
 * token.length // => 3
 * ```
 *
 * @see {@link Token.Encoded} for fields such as `text` and `index`
 * @category models
 */
export class Token extends S.Class<Token, { readonly brand: unique symbol }>($I.id("Token"))(
  {
    text: S.String.pipe(S.annotateKey({ description: "The token's text as it appears in the source." })),
    index: TokenIndex.pipe(S.annotateKey({ description: "The token's place among the document's tokens." })),
    span: Position.pipe(S.annotateKey({ description: "Where the token sits in the source text." })),
    pos: optionalString("The token's part-of-speech tag, when the backend supplies one."),
    lemma: optionalString("The token's dictionary form, when the backend supplies one."),
    stem: optionalString("The token's stem, when the backend supplies one."),
    normal: optionalString("The token's normalised form, when the backend supplies one."),
    shape: optionalString("The token's shape (X for upper case, x for lower case, d for a digit)."),
    prefix: optionalString("The token's leading characters, when the backend supplies them."),
    suffix: optionalString("The token's trailing characters, when the backend supplies them."),
    case: optionalString("The token's letter case, when the backend supplies it."),
    uniqueId: S.Finite.pipe(
      S.annotateKey({ description: "The backend's identifier for the token's word, when it supplies one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    abbrevFlag: optionalBoolean("Whether the token is an abbreviation."),
    contractionFlag: optionalBoolean("Whether the token is part of a contraction."),
    stopWordFlag: optionalBoolean("Whether the token is a stop word."),
    negationFlag: optionalBoolean("Whether the token falls in a negated span."),
    precedingSpaces: optionalString("The whitespace before the token, when the backend supplies it."),
    tags: S.Array(S.String).pipe(S.annotateKey({ description: "Free-form tags the backend gave the token." }))
  },
  {
    description: "Immutable NLP token with lexical annotations, offsets, and optional wink metadata."
  }
) {
  /**
   * Decodes a token from its wire form, failing with the schema's error on a form it refuses.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(Token)

  /**
   * Encodes a token to its wire form, failing with the schema's error on a value it refuses.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(Token)

  /**
   * Encodes a value of unknown type as a token, failing with the schema's error when it is not one.
   *
   * @category converting
   */
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(Token)

  /**
   * The number of UTF-16 code units the token spans.
   *
   * @category getters
   */
  get length(): number {
    return this.span.end - this.span.start
  }

  /**
   * Whether a character offset falls inside the token's span.
   *
   * @category predicates
   */
  static readonly containsPosition: {
    /**
     * Data-last: the offset first, giving a predicate over tokens.
     *
     * **Example** (Checking an offset in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * pipe(token, Token.containsPosition(2)) // => true
     * ```
     */
    (pos: number): (token: Token) => boolean
    /**
     * Data-first: the token and the offset in one call.
     *
     * **Example** (Checking an offset)
     *
     * ```ts
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * Token.containsPosition(token, 3) // => false
     * ```
     */
    (token: Token, pos: number): boolean
  } = dual(2, (token: Token, pos: number): boolean => pos >= token.span.start && pos < token.span.end)

  /**
   * Whether the token's shape holds no letter and no digit; a token without a shape is not punctuation.
   *
   * @category predicates
   */
  static readonly isPunctuation = (token: Token): boolean => O.exists(token.shape, (shape) => !/[Xxd]/.test(shape))

  /**
   * Whether the token's shape holds a letter; a token without a shape counts as a word.
   *
   * @category predicates
   */
  static readonly isWord = (token: Token): boolean =>
    O.match(token.shape, {
      onNone: () => true,
      onSome: (shape) => /[Xx]/.test(shape)
    })

  /**
   * Whether the backend flagged the token as a stop word.
   *
   * @category predicates
   */
  static readonly isStopWord = (token: Token): boolean => O.exists(token.stopWordFlag, identity)

  /**
   * Replaces a token's text.
   *
   * @category combinators
   */
  static readonly withText: {
    /**
     * Data-last: the new text first, giving a function over tokens.
     *
     * **Example** (Replacing a token's text in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * pipe(token, Token.withText("Bob")).text // => "Bob"
     * ```
     */
    (text: string): (token: Token) => Token
    /**
     * Data-first: the token and the new value in one call.
     *
     * **Example** (Replacing a token's text)
     *
     * ```ts
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * Token.withText(token, "Bob").text // => "Bob"
     * ```
     */
    (token: Token, text: string): Token
  } = dual(2, (token: Token, text: string): Token => Token.make(Struct.assign(token, { text })))

  /**
   * Sets the token's part-of-speech tag.
   *
   * @category combinators
   */
  static readonly withPos: {
    /**
     * Data-last: the tag first, giving a function over tokens.
     *
     * **Example** (Tagging a token in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * pipe(token, Token.withPos("PROPN")).pos // => O.some("PROPN")
     * ```
     */
    (pos: string): (token: Token) => Token
    /**
     * Data-first: the token and the new value in one call.
     *
     * **Example** (Tagging a token)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * Token.withPos(token, "PROPN").pos // => O.some("PROPN")
     * ```
     */
    (token: Token, pos: string): Token
  } = dual(2, (token: Token, pos: string): Token => Token.make(Struct.assign(token, { pos: O.some(pos) })))

  /**
   * Sets the token's lemma.
   *
   * @category combinators
   */
  static readonly withLemma: {
    /**
     * Data-last: the lemma first, giving a function over tokens.
     *
     * **Example** (Setting a lemma in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * pipe(token, Token.withLemma("ada")).lemma // => O.some("ada")
     * ```
     */
    (lemma: string): (token: Token) => Token
    /**
     * Data-first: the token and the new value in one call.
     *
     * **Example** (Setting a lemma)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * Token.withLemma(token, "ada").lemma // => O.some("ada")
     * ```
     */
    (token: Token, lemma: string): Token
  } = dual(2, (token: Token, lemma: string): Token => Token.make(Struct.assign(token, { lemma: O.some(lemma) })))

  /**
   * Sets whether the token is a stop word.
   *
   * @category combinators
   */
  static readonly withStopWordFlag: {
    /**
     * Data-last: the flag first, giving a function over tokens.
     *
     * **Example** (Flagging a stop word in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * pipe(token, Token.withStopWordFlag(true)).stopWordFlag // => O.some(true)
     * ```
     */
    (flag: boolean): (token: Token) => Token
    /**
     * Data-first: the token and the new value in one call.
     *
     * **Example** (Flagging a stop word)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
     * import { Position } from "@beep/text/OffsetUnit"
     *
     * const token = Token.make({
     *   index: TokenIndex.make(0),
     *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 3 }),
     *   tags: [],
     *   text: "Ada"
     * })
     * Token.withStopWordFlag(token, true).stopWordFlag // => O.some(true)
     * ```
     */
    (token: Token, flag: boolean): Token
  } = dual(2, (token: Token, flag: boolean): Token => Token.make(Struct.assign(token, { stopWordFlag: O.some(flag) })))
}

export declare namespace Token {
  /**
   * Encoded representation of {@link Token}.
   *
   * @see {@link Token} for the schema that checks fields such as `text` and `index`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly index: number
    readonly span: Position.Encoded
    readonly pos?: string
    readonly lemma?: string
    readonly stem?: string
    readonly normal?: string
    readonly shape?: string
    readonly prefix?: string
    readonly suffix?: string
    readonly case?: string
    readonly uniqueId?: number
    readonly abbrevFlag?: boolean
    readonly contractionFlag?: boolean
    readonly stopWordFlag?: boolean
    readonly negationFlag?: boolean
    readonly precedingSpaces?: string
    readonly tags: ReadonlyArray<string>
  }
}
