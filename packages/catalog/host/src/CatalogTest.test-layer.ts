/**
 * The catalog for tests, with no database: every port on its in-memory twin, and the state they share. This is the
 * model's own `catalogMemory`, named here so a test of the app composes a context's test layer from its host, as it
 * does for access. With no option there is no model and 40 calls a day. And the model's `Suggester` over the real
 * OpenRouter adapter with the driver's scripted model under it, for a test that has no driver of its own.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as AiError from "effect/ai/AiError"

import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import type { ScriptedReply } from "@beep/openrouter/OpenRouterTest"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"

import { SuggesterOpenRouter } from "./Suggester.adapter.ts"

/** The model the scripted driver names when a reply names none. */
const scriptedModel = ModelId.make("scripted/primary")

/** `SuggesterOpenRouter` over the driver's scripted model: the real call path, with no key and no spend. */
const suggesterOver = (replies: ReadonlyArray<ScriptedReply>) =>
  SuggesterOpenRouter.pipe(
    Layer.provide(
      OpenRouterTest.scripted(replies, {
        model: scriptedModel,
        fallbackModels: [],
        // No wait between tries: a test of a busy model does not sit out the policy's backoff.
        policy: ModelPolicy.make({ backoff: Duration.zero })
      }).layer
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
  suggesterNoKey: SuggesterOpenRouter.pipe(Layer.provide(OpenRouterTest.off("NoKey", scriptedModel)))
}
