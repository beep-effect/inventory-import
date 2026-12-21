/**
 * The catalog model's `Suggester` and `SuggesterStatus`, answered by a real model: over the `Answerer` port, over
 * OpenRouter, and from the Worker's own settings.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as HttpClient from "effect/http/HttpClient"

import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"

import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { SuggestDigest } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { suggestQuestion } from "@inventory/catalog-domain/Suggestion/SuggestQuestion.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { ownValue } from "@inventory/kernel/Invariant"

import { aiSettings } from "./AiSettings.config.ts"
import { AnswererOpenRouter } from "./Answerer.adapter.ts"

/**
 * `Suggester` and `SuggesterStatus` over the `Answerer` port: the port's availability, and one structured answer held
 * to `SuggestAnswer`.
 *
 * **Details**
 *
 * The question is `suggestQuestion`'s, the one question a pass asks. A model that cannot answer, or whose answer does
 * not fit `SuggestAnswer`, fails `AiUnavailable` as the port says it, so the pass answers by the rules.
 *
 * @category layers
 */
export const SuggesterViaAnswerer: Layer.Layer<
  Context.Service.Identifier<typeof Suggester> | Context.Service.Identifier<typeof SuggesterStatus>,
  never,
  Answerer
> = Layer.merge(
  SuggesterStatus.toLayer(
    Effect.gen(function* () {
      const answerer = yield* Answerer
      return { status: () => Effect.succeed({ availability: answerer.status }) }
    })
  ),
  Suggester.toLayer(
    Effect.gen(function* () {
      const answerer = yield* Answerer
      return {
        suggest: (asked) =>
          suggestQuestion({ fileName: asked.fileName, asked: SuggestDigest.make(asked.asked) }).pipe(
            ownValue("Suggester.suggest: the question to the model did not encode"),
            Effect.flatMap((question) => answerer.ask(question, SuggestAnswer))
          )
      }
    })
  )
)

/**
 * `Suggester` and `SuggesterStatus` over OpenRouter.
 *
 * @category layers
 */
export const SuggesterOpenRouter = SuggesterViaAnswerer.pipe(Layer.provide(AnswererOpenRouter))

/**
 * `Suggester` and `SuggesterStatus` from the Worker's own settings: OpenRouter with the model, the fallbacks and the
 * key the Worker is given, and no model at all where the Worker is given no `AI_MODEL`.
 *
 * **Details**
 *
 * A Worker with no model bound answers as one with no key: the pass takes no call and the rules answer. The
 * provider's own text is never passed on.
 *
 * @category layers
 */
export const SuggesterFromSettings = Layer.suspend(() => SuggesterViaAnswerer.pipe(Layer.provide(AnswererFromSettings)))

/**
 * Shared model settings for suggestion passes and the table assistant in the model Worker.
 *
 * @category layers
 */
export const AnswererFromSettings: Layer.Layer<Answerer, Config.ConfigError, HttpClient.HttpClient> = Layer.unwrap(
  Effect.gen(function* () {
    const settings = yield* Config.option(aiSettings)
    const off: Layer.Layer<Answerer, never, HttpClient.HttpClient> = Answerer.off
    if (O.isNone(settings)) return off
    const given = settings.value
    return AnswererOpenRouter.pipe(
      Layer.provide(
        OpenRouter.layer(
          OpenRouterSettings.make({
            enabled: given.enabled,
            model: given.model,
            fallbackModels: given.fallbackModels,
            providerText: false,
            apiKey: given.openRouterKey
          }),
          ModelPolicy.default
        )
      )
    )
  })
)
