/**
 * The catalog for tests, with no database: every port on its in-memory twin, and the state they share. This is the
 * model's own `catalogMemory`, named here so a test of the app composes a context's test layer from its host, as it
 * does for access. With no option there is no model and 40 calls a day. And the model's `Suggester` over the real
 * OpenRouter adapter, for a test that has no driver of its own: with the driver's scripted model under it, or with the
 * driver's real client over canned HTTP completions and server errors.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AiError from "effect/ai/AiError"

import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import type { ScriptedReply } from "@beep/openrouter/OpenRouterTest"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"

import { SuggesterOpenRouter } from "./Suggester.adapter.ts"

/** The model the scripted driver names when a reply names none. */
const scriptedModel = ModelId.make("scripted/primary")

/** No wait between tries: a test of a busy or failing model does not sit out the policy's backoff. */
const noWait = ModelPolicy.make({ backoff: Duration.zero })

/** `SuggesterOpenRouter` over the driver's scripted model: the real call path, with no key and no spend. */
const suggesterOver = (replies: ReadonlyArray<ScriptedReply>) =>
  SuggesterOpenRouter.pipe(
    Layer.provide(
      OpenRouterTest.scripted(replies, {
        model: scriptedModel,
        fallbackModels: [],
        policy: noWait
      }).layer
    )
  )

/** Run the driver's HTTP client against a fresh local response for each attempt. */
const suggesterOverHttp = (respond: () => Response) =>
  SuggesterOpenRouter.pipe(
    Layer.provide(
      OpenRouterTest.overHttp(
        OpenRouterSettings.make({ model: scriptedModel, apiKey: O.some(Redacted.make("synthetic-openrouter-key")) }),
        respond,
        noWait
      )
    )
  )

/**
 * The catalog's test layers.
 *
 * @category constants
 */
export const CatalogTest = {
  /** Every port in memory. Pass `answerer` for a scripted model, `calls` for what is left of the day's allowance. */
  memory: catalogMemory,
  /** The twins' shared state: what a test reads to see what a handler stored. */
  state: CatalogMemoryRef,
  /** A scripted model for `memory({ answerer })`. */
  scripted: Answerer.scripted,
  /** The model `suggesterAnswering` names as the one that answered. */
  suggesterModel: scriptedModel,
  /** `Suggester` over the OpenRouter adapter, its model sending `text` as its whole reply to every try. */
  suggesterAnswering: (text: string) => suggesterOver([{ text, modelId: O.none() }]),
  /** `Suggester` over the OpenRouter adapter, its model rate-limited at every try. */
  suggesterBusy: suggesterOver([
    AiError.make({ module: "CatalogTest", method: "generateText", reason: AiError.RateLimitError.make({}) })
  ]),
  /** `Suggester` over the OpenRouter adapter with no key set. */
  suggesterNoKey: SuggesterOpenRouter.pipe(Layer.provide(OpenRouterTest.off("NoKey", scriptedModel))),
  /** The HTTP client receives a completion whose message contains the supplied model output. */
  suggesterHttpAnswering: (text: string) =>
    suggesterOverHttp(() =>
      Response.json({
        id: "gen-suggestions",
        object: "chat.completion",
        created: 1,
        model: scriptedModel,
        system_fingerprint: null,
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: text } }],
        usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 }
      })
    ),
  /** The HTTP client receives OpenRouter's error body with status 500 on every attempt. */
  suggesterServerError: suggesterOverHttp(() =>
    Response.json({ error: { code: 500, message: "Internal Server Error" } }, { status: 500 })
  )
}
