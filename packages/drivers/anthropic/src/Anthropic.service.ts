/**
 * Claude through `effect/ai`: the live client, language-model layers built from the package's options, and the plan
 * that retries acquiring a model only when the failure says a retry can help.
 *
 * **Details**
 *
 * The API key is read as `Redacted` config from `AI_ANTHROPIC_API_KEY` when a layer is built; it is never logged and
 * never put on a span.
 *
 * @packageDocumentation
 */

import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import * as AnthropicLanguageModel from "@effect/ai-anthropic/AnthropicLanguageModel"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as LanguageModel from "effect/ai/LanguageModel"
import type * as Model from "effect/ai/Model"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import {
  ANTHROPIC_API_KEY_ENV,
  ANTHROPIC_DEFAULT_MODEL,
  ANTHROPIC_DEFAULT_RETRY_ATTEMPTS,
  ANTHROPIC_DEFAULT_RETRY_BASE_DELAY_MILLIS,
  ANTHROPIC_MODEL_ENV,
  AnthropicLanguageModelOptions
} from "./Anthropic.config.ts"
import { retryablePlan } from "./internal/plan.ts"

/** What a built Anthropic language-model layer provides: the model, and the names of its provider and model. */
type AnthropicLanguageModelServices = LanguageModel.LanguageModel | Model.ProviderName | Model.ModelName

/**
 * The live Anthropic HTTP client, its key read from config and its requests sent with Fetch.
 *
 * **Details**
 *
 * The key is read as `Redacted` from `AI_ANTHROPIC_API_KEY` when the layer is built; a missing key fails the build
 * with a `ConfigError`.
 *
 * @category layers
 */
export const AnthropicLive: Layer.Layer<AnthropicClient.AnthropicClient, Config.ConfigError> =
  AnthropicClient.layerConfig({
    apiKey: Config.Redacted(ANTHROPIC_API_KEY_ENV)
  }).pipe(Layer.provide(FetchHttpClient.layer))

/**
 * A language-model layer for the model and budget the options name, on the live client.
 *
 * **Details**
 *
 * The options own the default model and budget, so this maps them to the provider's request names only: `maxTokens`
 * becomes `max_tokens`, and `temperature` is sent only when it is set.
 *
 * **Example** (Building a layer with a smaller budget)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { AnthropicLanguageModelOptions } from "@beep/anthropic/AnthropicConfig"
 * import { makeAnthropicLanguageModelLayer } from "@beep/anthropic/Anthropic"
 *
 * const layer = makeAnthropicLanguageModelLayer(AnthropicLanguageModelOptions.make({ maxTokens: 1024 }))
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category layers
 */
export const makeAnthropicLanguageModelLayer = (
  options: AnthropicLanguageModelOptions
): Layer.Layer<AnthropicLanguageModelServices, Config.ConfigError> =>
  AnthropicLanguageModel.model(
    options.model,
    O.fromUndefinedOr(options.temperature).pipe(
      O.match({
        onNone: () => ({ max_tokens: options.maxTokens }),
        onSome: (temperature) => ({ max_tokens: options.maxTokens, temperature })
      })
    )
  ).pipe(Layer.provide(AnthropicLive))

/**
 * A language-model layer for the configured model, with the caller's other settings.
 *
 * **Details**
 *
 * The model id is read from `AI_ANTHROPIC_MODEL` when the layer is built, and is {@link ANTHROPIC_DEFAULT_MODEL}
 * when that is unset; every other option, such as `temperature`, comes from the caller. Pass `{}` for the defaults.
 *
 * **Example** (A deterministic live model)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { makeAnthropicLanguageModelLiveLayer } from "@beep/anthropic/Anthropic"
 *
 * const layer = makeAnthropicLanguageModelLiveLayer({ temperature: 0 })
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category layers
 */
export const makeAnthropicLanguageModelLiveLayer = (
  options: Omit<Exclude<(typeof AnthropicLanguageModelOptions)["~type.make.in"], void>, "model">
): Layer.Layer<AnthropicLanguageModelServices, Config.ConfigError> =>
  Layer.unwrap(
    Config.NonEmptyString(ANTHROPIC_MODEL_ENV).pipe(
      Config.withDefault(ANTHROPIC_DEFAULT_MODEL),
      Effect.map((model) => makeAnthropicLanguageModelLayer(AnthropicLanguageModelOptions.make({ ...options, model })))
    )
  )

/**
 * The language-model layer for the configured model with the package's defaults.
 *
 * **Details**
 *
 * The model id is read from `AI_ANTHROPIC_MODEL` when the layer is built, and is {@link ANTHROPIC_DEFAULT_MODEL}
 * when that is unset.
 *
 * @category layers
 */
export const AnthropicLanguageModelLive: Layer.Layer<AnthropicLanguageModelServices, Config.ConfigError> =
  makeAnthropicLanguageModelLiveLayer({})

/**
 * A plan that acquires the live language model and retries only failures marked retryable.
 *
 * **When to use**
 *
 * At the caller's edge, with `Stream.withExecutionPlan` or `Effect.withExecutionPlan`.
 *
 * **Gotchas**
 *
 * Only an `AiError` that `effect/ai` marks retryable is tried again, waiting 250 ms and then twice as long each time;
 * a refused key, a bad request and a missing configuration fail at once.
 *
 * @category constructors
 */
export const makeAnthropicTurnPlan = () =>
  retryablePlan({
    attempts: ANTHROPIC_DEFAULT_RETRY_ATTEMPTS,
    baseDelayMillis: ANTHROPIC_DEFAULT_RETRY_BASE_DELAY_MILLIS,
    layer: AnthropicLanguageModelLive
  })

/**
 * The default plan for acquiring the model of an Anthropic turn.
 *
 * @category constants
 */
export const AnthropicTurnPlan = makeAnthropicTurnPlan()
