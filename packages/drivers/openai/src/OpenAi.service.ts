/**
 * OpenAI through `effect/ai`: the live client, and language-model and embedding-model layers built from the
 * package's options.
 *
 * **Details**
 *
 * The API key is read as `Redacted` config from `AI_OPENAI_API_KEY` when a live layer is built; it is never logged
 * and never put on a span.
 *
 * @packageDocumentation
 */

import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiEmbeddingModel from "@effect/ai-openai/OpenAiEmbeddingModel"
import * as OpenAiLanguageModel from "@effect/ai-openai/OpenAiLanguageModel"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"
import type * as EmbeddingModel from "effect/ai/EmbeddingModel"
import type * as LanguageModel from "effect/ai/LanguageModel"
import type * as Model from "effect/ai/Model"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import {
  OPENAI_API_KEY_ENV,
  OPENAI_DEFAULT_EMBEDDING_MODEL,
  OPENAI_DEFAULT_MODEL,
  OPENAI_EMBEDDING_MODEL_ENV,
  OPENAI_MODEL_ENV,
  OpenAiEmbeddingModelOptions,
  OpenAiLanguageModelOptions
} from "./OpenAi.config.ts"

/** What a built language-model layer provides: the model, and the names of its provider and model. */
type LanguageModelServices = LanguageModel.LanguageModel | Model.ProviderName | Model.ModelName

/** What a built embedding-model layer provides: the model, its vector size, and the names of its provider and model. */
type EmbeddingModelServices =
  | EmbeddingModel.EmbeddingModel
  | EmbeddingModel.Dimensions
  | Model.ProviderName
  | Model.ModelName

/**
 * The live OpenAI HTTP client, its key read from config and its requests sent with Fetch.
 *
 * **Details**
 *
 * The key is read as `Redacted` from `AI_OPENAI_API_KEY` when the layer is built; a missing key fails the build with
 * a `ConfigError`.
 *
 * @category layers
 */
export const OpenAiLive: Layer.Layer<OpenAiClient.OpenAiClient, Config.ConfigError> = OpenAiClient.layerConfig({
  apiKey: Config.Redacted(OPENAI_API_KEY_ENV)
}).pipe(Layer.provide(FetchHttpClient.layer))

/**
 * A language-model layer for the model the options name, leaving the client to the caller.
 *
 * **Details**
 *
 * Built with `OpenAiLanguageModel.model`, so the layer also provides the provider and model names `effect/ai` reads.
 * Provide {@link OpenAiLive}, or a client of your own, to run it.
 *
 * **Example** (A layer for the default model)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { makeOpenAiLanguageModelLayer } from "@beep/openai/OpenAi"
 * import { OpenAiLanguageModelOptions } from "@beep/openai/OpenAiConfig"
 *
 * const layer = makeOpenAiLanguageModelLayer(OpenAiLanguageModelOptions.make({}))
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category layers
 */
export const makeOpenAiLanguageModelLayer = (
  options: OpenAiLanguageModelOptions
): Layer.Layer<LanguageModelServices, never, OpenAiClient.OpenAiClient> => OpenAiLanguageModel.model(options.model)

/**
 * An embedding-model layer for the model and vector size the options name, leaving the client to the caller.
 *
 * **Details**
 *
 * Built with `OpenAiEmbeddingModel.model`, so the layer also provides `EmbeddingModel.Dimensions` and the provider and
 * model names. Provide {@link OpenAiLive}, or a client of your own, to run it.
 *
 * **Example** (A layer for 1536-long vectors)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { makeOpenAiEmbeddingModelLayer } from "@beep/openai/OpenAi"
 * import { OpenAiEmbeddingModelOptions } from "@beep/openai/OpenAiConfig"
 *
 * const layer = makeOpenAiEmbeddingModelLayer(OpenAiEmbeddingModelOptions.make({ dimensions: 1536 }))
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category layers
 */
export const makeOpenAiEmbeddingModelLayer = (
  options: OpenAiEmbeddingModelOptions
): Layer.Layer<EmbeddingModelServices, never, OpenAiClient.OpenAiClient> =>
  OpenAiEmbeddingModel.model(options.model, { dimensions: options.dimensions })

/**
 * The language-model layer for the configured model, on the live client.
 *
 * **Details**
 *
 * The model id is read from `AI_OPENAI_MODEL` when the layer is built, and is {@link OPENAI_DEFAULT_MODEL} when that
 * is unset.
 *
 * @category layers
 */
export const OpenAiLanguageModelLive: Layer.Layer<LanguageModelServices, Config.ConfigError> = Layer.unwrap(
  Config.NonEmptyString(OPENAI_MODEL_ENV).pipe(
    Config.withDefault(OPENAI_DEFAULT_MODEL),
    Effect.map((model) =>
      makeOpenAiLanguageModelLayer(OpenAiLanguageModelOptions.make({ model })).pipe(Layer.provide(OpenAiLive))
    )
  )
)

/** The embedding-model layer for the configured model and the given vector size, its options decoded first. */
const configuredEmbeddingModel = Effect.fnUntraced(function* (
  dimensions: number
): Effect.fn.Return<Layer.Layer<EmbeddingModelServices, Config.ConfigError>, Config.ConfigError | S.SchemaError> {
  const model = yield* Config.NonEmptyString(OPENAI_EMBEDDING_MODEL_ENV).pipe(
    Config.withDefault(OPENAI_DEFAULT_EMBEDDING_MODEL)
  )
  const options = yield* OpenAiEmbeddingModelOptions.decodeEffect({ dimensions, model })
  return makeOpenAiEmbeddingModelLayer(options).pipe(Layer.provide(OpenAiLive))
})

/**
 * The embedding-model layer for the configured model and the given vector size, on the live client.
 *
 * **Details**
 *
 * The model id is read from `AI_OPENAI_EMBEDDING_MODEL` when the layer is built, and is
 * {@link OPENAI_DEFAULT_EMBEDDING_MODEL} when that is unset. The vector size never comes from the environment.
 *
 * **Gotchas**
 *
 * The size is decoded when the layer is built, so zero, a negative or a fraction fails the build with a
 * `SchemaError` saying "Expected a positive integer"; nothing is thrown.
 *
 * **Example** (A live layer for 1536-long vectors)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { makeOpenAiEmbeddingModelLive } from "@beep/openai/OpenAi"
 *
 * const layer = makeOpenAiEmbeddingModelLive(1536)
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category layers
 */
export const makeOpenAiEmbeddingModelLive = (
  dimensions: number
): Layer.Layer<EmbeddingModelServices, Config.ConfigError | S.SchemaError> =>
  Layer.unwrap(configuredEmbeddingModel(dimensions))
