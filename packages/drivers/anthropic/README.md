# @beep/anthropic

Call Anthropic's Claude models as a product-neutral Effect language model

## Use

```ts
import * as Anthropic from "@beep/anthropic/Anthropic"
import * as AnthropicConfig from "@beep/anthropic/AnthropicConfig"
import * as AnthropicRepair from "@beep/anthropic/AnthropicRepair"
```

`Anthropic.AnthropicLanguageModelLive` provides `effect/ai`'s `LanguageModel` for the model `AI_ANTHROPIC_MODEL` names,
with its key read as redacted config from `AI_ANTHROPIC_API_KEY`. `AnthropicRepair.generateAnthropicToolJson` makes
one forced tool call on a small model and returns its parameters as JSON text with the provider's usage.

## Boundaries

Layers, plans and the repair call only; the prompts, tools and what an answer means belong to the caller. The key is
never logged or put on a span. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite; no test
calls Anthropic.

## Related docs

- [Entry point](./src/Anthropic.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
