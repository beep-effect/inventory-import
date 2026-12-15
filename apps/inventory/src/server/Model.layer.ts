/**
 * THE MODEL. One structured answer at a time from OpenRouter, through the OpenRouter driver: the key, the one retry policy
 * and the five troubles are the driver's. This file is where the app meets it: the settings it is built from, and the
 * contract's words for what will answer (`AiStatus`). Asking, who answered and the rules' answer when no model could
 * are the catalog host's (`@inventory/catalog-host/Model`).
 * The day's allowance is not here: every feature takes a call from it (the access context's `ModelAllowanceGateway`) before it asks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelStatus, OffReason } from "@beep/openrouter/OpenRouterModel"

import { aiSettings } from "@inventory/catalog-host/AiSettings"

import { AiRoute, AiStatus } from "../api/v1/Api.contract.ts"

/**
 * Builds the model client from its settings and the supplied HTTP client. Production uses fetch and suppresses
 * provider error text because it can quote a row from the uploaded file. Tests can supply scripted replies.
 *
 * **Details**
 *
 * decision: 2026-11-29-ai-detail-development-only
 *
 * @category layers
 */
export const modelLayer = (options: {
  readonly production: boolean
}): Layer.Layer<OpenRouter, never, HttpClient.HttpClient> =>
  Layer.unwrap(
    Effect.gen(function* () {
      const settings = yield* aiSettings
      return OpenRouter.layer(
        OpenRouterSettings.make({
          enabled: settings.enabled,
          model: settings.model,
          fallbackModels: settings.fallbackModels,
          providerText: !options.production,
          apiKey: settings.openRouterKey
        }),
        ModelPolicy.default
      )
    })
  ).pipe(Layer.orDie)

/**
 * The model the Worker uses: `modelLayer` over `fetch`.
 *
 * @category layers
 */
export const ModelLive = (options: { readonly production: boolean }) =>
  modelLayer(options).pipe(Layer.provide(FetchHttpClient.layer))

/**
 * What will answer a model call, in the contract's words, for `/api/v1/system/status`.
 *
 * @category converting
 */
export const aiStatusOf = (status: ModelStatus): AiStatus =>
  ModelStatus.match(status, {
    On: ({ model, fallbackModels }) =>
      AiStatus.make({
        available: true,
        provider: "OpenRouter",
        model,
        routes: [AiRoute.make({ provider: "OpenRouter", model, fallbackModels })],
        reason: `Answers come from OpenRouter (${A.join([model, ...fallbackModels], ", then ")}); then the non-AI path.`
      }),
    Off: ({ why, model }) =>
      AiStatus.make({
        available: false,
        provider: "None",
        model,
        routes: [],
        reason: OffReason.match(why, {
          Disabled: () => "AI suggestions are off: AI_ENABLED is set to false.",
          NoKey: () => "AI suggestions are off: no AI key is set."
        })
      })
  })
