import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
import { Sentence, SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
import { SimilarityScore } from "@beep/nlp-processing/Core/Similarity"
import { Token, TokenIndex } from "@beep/nlp-processing/Core/Token"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { Position } from "@beep/text/OffsetUnit"

import { fcRuns } from "./support/fcRuns.ts"
import { documentArbitrary, sentenceArbitrary, tokenArbitrary } from "./support/spanArbitraries.ts"

const decodeDocument = S.decodeEffect(Document)
const decodeSentence = S.decodeEffect(Sentence)
const decodeSimilarityScore = S.decodeEffect(SimilarityScore)
const decodeToken = S.decodeEffect(Token)
const encodeDocument = S.encodeEffect(Document)
const encodeSentence = S.encodeEffect(Sentence)
const encodeSimilarityScore = S.encodeEffect(SimilarityScore)
const encodeToken = S.encodeEffect(Token)
const encodeUnknownDocument = S.encodeUnknownEffect(Document)
const encodeUnknownSentence = S.encodeUnknownEffect(Sentence)
const encodeUnknownSimilarityScore = S.encodeUnknownEffect(SimilarityScore)
const encodeUnknownToken = S.encodeUnknownEffect(Token)

const SimilarityScoreArbitrary = Arbitrary.schema(SimilarityScore)

const makeToken = ({
  end,
  index,
  start,
  text
}: {
  readonly end: number
  readonly index: number
  readonly start: number
  readonly text: string
}): Token =>
  Token.make({
    abbrevFlag: O.none(),
    case: O.none(),
    contractionFlag: O.none(),
    index: TokenIndex.make(index),
    lemma: O.none(),
    negationFlag: O.none(),
    normal: O.none(),
    pos: O.none(),
    prefix: O.none(),
    precedingSpaces: O.none(),
    shape: O.none(),
    span: Position.make({ unit: "Utf16CodeUnit", start, end }),
    stem: O.none(),
    stopWordFlag: O.none(),
    suffix: O.none(),
    tags: [],
    text,
    uniqueId: O.none()
  })

const makeSentence = ({
  index,
  text,
  tokens
}: {
  readonly index: number
  readonly text: string
  readonly tokens: A.NonEmptyReadonlyArray<Token>
}): Sentence =>
  Sentence.make({
    end: A.lastNonEmpty(tokens).index,
    importance: O.none(),
    index: SentenceIndex.make(index),
    markedUpText: O.none(),
    negationFlag: O.none(),
    sentiment: O.none(),
    start: A.headNonEmpty(tokens).index,
    text,
    tokens: Chunk.fromIterable(tokens)
  })

const makeDocument = ({
  sentences,
  text,
  tokens
}: {
  readonly sentences: ReadonlyArray<Sentence>
  readonly text: string
  readonly tokens: ReadonlyArray<Token>
}): Document =>
  Document.make({
    id: DocumentId.make("core-models"),
    sentences: Chunk.fromIterable(sentences),
    sentiment: O.none(),
    text,
    tokens: Chunk.fromIterable(tokens)
  })

const encodedEffectToken = {
  index: 0,
  span: { _tag: "Position", unit: "Utf16CodeUnit", start: 0, end: 6 },
  tags: [],
  text: "Effect"
}

describe("Core models", () => {
  it.effect(
    "keeps constructor-defaulted optional fields absent in encoded core wire shapes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const token = Token.make({
        index: TokenIndex.make(0),
        span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 6 }),
        tags: [],
        text: "Effect"
      })
      const sentence = Sentence.make({
        end: TokenIndex.make(0),
        index: SentenceIndex.make(0),
        start: TokenIndex.make(0),
        text: "Effect",
        tokens: Chunk.of(token)
      })
      const document = Document.make({
        id: DocumentId.make("core-models"),
        sentences: Chunk.of(sentence),
        text: "Effect",
        tokens: Chunk.of(token)
      })
      const similarity = SimilarityScore.make({
        document1Id: DocumentId.make("doc-a"),
        document2Id: DocumentId.make("doc-b"),
        method: "SetTversky",
        score: UnitInterval.make(0.8)
      })

      const encodedUnknownToken = yield* encodeUnknownToken(token)
      expect(encodedUnknownToken).toEqual(encodedEffectToken)
      const encodedSentence = yield* encodeUnknownSentence(sentence)
      expect(encodedSentence).toEqual({
        end: 0,
        index: 0,
        start: 0,
        text: "Effect",
        tokens: encodedSentence.tokens
      })
      expect(Chunk.toReadonlyArray(encodedSentence.tokens)).toEqual([encodedEffectToken])

      const encodedDocument = yield* encodeUnknownDocument(document)
      expect(encodedDocument).toEqual({
        id: "core-models",
        sentences: encodedDocument.sentences,
        text: "Effect",
        tokens: encodedDocument.tokens
      })
      expect(Chunk.toReadonlyArray(encodedDocument.sentences)).toEqual([encodedSentence])
      expect(Chunk.toReadonlyArray(encodedDocument.tokens)).toEqual([encodedEffectToken])
      const encodedUnknownSimilarityScore = yield* encodeUnknownSimilarityScore(similarity)
      expect(encodedUnknownSimilarityScore).toEqual({
        document1Id: "doc-a",
        document2Id: "doc-b",
        method: "SetTversky",
        score: 0.8
      })
    })
  )

  it.effect.prop(
    "round-trips schema-derived core model values",
    [tokenArbitrary, sentenceArbitrary, documentArbitrary, SimilarityScoreArbitrary],
    Effect.fnUntraced(function* ([token, sentence, document, similarity]): Effect.fn.Return<boolean, S.SchemaError> {
      const encodedToken = yield* encodeToken(token)
      const encodedSentence = yield* encodeSentence(sentence)
      const encodedDocument = yield* encodeDocument(document)
      const encodedSimilarity = yield* encodeSimilarityScore(similarity)

      const decodedToken = yield* decodeToken(encodedToken)
      expect(decodedToken).toEqual(token)
      const decodedSentence = yield* decodeSentence(encodedSentence)
      expect(decodedSentence).toEqual(sentence)
      const decodedDocument = yield* decodeDocument(encodedDocument)
      expect(decodedDocument).toEqual(document)
      const decodedSimilarityScore = yield* decodeSimilarityScore(encodedSimilarity)
      expect(decodedSimilarityScore).toEqual(similarity)

      return true
    }),
    { arbitrary: fcRuns(50) }
  )

  it("returns tokens whose character spans overlap the requested range", () => {
    const ada = makeToken({ index: 0, text: "Ada", start: 0, end: 3 })
    const tokens = A.make(
      ada,
      makeToken({ index: 1, text: "Loves", start: 3, end: 8 }),
      makeToken({ index: 2, text: "Code", start: 8, end: 12 })
    )
    const sentence = makeSentence({ index: 0, text: "AdaLovesCode", tokens })
    const document = makeDocument({ sentences: [sentence], text: "AdaLovesCode", tokens })
    const overlappingTokens: Chunk.Chunk<Token> = Document.getTokensInRange(document, 2, { end: 4 })

    const overlapping = pipe(
      overlappingTokens,
      Chunk.map((token) => token.text),
      Chunk.toReadonlyArray
    )

    expect(overlapping).toEqual(["Ada", "Loves"])
  })

  it("uses document token indices for sentence range lookups", () => {
    const grace = makeToken({ index: 2, text: "Grace", start: 10, end: 15 })
    const debugged = makeToken({ index: 3, text: "debugged", start: 16, end: 24 })
    const sentence = makeSentence({ index: 1, text: "Grace debugged", tokens: [grace, debugged] })
    const rangedTokens: Chunk.Chunk<Token> = Sentence.getTokensInRange(sentence, 2, { end: 3 })

    const inRange = pipe(
      rangedTokens,
      Chunk.map((token) => token.text),
      Chunk.toReadonlyArray
    )

    expect(inRange).toEqual(["Grace", "debugged"])
  })

  it("rebuilds filtered documents with consistent sentence and index lookups", () => {
    const ada = makeToken({ index: 0, text: "Ada", start: 0, end: 3 })
    const wrote = makeToken({ index: 1, text: "wrote", start: 4, end: 9 })
    const grace = makeToken({ index: 2, text: "Grace", start: 10, end: 15 })
    const debugged = makeToken({ index: 3, text: "debugged", start: 16, end: 24 })
    const tokens = [ada, wrote, grace, debugged]
    const secondSentence = makeSentence({ index: 1, text: "Grace debugged", tokens: [grace, debugged] })
    const sentences = [makeSentence({ index: 0, text: "Ada wrote", tokens: [ada, wrote] }), secondSentence]
    const document = makeDocument({ sentences, text: "Ada wrote Grace debugged", tokens })
    const filtered = Document.filterTokens(document, (token: Token) => token.index === 0 || token.index === 2)
    const filteredSentences: Chunk.Chunk<Sentence> = filtered.sentences

    expect(filtered.tokenCount).toBe(2)
    expect(filtered.sentenceCount).toBe(2)
    expect(
      pipe(
        filteredSentences,
        Chunk.map((kept) =>
          pipe(
            kept.tokens,
            Chunk.map((token) => token.index),
            Chunk.toReadonlyArray
          )
        ),
        Chunk.toReadonlyArray
      )
    ).toEqual([[0], [2]])
    assertSome(Document.getTokenByIndex(filtered, ada.index), ada)
    assertNone(Document.getTokenByIndex(filtered, wrote.index))
    assertSome(
      O.map(Document.getSentenceByIndex(filtered, secondSentence.index), (kept) => Chunk.toReadonlyArray(kept.tokens)),
      [grace]
    )
  })
})
