import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Tool from "effect/ai/Tool"

import { SentenceIndex } from "@beep/nlp-processing/Core/Sentence"
import { BowCosineSimilarity } from "@beep/nlp-processing/Tools/BowCosineSimilarity"
import { ChunkBySentences } from "@beep/nlp-processing/Tools/ChunkBySentences"
import { CreateCorpus } from "@beep/nlp-processing/Tools/CreateCorpus"
import { ExtractKeywords } from "@beep/nlp-processing/Tools/ExtractKeywords"
import type { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import { TextSimilarity } from "@beep/nlp-processing/Tools/TextSimilarity"
import { TverskySimilarity } from "@beep/nlp-processing/Tools/TverskySimilarity"
import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import { InstanceId, WinkEngine, WinkEngineLive, WinkEngineState } from "@beep/wink/Wink"
import { CorpusManagerError } from "@beep/wink/WinkCorpus"
import { WinkEngineError, WinkError } from "@beep/wink/WinkError"
import { CustomEntityExample, EntityGroupName, WinkEngineCustomEntities } from "@beep/wink/WinkModels"
import { SentenceSpanFailure } from "@beep/wink/WinkTokenization"
import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"
import { VectorizerError } from "@beep/wink/WinkVectorizer"

import { fcRuns } from "./support/fcRuns.ts"
import type { RunToolError } from "./support/runTool.ts"
import { runTool } from "./support/runTool.ts"

const assertRoundTrip = Effect.fnUntraced(function* <A>(check: {
  readonly schema: S.Codec<A, unknown>
  readonly value: A
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeEffect(check.schema)(check.value)
  const decoded = yield* S.decodeUnknownEffect(check.schema)(encoded)
  assertTrue(S.toEquivalence(check.schema)(decoded, check.value))
})

const assertDecodeFailure = Effect.fnUntraced(function* <A, E>(decode: Effect.Effect<A, E>): Effect.fn.Return<void> {
  const failed = yield* Effect.isFailure(decode)
  assertTrue(failed)
})

interface ToolFailureFields {
  readonly operation: string
  readonly reason: O.Option<string>
  readonly retryable: boolean
  readonly toolName: string
}

const failureFieldsOf = (failure: AiToolError): ToolFailureFields => ({
  operation: failure.operation,
  reason: O.fromUndefinedOr(failure.reason),
  retryable: failure.retryable,
  toolName: failure.toolName
})

describe("Tool validation", () => {
  it.effect("rejects fractional keyword limits at the schema boundary", () =>
    assertDecodeFailure(S.decodeEffect(ExtractKeywords.parametersSchema)({ text: "hello", topN: 2.5 }))
  )

  it.effect("rejects non-positive chunk limits at the schema boundary", () =>
    assertDecodeFailure(S.decodeEffect(ChunkBySentences.parametersSchema)({ maxChunkChars: 0, text: "One. Two." }))
  )

  it.effect("rejects invalid BM25 ranges at the schema boundary", () =>
    assertDecodeFailure(
      S.decodeEffect(CreateCorpus.parametersSchema)({
        bm25Config: {
          b: 2,
          k: 0,
          k1: -1
        }
      })
    )
  )

  it.effect(
    "defaults Tversky parameters at the schema boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TverskySimilarity.parametersSchema)({
        text1: "alpha",
        text2: "beta"
      })
      deepStrictEqual(
        { alpha: decoded.alpha, beta: decoded.beta, text1: decoded.text1, text2: decoded.text2 },
        { alpha: 0.5, beta: 0.5, text1: "alpha", text2: "beta" }
      )
    })
  )

  it.effect(
    "rejects out-of-range similarity scores in tool success schemas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* assertDecodeFailure(S.decodeEffect(BowCosineSimilarity.successSchema)({ method: "BowCosine", score: 1.2 }))
      yield* assertDecodeFailure(S.decodeEffect(TextSimilarity.successSchema)({ method: "VectorCosine", score: -0.1 }))
      yield* assertDecodeFailure(
        S.decodeEffect(TverskySimilarity.successSchema)({
          alpha: 0.5,
          beta: 0.5,
          method: "SetTversky",
          score: 2
        })
      )
    })
  )

  it.effect.prop(
    "round-trips Tversky success payloads derived from the source schema",
    { value: Arbitrary.schema(TverskySimilarity.successSchema) },
    ({ value }) => assertRoundTrip({ schema: TverskySimilarity.successSchema, value }),
    { arbitrary: fcRuns(25) }
  )

  it.effect.prop(
    "round-trips wink schema models derived from the source schemas",
    {
      customEntities: Arbitrary.schema(WinkEngineCustomEntities),
      customEntityExample: Arbitrary.schema(CustomEntityExample),
      engineState: Arbitrary.schema(WinkEngineState),
      entityGroupName: Arbitrary.schema(EntityGroupName),
      instanceId: Arbitrary.schema(InstanceId),
      sentenceSpanFailure: Arbitrary.schema(SentenceSpanFailure)
    },
    Effect.fnUntraced(function* ({
      customEntities,
      customEntityExample,
      engineState,
      entityGroupName,
      instanceId,
      sentenceSpanFailure
    }): Effect.fn.Return<void, S.SchemaError> {
      yield* assertRoundTrip({ schema: EntityGroupName, value: entityGroupName })
      yield* assertRoundTrip({ schema: InstanceId, value: instanceId })
      yield* assertRoundTrip({ schema: CustomEntityExample, value: customEntityExample })
      yield* assertRoundTrip({ schema: WinkEngineCustomEntities, value: customEntities })
      yield* assertRoundTrip({ schema: WinkEngineState, value: engineState })
      yield* assertRoundTrip({ schema: SentenceSpanFailure, value: sentenceSpanFailure })
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "keeps absorbed wink schema invariants byte-stable at the wire boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entityGroupName = EntityGroupName.make("ProductName")
      const instanceId = InstanceId.make("wink-engine-example-4")
      const customEntityExample = CustomEntityExample.make({
        name: "SKU",
        patterns: ["[PROPN]"]
      })
      const sentenceSpanFailure = SentenceSpanFailure.make({
        reason: "Unable to derive a stable sentence token span.",
        sentenceIndex: SentenceIndex.make(0),
        sentenceText: "Hello world."
      })
      const corpusManagerError = CorpusManagerError.fromMessage("Corpus does not exist", "support-docs")
      const vectorizerError = VectorizerError.fromMessage("Document index is out of range", "tf")
      const winkError = WinkEngineError.fromCause("missing model", "initialize")

      assertTrue(S.is(EntityGroupName)(entityGroupName))
      assertTrue(S.is(InstanceId)(instanceId))
      assertTrue(S.is(WinkError)(winkError))
      const encodedGroupName = yield* S.encodeEffect(EntityGroupName)(entityGroupName)
      strictEqual(encodedGroupName, "ProductName")
      const encodedInstanceId = yield* S.encodeEffect(InstanceId)(instanceId)
      strictEqual(encodedInstanceId, "wink-engine-example-4")
      const encodedExample = yield* CustomEntityExample.encodeEffect(customEntityExample)
      deepStrictEqual(encodedExample, {
        name: "SKU",
        patterns: ["[PROPN]"]
      })
      const encodedSpanFailure = yield* S.encodeEffect(S.fromJsonString(SentenceSpanFailure))(sentenceSpanFailure)
      strictEqual(
        encodedSpanFailure,
        '{"_tag":"SentenceSpanFailure","reason":"Unable to derive a stable sentence token span.","sentenceIndex":0,"sentenceText":"Hello world."}'
      )
      const encodedCorpusError = yield* S.encodeEffect(S.fromJsonString(CorpusManagerError))(corpusManagerError)
      strictEqual(
        encodedCorpusError,
        '{"_tag":"CorpusManagerError","corpusId":"support-docs","message":"Corpus does not exist"}'
      )
      const encodedVectorizerError = yield* S.encodeEffect(S.fromJsonString(VectorizerError))(vectorizerError)
      strictEqual(
        encodedVectorizerError,
        '{"_tag":"VectorizerError","message":"Document index is out of range","operation":"tf"}'
      )
    })
  )

  it.layer(WinkEngineLive, { timeout: "30 seconds" })(
    "rejects invalid custom-entity bracket patterns during engine learning",
    (it) => {
      it.effect(
        "rejects invalid custom-entity bracket patterns during engine learning",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, WinkEngine> {
          const brokenEntities = WinkEngineCustomEntities.make({
            name: EntityGroupName.make("custom-entities"),
            patterns: [
              CustomEntityExample.make({
                mark: O.none(),
                name: "BROKEN_ENTITY",
                patterns: ["[NOT_A_TAG]"]
              })
            ]
          })
          const engine = yield* WinkEngine
          const exit = yield* Effect.exit(engine.learnCustomEntities(brokenEntities))
          const rendered = Exit.match(exit, { onFailure: Cause.pretty, onSuccess: () => "" })

          assertTrue(Str.includes("learnCustomEntities")(rendered))
          assertTrue(Str.includes('incorrect token "not_a_tag"')(rendered))
        })
      )
    }
  )

  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })(
    "returns structured tool failures for expected toolkit errors",
    (it) => {
      it.effect(
        "returns structured tool failures for expected toolkit errors",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          RunToolError | S.SchemaError,
          Tool.HandlersFor<typeof NlpToolkit.tools>
        > {
          const first = yield* runTool({
            name: "QueryCorpus",
            params: { corpusId: "missing-corpus", query: "refund policy" }
          })
          const expected: ToolFailureFields = {
            operation: "corpus.query",
            reason: O.some("CorpusManagerError"),
            retryable: false,
            toolName: "QueryCorpus"
          }
          const returned = yield* S.decodeUnknownEffect(AiToolError)(first.result)
          const encoded = yield* S.decodeUnknownEffect(AiToolError)(first.encodedResult)

          assertTrue(first.isFailure)
          deepStrictEqual(failureFieldsOf(returned), expected)
          deepStrictEqual(failureFieldsOf(encoded), expected)
        })
      )
    }
  )
})
