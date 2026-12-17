/**
 * The catalog's scoring model over Effect's decision service and the Worker's TypeSafe settings.
 *
 * @packageDocumentation
 */

import * as TypeSafeClient from "@effect/ai-typesafe/TypeSafeClient"
import * as TypeSafeDecisionModel from "@effect/ai-typesafe/TypeSafeDecisionModel"
import type * as Config from "effect/Config"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Decision from "effect/ai/Decision"
import * as DecisionModel from "effect/ai/DecisionModel"
import type * as HttpClient from "effect/http/HttpClient"

import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"
import { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import { DeciderOff } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { ModelAvailability } from "@inventory/catalog-domain/values/ModelAvailability.value"

import { deciderSettings } from "./AiSettings.config.ts"
import { $I } from "./internal/identity.ts"

const proposedFixDecision = Decision.make({
  input: S.Struct(Decider.ops.score.args).pipe(
    $I.annotate("ProposedFix", { description: "The guarded import fix and its evidence sent for scoring" })
  ),
  decisions: {
    correct: Decision.probability({
      instructions:
        "The proposed change from `from` to `to` is correct for the catalog `field`, given the file evidence in `basis`. For a column assignment, `from` is empty and `heading` names the column being assigned to the field in `to`."
    })
  }
})

const statusLayer = (availability: ModelAvailability) => {
  const status: DeciderStatus["Service"]["status"] = () => Effect.succeed({ availability })
  return DeciderStatus.toLayer(Effect.succeed(DeciderStatus.of({ status })))
}

const badAnswer = () => aiUnavailable({ kind: "BadAnswer", retryable: true })

const deciderDisabled = Layer.merge(
  Decider.toLayer(
    Effect.sync(() => {
      const score: Decider["Service"]["score"] = () => Effect.fail(aiUnavailable({ kind: "Off", retryable: false }))
      return Decider.of({ score })
    })
  ),
  statusLayer("Off")
)

/**
 * The scorer asks one question about a guarded fix through Effect's decision service.
 *
 * **Details**
 *
 * The probability is held to the catalog's score range. An unusable answer or a provider failure becomes a
 * catalog error with the kind and retry eligibility the caller can use.
 *
 * @see {@link DeciderFromSettings} for selecting the scoring provider from Worker settings
 * @category layers
 */
export const DeciderViaDecisionModel: Layer.Layer<
  Context.Service.Identifier<typeof Decider> | Context.Service.Identifier<typeof DeciderStatus>,
  never,
  DecisionModel.DecisionModel
> = Layer.merge(
  statusLayer("On"),
  Decider.toLayer(
    Effect.gen(function* () {
      const model = yield* DecisionModel.DecisionModel
      const score: Decider["Service"]["score"] = (input) =>
        model.decide(proposedFixDecision, { input }).pipe(
          Effect.mapError(ModelUnavailable.fromProviderError),
          AiUnavailable.mapError,
          Effect.flatMap(({ answers }) =>
            S.decodeEffect(SuggestionScore)(answers.correct.probability).pipe(
              Effect.map((probability) => ({ probability })),
              Effect.mapError(badAnswer)
            )
          )
        )
      return Decider.of({ score })
    })
  )
)

/**
 * The Worker's scoring model uses TypeSafe when AI is enabled and a scoring key is set.
 *
 * **Details**
 *
 * A missing or blank key leaves the scorer unavailable. Turning AI off disables scoring even with a key set.
 *
 * @see {@link DeciderViaDecisionModel} for the scoring operation and its failure contract
 * @category layers
 */
export const DeciderFromSettings: Layer.Layer<
  Layer.Success<typeof DeciderOff>,
  Config.ConfigError,
  HttpClient.HttpClient
> = Layer.unwrap(
  Effect.gen(function* () {
    const { enabled, apiKey } = yield* deciderSettings
    const unavailable: Layer.Layer<Layer.Success<typeof DeciderOff>, never, HttpClient.HttpClient> = enabled
      ? DeciderOff
      : deciderDisabled
    if (!enabled || O.isNone(apiKey)) return unavailable
    return DeciderViaDecisionModel.pipe(
      Layer.provide(TypeSafeDecisionModel.layer({ model: "jev-1.14.0" })),
      Layer.provide(TypeSafeClient.layer({ apiKey: apiKey.value }))
    )
  })
)
