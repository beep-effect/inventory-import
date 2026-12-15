/**
 * The Anthropic driver's defaults, its options' wire shapes, its layers, and the turn plan's retry rule: a provider
 * failure marked retryable is tried again, a missing configuration never is. No test calls Anthropic.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as ExecutionPlan from "effect/ExecutionPlan"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Model from "effect/ai/Model"

import {
  AnthropicLanguageModelLive,
  AnthropicTurnPlan,
  makeAnthropicLanguageModelLayer,
  makeAnthropicLanguageModelLiveLayer
} from "@beep/anthropic/Anthropic"
import {
  ANTHROPIC_DEFAULT_APPROXIMATE_PRICE,
  ANTHROPIC_DEFAULT_MAX_TOKENS,
  ANTHROPIC_DEFAULT_MODEL,
  AnthropicApproximatePrice,
  AnthropicLanguageModelOptions
} from "@beep/anthropic/AnthropicConfig"
import { RepairError } from "@beep/anthropic/AnthropicError"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("@beep/anthropic", () => {
  it("pins the generated-catalog-safe default model", () => {
    strictEqual(ANTHROPIC_DEFAULT_MODEL, "claude-opus-4-6")
    strictEqual(ANTHROPIC_DEFAULT_APPROXIMATE_PRICE.model, ANTHROPIC_DEFAULT_MODEL)
  })

  it("builds live layers and the acquisition retry plan", () => {
    assertTrue(Layer.isLayer(AnthropicLanguageModelLive))
    assertTrue(makeAnthropicLanguageModelLayer(AnthropicLanguageModelOptions.make({})).pipe(Layer.isLayer))
    assertTrue(
      makeAnthropicLanguageModelLayer(AnthropicLanguageModelOptions.make({ temperature: 0 })).pipe(Layer.isLayer)
    )
    assertTrue(makeAnthropicLanguageModelLiveLayer({ temperature: 0 }).pipe(Layer.isLayer))
    assertTrue(ExecutionPlan.isExecutionPlan(AnthropicTurnPlan))
  })

  it.effect(
    "keeps encoded Anthropic schema wire shapes byte-identical",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const price = AnthropicApproximatePrice.make({
        inputPerMillionTokensUsd: 15,
        model: ANTHROPIC_DEFAULT_MODEL,
        outputPerMillionTokensUsd: 75
      })
      const defaultedOptions = AnthropicLanguageModelOptions.make({})
      const explicitOptions = AnthropicLanguageModelOptions.make({ maxTokens: 1024, model: "claude-opus-4-6" })
      const error = RepairError.make({ message: "repair call failed", operation: "generate_tool_json" })

      const encodedPrice = yield* AnthropicApproximatePrice.encodeEffect(price)
      const encodedDefaults = yield* AnthropicLanguageModelOptions.encodeEffect(defaultedOptions)
      const encodedExplicit = yield* AnthropicLanguageModelOptions.encodeEffect(explicitOptions)
      const encodedError = yield* RepairError.encodeEffect(error)

      deepStrictEqual(encodedPrice, {
        inputPerMillionTokensUsd: 15,
        model: ANTHROPIC_DEFAULT_MODEL,
        outputPerMillionTokensUsd: 75
      })
      deepStrictEqual(encodedDefaults, { maxTokens: ANTHROPIC_DEFAULT_MAX_TOKENS, model: ANTHROPIC_DEFAULT_MODEL })
      deepStrictEqual(encodedExplicit, { maxTokens: 1024, model: "claude-opus-4-6" })
      strictEqual(encodedError.message, "repair call failed")
      strictEqual(encodedError.operation, "generate_tool_json")
    })
  )
})

describe("Anthropic schema round trips", () => {
  roundTrips({ name: "AnthropicApproximatePrice", schema: AnthropicApproximatePrice })
  roundTrips({ name: "AnthropicLanguageModelOptions", schema: AnthropicLanguageModelOptions })
  roundTrips({ name: "RepairError", schema: RepairError })
})

const fixtureConfig = ConfigProvider.layer(
  ConfigProvider.fromUnknown({ AI_ANTHROPIC_API_KEY: "fixture-key", AI_ANTHROPIC_MODEL: "claude-fixture" })
)

describe("@beep/anthropic live model with request settings", () => {
  it.layer(makeAnthropicLanguageModelLiveLayer({ temperature: 0 }).pipe(Layer.provide(fixtureConfig)), {
    timeout: "5 seconds"
  })("acquisition", (it) => {
    it.effect(
      "acquires the configured model without calling the provider, and retries only retryable provider errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Config.ConfigError | string,
        LanguageModel.LanguageModel | Model.ModelName | Model.ProviderName
      > {
        yield* LanguageModel.LanguageModel
        const modelName = yield* Model.ModelName
        const providerName = yield* Model.ProviderName
        const configError = yield* Config.String("FIXTURE_MISSING")
          .parse(ConfigProvider.fromUnknown({}))
          .pipe(Effect.flip)
        const providerError = AiError.make({
          method: "generateText",
          module: "Anthropic",
          reason: AiError.UnknownError.make({ description: "fixture failure" })
        })
        const retry = O.fromUndefinedOr(A.headNonEmpty(AnthropicTurnPlan.steps).while)
        const retried = yield* Effect.forEach(
          [configError, providerError],
          (error) =>
            retry.pipe(
              O.match({
                onNone: () => Effect.succeed(true),
                onSome: (predicate) => predicate(error)
              })
            ),
          { concurrency: 1 }
        )

        strictEqual(modelName, "claude-fixture")
        strictEqual(providerName, "anthropic")
        deepStrictEqual(retried, [false, providerError.isRetryable])
      })
    )
  })
})
