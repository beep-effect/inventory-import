/**
 * Generators of the package's span-carrying models: each span is a well-formed UTF-16 `Position` (its end past its
 * start), which a generator derived from the schema alone does not promise.
 * The encoded success generators fill a tool's success schema, which holds the encoded form.
 *
 * @packageDocumentation
 */

import * as Arbitrary from "effect/Arbitrary"
import * as Chunk from "effect/Chunk"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as Tool from "effect/ai/Tool"

import { Document } from "@beep/nlp-processing/Core/Document"
import { Sentence } from "@beep/nlp-processing/Core/Sentence"
import { Token } from "@beep/nlp-processing/Core/Token"
import type { ExtractEntities } from "@beep/nlp-processing/Tools/ExtractEntities"
import type { Sentences } from "@beep/nlp-processing/Tools/Sentences"
import type { Tokenize } from "@beep/nlp-processing/Tools/Tokenize"
import { AiAnalysis, AiEntity, AiSentence, AiToken } from "@beep/nlp-processing/Tools/_schemas"
import { Position } from "@beep/text/OffsetUnit"

const between = (range: { readonly maximum: number; readonly minimum: number }): Arbitrary.Arbitrary<number> =>
  Arbitrary.schema(S.Int.check(S.isBetween(range)))

const listOf = <A>(item: Arbitrary.Arbitrary<A>): Arbitrary.Arbitrary<Array<A>> =>
  Arbitrary.array(item, { maxLength: 4 })

const utf16SpanArbitrary = Arbitrary.map(
  Arbitrary.all([between({ minimum: 0, maximum: 10_000 }), between({ minimum: 1, maximum: 500 })]),
  ([start, width]) => Position.make({ unit: "Utf16CodeUnit", start, end: start + width })
)

/**
 * Tokens with a well-formed UTF-16 span.
 *
 * @category constructors
 */
export const tokenArbitrary: Arbitrary.Arbitrary<Token> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(Token.fields, ["span"]))), utf16SpanArbitrary]),
  ([fields, span]) => Token.make({ ...fields, span })
)

/**
 * Sentences of up to four generated tokens.
 *
 * @category constructors
 */
export const sentenceArbitrary: Arbitrary.Arbitrary<Sentence> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(Sentence.fields, ["tokens"]))), listOf(tokenArbitrary)]),
  ([fields, tokens]) => Sentence.make({ ...fields, tokens: Chunk.fromIterable(tokens) })
)

/**
 * Documents of up to four generated tokens and sentences.
 *
 * @category constructors
 */
export const documentArbitrary: Arbitrary.Arbitrary<Document> = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.schema(S.Struct(Struct.omit(Document.fields, ["tokens", "sentences"]))),
    listOf(tokenArbitrary),
    listOf(sentenceArbitrary)
  ]),
  ([fields, tokens, sentences]) =>
    Document.make({ ...fields, tokens: Chunk.fromIterable(tokens), sentences: Chunk.fromIterable(sentences) })
)

/**
 * Tool tokens with a well-formed UTF-16 span.
 *
 * @category constructors
 */
export const aiTokenArbitrary: Arbitrary.Arbitrary<AiToken> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiToken.fields, ["span"]))), utf16SpanArbitrary]),
  ([fields, span]) => AiToken.make({ ...fields, span })
)

/**
 * Tool sentences with a well-formed UTF-16 span.
 *
 * @category constructors
 */
export const aiSentenceArbitrary: Arbitrary.Arbitrary<AiSentence> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiSentence.fields, ["span"]))), utf16SpanArbitrary]),
  ([fields, span]) => AiSentence.make({ ...fields, span })
)

/**
 * Tool entities with a well-formed UTF-16 span.
 *
 * @category constructors
 */
export const aiEntityArbitrary: Arbitrary.Arbitrary<AiEntity> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiEntity.fields, ["span"]))), utf16SpanArbitrary]),
  ([fields, span]) => AiEntity.make({ ...fields, span })
)

/**
 * Tool analyses of up to four generated tool tokens.
 *
 * @category constructors
 */
export const aiAnalysisArbitrary: Arbitrary.Arbitrary<AiAnalysis> = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiAnalysis.fields, ["tokens"]))), listOf(aiTokenArbitrary)]),
  ([fields, tokens]) => AiAnalysis.make({ ...fields, tokens })
)

const count = between({ minimum: 0, maximum: 1_000 })

const labels = S.String.pipe(S.Array, Arbitrary.schema)

// A position's value is already its wire shape, so the span arbitrary serves the encoded tools as it is.
const encodedSpanArbitrary: Arbitrary.Arbitrary<Position.Encoded> = utf16SpanArbitrary

const encodedAiTokenArbitrary = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiToken.fields, ["span"]))), encodedSpanArbitrary]),
  ([fields, span]) => ({ ...fields, span })
)

const encodedAiSentenceArbitrary = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiSentence.fields, ["span"]))), encodedSpanArbitrary]),
  ([fields, span]) => ({ ...fields, span })
)

const encodedAiEntityArbitrary = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Struct(Struct.omit(AiEntity.fields, ["span"]))), encodedSpanArbitrary]),
  ([fields, span]) => ({ ...fields, span })
)

/**
 * `Tokenize` results, as the tool's encoded success schema reads them.
 *
 * @category constructors
 */
export const tokenizeSuccessArbitrary: Arbitrary.Arbitrary<Tool.Success<typeof Tokenize>> = Arbitrary.map(
  Arbitrary.all([count, listOf(encodedAiTokenArbitrary)]),
  ([tokenCount, tokens]) => ({ tokenCount, tokens })
)

/**
 * `Sentences` results, as the tool's encoded success schema reads them.
 *
 * @category constructors
 */
export const sentencesSuccessArbitrary: Arbitrary.Arbitrary<Tool.Success<typeof Sentences>> = Arbitrary.map(
  Arbitrary.all([count, listOf(encodedAiSentenceArbitrary)]),
  ([sentenceCount, sentences]) => ({ sentenceCount, sentences })
)

/**
 * `ExtractEntities` results, as the tool's encoded success schema reads them.
 *
 * @category constructors
 */
export const extractEntitiesSuccessArbitrary: Arbitrary.Arbitrary<Tool.Success<typeof ExtractEntities>> = Arbitrary.all(
  {
    allEntities: listOf(encodedAiEntityArbitrary),
    allEntityCount: count,
    customEntities: listOf(encodedAiEntityArbitrary),
    customEntityCount: count,
    customEntityTypes: labels,
    entities: listOf(encodedAiEntityArbitrary),
    entityCount: count,
    entityTypes: labels
  }
)
