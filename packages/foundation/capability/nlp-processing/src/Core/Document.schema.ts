/**
 * The document: a text, its tokens and its sentences, with lookups by position, by index and by character range.
 *
 * **Details**
 *
 * Token and sentence indexes are document-wide. Filtering a document's tokens rebuilds each sentence from the tokens
 * it keeps and drops a sentence that keeps none.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import type * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"
import type { SentenceIndex } from "./Sentence.schema.ts"
import { Sentence } from "./Sentence.schema.ts"
import type { TokenIndex } from "./Token.ts"
import { Token } from "./Token.ts"

/**
 * Stable identifier for an NLP document.
 *
 * **Example** (Making a document identifier)
 *
 * ```ts
 * import { DocumentId } from "@beep/nlp-processing/Core/Document"
 *
 * DocumentId.make("doc-1") // => "doc-1"
 * ```
 *
 * @see {@link DocumentId.Encoded} for the document id supplied as a string
 * @category models
 */
export const DocumentId = S.NonEmptyString.pipe(
  S.brand("DocumentId"),
  $I.annotate("DocumentId", {
    description: "Stable identifier for an NLP document."
  })
)

export type DocumentId = typeof DocumentId.Type

export declare namespace DocumentId {
  /**
   * Encoded representation of {@link DocumentId}.
   *
   * @see {@link DocumentId} for the schema that checks the document id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Non-negative ordered index for an NLP document.
 *
 * **Example** (Making a document index)
 *
 * ```ts
 * import { DocumentIndex } from "@beep/nlp-processing/Core/Document"
 *
 * DocumentIndex.make(0) // => 0
 * ```
 *
 * @see {@link DocumentIndex.Encoded} for the document index supplied as a number
 * @category models
 */
export const DocumentIndex = S.Natural.pipe(
  S.brand("DocumentIndex"),
  $I.annotate("DocumentIndex", {
    description: "Non-negative ordered index for an NLP document."
  })
)

export type DocumentIndex = typeof DocumentIndex.Type

export declare namespace DocumentIndex {
  /**
   * Encoded representation of {@link DocumentIndex}.
   *
   * @see {@link DocumentIndex} for the schema that checks the document index supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Makes a document index from a non-negative integer, failing on any other number.
 *
 * **Example** (Building a document index)
 *
 * ```ts
 * import { documentIndex } from "@beep/nlp-processing/Core/Document"
 *
 * documentIndex(3) // => 3
 * ```
 *
 * @category constructors
 */
export const documentIndex = (value: number): DocumentIndex => DocumentIndex.make(value)

const rebuildSentence =
  (sentence: Sentence) =>
  (sentenceTokens: A.NonEmptyReadonlyArray<Token>): Result.Result<Sentence> =>
    Result.succeed(
      Sentence.make({
        end: A.lastNonEmpty(sentenceTokens).index,
        importance: sentence.importance,
        index: sentence.index,
        markedUpText: sentence.markedUpText,
        negationFlag: sentence.negationFlag,
        sentiment: sentence.sentiment,
        start: A.headNonEmpty(sentenceTokens).index,
        text: sentence.text,
        tokens: Chunk.fromIterable(sentenceTokens)
      })
    )

const filterSentence =
  (predicate: (token: Token) => boolean) =>
  (sentence: Sentence): Result.Result<Sentence, void> =>
    pipe(
      Chunk.filter(sentence.tokens, predicate),
      Chunk.toReadonlyArray,
      A.match({
        onEmpty: () => Result.failVoid,
        onNonEmpty: rebuildSentence(sentence)
      })
    )

/**
 * Immutable NLP document with token and sentence structure.
 *
 * **Example** (Making a document)
 *
 * ```ts
 * import * as Chunk from "effect/Chunk"
 * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
 *
 * const document = Document.make({
 *   id: DocumentId.make("empty"),
 *   sentences: Chunk.empty(),
 *   text: "",
 *   tokens: Chunk.empty()
 * })
 * document.tokenCount // => 0
 * ```
 *
 * @see {@link Document.Encoded} for fields such as `id` and `text`
 * @category models
 */
export class Document extends S.Class<Document, { readonly brand: unique symbol }>($I.id("Document"))(
  {
    id: DocumentId.pipe(S.annotateKey({ description: "The document's identifier." })),
    text: S.String.pipe(S.annotateKey({ description: "The document's full text." })),
    tokens: S.Chunk(Token).pipe(S.annotateKey({ description: "The document's tokens, in order." })),
    sentences: S.Chunk(Sentence).pipe(S.annotateKey({ description: "The document's sentences, in order." })),
    sentiment: S.Finite.pipe(
      S.annotateKey({ description: "The document's sentiment score, when the backend supplies one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Immutable NLP document with token and sentence structure."
  }
) {
  /**
   * Decodes a document from its wire form, failing with the schema's error on a form it refuses.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(Document)

  /**
   * Encodes a document to its wire form, failing with the schema's error on a value it refuses.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(Document)

  /**
   * Encodes a value of unknown type as a document, failing with the schema's error when it is not one.
   *
   * @category converting
   */
  static readonly encodeUnknownEffect = S.encodeUnknownEffect(Document)

  /**
   * How many tokens the document holds.
   *
   * @category getters
   */
  get tokenCount(): number {
    return Chunk.size(this.tokens)
  }

  /**
   * The number of sentences in the document.
   *
   * @category getters
   */
  get sentenceCount(): number {
    return Chunk.size(this.sentences)
  }

  /**
   * The number of UTF-16 code units in the document's text.
   *
   * @category getters
   */
  get characterCount(): number {
    return Str.length(this.text)
  }

  /**
   * The document's tokens whose span overlaps a character range, start included and end excluded.
   *
   * @category getters
   */
  static readonly getTokensInRange: {
    /**
     * Data-last: the range first, giving a function over documents.
     *
     * **Example** (Taking a character range in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Chunk.size(pipe(document, Document.getTokensInRange(0, { end: 4 }))) // => 0
     * ```
     */
    (start: number, options: { readonly end: number }): (document: Document) => Chunk.Chunk<Token>
    /**
     * Data-first: the document and the range in one call.
     *
     * **Example** (Taking a character range)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Chunk.size(Document.getTokensInRange(document, 0, { end: 4 })) // => 0
     * ```
     */
    (document: Document, start: number, options: { readonly end: number }): Chunk.Chunk<Token>
  } = dual(3, (document: Document, start: number, options: { readonly end: number }): Chunk.Chunk<Token> =>
    Chunk.filter(document.tokens, (token) => token.span.start < options.end && token.span.end > start)
  )

  /**
   * The document's token at a position, counted from zero.
   *
   * @category getters
   */
  static readonly getToken: {
    /**
     * Data-last: the position first, giving a function over documents.
     *
     * **Example** (Reading a token in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * pipe(document, Document.getToken(0))._tag // => "None"
     * ```
     */
    (index: number): (document: Document) => O.Option<Token>
    /**
     * Data-first: the document and the position in one call.
     *
     * **Example** (Reading a token)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Document.getToken(document, 0)._tag // => "None"
     * ```
     */
    (document: Document, index: number): O.Option<Token>
  } = dual(2, (document: Document, index: number): O.Option<Token> => Chunk.get(document.tokens, index))

  /**
   * The document's token that carries a given token index.
   *
   * @category getters
   */
  static readonly getTokenByIndex: {
    /**
     * Data-last: the index first, giving a function over documents.
     *
     * **Example** (Finding a token by index in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { TokenIndex } from "@beep/nlp-processing/Core/Token"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * pipe(document, Document.getTokenByIndex(TokenIndex.make(0)))._tag // => "None"
     * ```
     */
    (index: TokenIndex): (document: Document) => O.Option<Token>
    /**
     * Data-first: the document and the index in one call.
     *
     * **Example** (Finding a token by index)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { TokenIndex } from "@beep/nlp-processing/Core/Token"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Document.getTokenByIndex(document, TokenIndex.make(0))._tag // => "None"
     * ```
     */
    (document: Document, index: TokenIndex): O.Option<Token>
  } = dual(2, (document: Document, index: TokenIndex): O.Option<Token> =>
    document.tokens.pipe(Chunk.findFirst((token) => token.index === index))
  )

  /**
   * The document's sentence at a position, counted from zero.
   *
   * @category getters
   */
  static readonly getSentence: {
    /**
     * Data-last: the position first, giving a function over documents.
     *
     * **Example** (Reading a sentence in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * pipe(document, Document.getSentence(0))._tag // => "None"
     * ```
     */
    (index: number): (document: Document) => O.Option<Sentence>
    /**
     * Data-first: the document and the position in one call.
     *
     * **Example** (Reading a sentence)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Document.getSentence(document, 0)._tag // => "None"
     * ```
     */
    (document: Document, index: number): O.Option<Sentence>
  } = dual(2, (document: Document, index: number): O.Option<Sentence> => Chunk.get(document.sentences, index))

  /**
   * The document's sentence that carries a given sentence index.
   *
   * @category getters
   */
  static readonly getSentenceByIndex: {
    /**
     * Data-last: the index first, giving a function over documents.
     *
     * **Example** (Finding a sentence by index in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * pipe(document, Document.getSentenceByIndex(SentenceIndex.make(0)))._tag // => "None"
     * ```
     */
    (index: SentenceIndex): (document: Document) => O.Option<Sentence>
    /**
     * Data-first: the document and the index in one call.
     *
     * **Example** (Finding a sentence by index)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     * import { SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Document.getSentenceByIndex(document, SentenceIndex.make(0))._tag // => "None"
     * ```
     */
    (document: Document, index: SentenceIndex): O.Option<Sentence>
  } = dual(2, (document: Document, index: SentenceIndex): O.Option<Sentence> =>
    document.sentences.pipe(Chunk.findFirst((sentence) => sentence.index === index))
  )

  /**
   * Keeps the tokens a predicate accepts, rebuilding each sentence from the tokens it keeps and dropping a sentence
   * that keeps none.
   *
   * @category combinators
   */
  static readonly filterTokens: {
    /**
     * Data-last: the predicate first, giving a function over documents.
     *
     * **Example** (Filtering tokens in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { pipe } from "effect/Function"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * pipe(document, Document.filterTokens(() => true)).tokenCount // => 0
     * ```
     */
    (predicate: (token: Token) => boolean): (document: Document) => Document
    /**
     * Data-first: the document and the predicate in one call.
     *
     * **Example** (Filtering tokens)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
     *
     * const document = Document.make({
     *   id: DocumentId.make("empty"),
     *   sentences: Chunk.empty(),
     *   text: "",
     *   tokens: Chunk.empty()
     * })
     * Document.filterTokens(document, () => false).sentenceCount // => 0
     * ```
     */
    (document: Document, predicate: (token: Token) => boolean): Document
  } = dual(2, (document: Document, predicate: (token: Token) => boolean): Document =>
    Document.make({
      id: document.id,
      sentences: pipe(
        Chunk.toReadonlyArray(document.sentences),
        A.filterMap(filterSentence(predicate)),
        Chunk.fromIterable
      ),
      sentiment: document.sentiment,
      text: document.text,
      tokens: Chunk.filter(document.tokens, predicate)
    })
  )

  /**
   * The text of each of the document's tokens, in order.
   *
   * @category getters
   */
  static readonly tokenTexts = (document: Document): Chunk.Chunk<string> =>
    Chunk.map(document.tokens, (token) => token.text)

  /**
   * The text of each of the document's sentences, in order.
   *
   * @category getters
   */
  static readonly sentenceTexts = (document: Document): Chunk.Chunk<string> =>
    Chunk.map(document.sentences, (sentence) => sentence.text)
}

export declare namespace Document {
  /**
   * Encoded representation of {@link Document}.
   *
   * @see {@link Document} for the schema that checks fields such as `id` and `text`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly text: string
    readonly tokens: Chunk.Chunk<Token.Encoded>
    readonly sentences: Chunk.Chunk<Sentence.Encoded>
    readonly sentiment?: number
  }
}
