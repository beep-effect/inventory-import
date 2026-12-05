/**
 * Configures the model that evaluates source files against repository traits. Pinning the model version keeps
 * evaluations comparable. Generated output, vendored sources and local scratch work are excluded.
 *
 * @packageDocumentation
 */

import * as OpenRouterClient from "@effect/ai-openrouter/OpenRouterClient"
import * as OpenRouterDecisionModel from "@effect/ai-openrouter/OpenRouterDecisionModel"
import * as OpenRouterLanguageModel from "@effect/ai-openrouter/OpenRouterLanguageModel"
import * as Config from "effect/Config"
import * as Layer from "effect/Layer"

import type { TraitsConfig } from "traits"

const layerClient = OpenRouterClient.layerConfig({ apiKey: Config.Redacted("OPENROUTER_API_KEY") })

export default {
  excludes: [
    ".repos/**",
    ".claude/**",
    ".scratch/**",
    "scratchpad/**",
    "**/dist/**",
    "packages/foundation/ui-system/ui/src/components/**",
    "packages/foundation/ui-system/ui/src/hooks/**",
    "packages/foundation/modeling/identity/**",
    "packages/foundation/modeling/schema/**",
    "packages/foundation/modeling/utils/**",
    "packages/foundation/primitive/types/**",
    "**/generated/**",
    "packages/ontology/src/Generated.data.ts"
  ],
  layerDecisionModel: OpenRouterDecisionModel.layer({ model: "perplexity/pplx-decider-v1.2" }).pipe(
    Layer.provide(layerClient)
  ),
  layerLanguageModel: OpenRouterLanguageModel.layer({
    model: "openai/gpt-6.1-sol",
    config: { strictJsonSchema: true, reasoning: { effort: "low" } }
  }).pipe(Layer.provide(layerClient))
} satisfies TraitsConfig
