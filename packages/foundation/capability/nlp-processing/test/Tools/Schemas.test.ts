/**
 * The tools' shared result models and their success payloads round-trip through their encoding: a generated value,
 * encoded and decoded again, is equivalent to the value it started from.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { BagOfWords } from "@beep/nlp-processing/Tools/BagOfWords"
import { ChunkBySentences } from "@beep/nlp-processing/Tools/ChunkBySentences"
import { ExtractEntities } from "@beep/nlp-processing/Tools/ExtractEntities"
import { LearnCustomEntities } from "@beep/nlp-processing/Tools/LearnCustomEntities"
import { NGrams } from "@beep/nlp-processing/Tools/NGrams"
import { Paragraphize } from "@beep/nlp-processing/Tools/Paragraphize"
import { QueryCorpus } from "@beep/nlp-processing/Tools/QueryCorpus"
import { RankByRelevance } from "@beep/nlp-processing/Tools/RankByRelevance"
import { RemoveStopWords } from "@beep/nlp-processing/Tools/RemoveStopWords"
import { Sentences } from "@beep/nlp-processing/Tools/Sentences"
import { Stem } from "@beep/nlp-processing/Tools/Stem"
import { Tokenize } from "@beep/nlp-processing/Tools/Tokenize"
import { WordCount } from "@beep/nlp-processing/Tools/WordCount"
import {
  AiAnalysis,
  AiCorpusMatrixShape,
  AiCorpusRankedDocument,
  AiCorpusStats,
  AiCorpusSummary,
  AiDocumentStats,
  AiEntity,
  AiNGram,
  AiPhoneticMatch,
  AiRankedText,
  AiSentence,
  AiSentenceChunk,
  AiToken
} from "@beep/nlp-processing/Tools/_schemas"

import { fcRuns } from "../support/fcRuns.ts"
import {
  aiAnalysisArbitrary,
  aiEntityArbitrary,
  aiSentenceArbitrary,
  aiTokenArbitrary,
  extractEntitiesSuccessArbitrary,
  sentencesSuccessArbitrary,
  tokenizeSuccessArbitrary
} from "../support/spanArbitraries.ts"

const assertSchemaRoundTrip = Effect.fnUntraced(function* <A>(check: {
  readonly label: string
  readonly schema: S.Codec<A, unknown>
  readonly value: A
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeEffect(check.schema)(check.value)
  const decoded = yield* S.decodeUnknownEffect(check.schema)(encoded)
  expect(S.toEquivalence(check.schema)(decoded, check.value), check.label).toBe(true)
})

describe("AI tool shared schemas", () => {
  it.effect.prop(
    "round-trips schema-derived shared result models",
    {
      AiToken: aiTokenArbitrary,
      AiAnalysis: aiAnalysisArbitrary,
      AiSentence: aiSentenceArbitrary,
      AiDocumentStats: Arbitrary.schema(AiDocumentStats),
      AiSentenceChunk: Arbitrary.schema(AiSentenceChunk),
      AiRankedText: Arbitrary.schema(AiRankedText),
      AiEntity: aiEntityArbitrary,
      AiNGram: Arbitrary.schema(AiNGram),
      AiPhoneticMatch: Arbitrary.schema(AiPhoneticMatch),
      AiCorpusSummary: Arbitrary.schema(AiCorpusSummary),
      AiCorpusRankedDocument: Arbitrary.schema(AiCorpusRankedDocument),
      AiCorpusMatrixShape: Arbitrary.schema(AiCorpusMatrixShape),
      AiCorpusStats: Arbitrary.schema(AiCorpusStats)
    },
    Effect.fnUntraced(function* (values): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: AiToken, value: values.AiToken, label: "AiToken" })
      yield* assertSchemaRoundTrip({ schema: AiAnalysis, value: values.AiAnalysis, label: "AiAnalysis" })
      yield* assertSchemaRoundTrip({ schema: AiSentence, value: values.AiSentence, label: "AiSentence" })
      yield* assertSchemaRoundTrip({
        schema: AiDocumentStats,
        value: values.AiDocumentStats,
        label: "AiDocumentStats"
      })
      yield* assertSchemaRoundTrip({
        schema: AiSentenceChunk,
        value: values.AiSentenceChunk,
        label: "AiSentenceChunk"
      })
      yield* assertSchemaRoundTrip({ schema: AiRankedText, value: values.AiRankedText, label: "AiRankedText" })
      yield* assertSchemaRoundTrip({ schema: AiEntity, value: values.AiEntity, label: "AiEntity" })
      yield* assertSchemaRoundTrip({ schema: AiNGram, value: values.AiNGram, label: "AiNGram" })
      yield* assertSchemaRoundTrip({
        schema: AiPhoneticMatch,
        value: values.AiPhoneticMatch,
        label: "AiPhoneticMatch"
      })
      yield* assertSchemaRoundTrip({
        schema: AiCorpusSummary,
        value: values.AiCorpusSummary,
        label: "AiCorpusSummary"
      })
      yield* assertSchemaRoundTrip({
        schema: AiCorpusRankedDocument,
        value: values.AiCorpusRankedDocument,
        label: "AiCorpusRankedDocument"
      })
      yield* assertSchemaRoundTrip({
        schema: AiCorpusMatrixShape,
        value: values.AiCorpusMatrixShape,
        label: "AiCorpusMatrixShape"
      })
      yield* assertSchemaRoundTrip({ schema: AiCorpusStats, value: values.AiCorpusStats, label: "AiCorpusStats" })
    }),
    { arbitrary: fcRuns(50) }
  )
})

describe("AI tool success schemas", () => {
  it.effect.prop(
    "round-trips schema-derived success payloads",
    {
      WordCount: Arbitrary.schema(WordCount.successSchema),
      Tokenize: tokenizeSuccessArbitrary,
      Stem: Arbitrary.schema(Stem.successSchema),
      Sentences: sentencesSuccessArbitrary,
      RemoveStopWords: Arbitrary.schema(RemoveStopWords.successSchema),
      Paragraphize: Arbitrary.schema(Paragraphize.successSchema),
      BagOfWords: Arbitrary.schema(BagOfWords.successSchema),
      NGrams: Arbitrary.schema(NGrams.successSchema),
      LearnCustomEntities: Arbitrary.schema(LearnCustomEntities.successSchema),
      ExtractEntities: extractEntitiesSuccessArbitrary,
      ChunkBySentences: Arbitrary.schema(ChunkBySentences.successSchema),
      QueryCorpus: Arbitrary.schema(QueryCorpus.successSchema),
      RankByRelevance: Arbitrary.schema(RankByRelevance.successSchema)
    },
    Effect.fnUntraced(function* (values): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: WordCount.successSchema, value: values.WordCount, label: "WordCount" })
      yield* assertSchemaRoundTrip({ schema: Tokenize.successSchema, value: values.Tokenize, label: "Tokenize" })
      yield* assertSchemaRoundTrip({ schema: Stem.successSchema, value: values.Stem, label: "Stem" })
      yield* assertSchemaRoundTrip({ schema: Sentences.successSchema, value: values.Sentences, label: "Sentences" })
      yield* assertSchemaRoundTrip({
        schema: RemoveStopWords.successSchema,
        value: values.RemoveStopWords,
        label: "RemoveStopWords"
      })
      yield* assertSchemaRoundTrip({
        schema: Paragraphize.successSchema,
        value: values.Paragraphize,
        label: "Paragraphize"
      })
      yield* assertSchemaRoundTrip({ schema: BagOfWords.successSchema, value: values.BagOfWords, label: "BagOfWords" })
      yield* assertSchemaRoundTrip({ schema: NGrams.successSchema, value: values.NGrams, label: "NGrams" })
      yield* assertSchemaRoundTrip({
        schema: LearnCustomEntities.successSchema,
        value: values.LearnCustomEntities,
        label: "LearnCustomEntities"
      })
      yield* assertSchemaRoundTrip({
        schema: ExtractEntities.successSchema,
        value: values.ExtractEntities,
        label: "ExtractEntities"
      })
      yield* assertSchemaRoundTrip({
        schema: ChunkBySentences.successSchema,
        value: values.ChunkBySentences,
        label: "ChunkBySentences"
      })
      yield* assertSchemaRoundTrip({
        schema: QueryCorpus.successSchema,
        value: values.QueryCorpus,
        label: "QueryCorpus"
      })
      yield* assertSchemaRoundTrip({
        schema: RankByRelevance.successSchema,
        value: values.RankByRelevance,
        label: "RankByRelevance"
      })
    }),
    { arbitrary: fcRuns(50) }
  )
})
