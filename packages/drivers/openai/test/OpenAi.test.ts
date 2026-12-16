/**
 * The OpenAI driver's default models, its options' wire shapes, and the options it refuses: an empty model id, and a
 * vector size that is missing or not a positive integer.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import {
  OPENAI_DEFAULT_EMBEDDING_MODEL,
  OPENAI_DEFAULT_MODEL,
  OpenAiEmbeddingModelOptions,
  OpenAiLanguageModelOptions
} from "@beep/openai/OpenAiConfig"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("@beep/openai", () => {
  it("pins defaults from the upstream OpenAI model unions", () => {
    strictEqual(OPENAI_DEFAULT_MODEL, "gpt-4o-mini")
    strictEqual(OPENAI_DEFAULT_EMBEDDING_MODEL, "text-embedding-3-small")
  })

  it.effect(
    "keeps encoded OpenAI option wire shapes byte-identical",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const defaultLanguage = yield* OpenAiLanguageModelOptions.encodeEffect(OpenAiLanguageModelOptions.make({}))
      const explicitLanguage = yield* OpenAiLanguageModelOptions.encodeEffect(
        OpenAiLanguageModelOptions.make({ model: "gpt-4.1-mini" })
      )
      const defaultEmbedding = yield* OpenAiEmbeddingModelOptions.encodeEffect(
        OpenAiEmbeddingModelOptions.make({ dimensions: 1536 })
      )
      const explicitEmbedding = yield* OpenAiEmbeddingModelOptions.encodeEffect(
        OpenAiEmbeddingModelOptions.make({ dimensions: 3072, model: "text-embedding-3-large" })
      )

      deepStrictEqual(defaultLanguage, { model: OPENAI_DEFAULT_MODEL })
      deepStrictEqual(explicitLanguage, { model: "gpt-4.1-mini" })
      deepStrictEqual(defaultEmbedding, { dimensions: 1536, model: OPENAI_DEFAULT_EMBEDDING_MODEL })
      deepStrictEqual(explicitEmbedding, { dimensions: 3072, model: "text-embedding-3-large" })
    })
  )

  it.effect(
    "rejects empty model identifiers and non-positive embedding dimensions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const emptyLanguageModel = yield* Effect.isFailure(OpenAiLanguageModelOptions.decodeUnknownEffect({ model: "" }))
      const emptyEmbeddingModel = yield* Effect.isFailure(
        OpenAiEmbeddingModelOptions.decodeUnknownEffect({ dimensions: 1536, model: "" })
      )
      const zeroDimensions = yield* Effect.isFailure(OpenAiEmbeddingModelOptions.decodeUnknownEffect({ dimensions: 0 }))
      const negativeDimensions = yield* Effect.isFailure(
        OpenAiEmbeddingModelOptions.decodeUnknownEffect({ dimensions: -1 })
      )
      const missingDimensions = yield* Effect.isFailure(OpenAiEmbeddingModelOptions.decodeUnknownEffect({}))

      assertTrue(emptyLanguageModel)
      assertTrue(emptyEmbeddingModel)
      assertTrue(zeroDimensions)
      assertTrue(negativeDimensions)
      assertTrue(missingDimensions)
    })
  )
})

describe("OpenAI option round trips", () => {
  roundTrips({ name: "OpenAiEmbeddingModelOptions", schema: OpenAiEmbeddingModelOptions })
  roundTrips({ name: "OpenAiLanguageModelOptions", schema: OpenAiLanguageModelOptions })
})
