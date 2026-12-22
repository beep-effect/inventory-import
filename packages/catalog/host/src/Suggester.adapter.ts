/**
 * The suggestion operations over OpenRouter with the model Worker's settings.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { OpenRouter } from "@beep/openrouter/OpenRouter"

import { SuggestDigest } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { suggestQuestion } from "@inventory/catalog-domain/Suggestion/SuggestQuestion.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { SuggesterOff } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { ownValue } from "@inventory/kernel/Invariant"

import { askQuestion, modelAvailability, withModelSettings } from "./Model.adapter.ts"

/**
 * `Suggester` and `SuggesterStatus` over OpenRouter: the driver's availability, and one structured answer held
 * to `SuggestAnswer`.
 *
 * **Details**
 *
 * The question is `suggestQuestion`'s, the one question a pass asks. A model that cannot answer, or whose answer does
 * not fit `SuggestAnswer`, fails `AiUnavailable` as the port says it, so the pass answers by the rules.
 *
 * @category layers
 */
export const SuggesterOpenRouter: Layer.Layer<
  Context.Service.Identifier<typeof Suggester> | Context.Service.Identifier<typeof SuggesterStatus>,
  never,
  OpenRouter
> = Layer.merge(
  SuggesterStatus.toLayer(
    Effect.gen(function* () {
      const router = yield* OpenRouter
      return { status: () => Effect.succeed({ availability: modelAvailability(router.status) }) }
    })
  ),
  Suggester.toLayer(
    Effect.gen(function* () {
      const router = yield* OpenRouter
      return {
        suggest: (asked) =>
          suggestQuestion({ fileName: asked.fileName, asked: SuggestDigest.make(asked.asked) }).pipe(
            ownValue("Suggester.suggest: the question to the model did not encode"),
            Effect.flatMap((question) => askQuestion({ router, question, schema: SuggestAnswer }))
          )
      }
    })
  )
)

/**
 * The suggestion operations with the model Worker's settings.
 *
 * @category layers
 */
export const SuggesterFromSettings = withModelSettings({ off: SuggesterOff, live: SuggesterOpenRouter })
