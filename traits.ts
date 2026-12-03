/**
 * What the Traits server reads when an agent's session starts it (`.mcp.json`, `.codex/config.toml`): the model that
 * judges a file against the rules in `.agents/traits/`, and the files it never reads. The decision model is named by
 * its version because it answers the same on every call; the setup guide's default does not
 * (explorations/traits/research/03-why-the-trial-missed.md). `docs/standards/traits.md` says what a trait is for.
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
