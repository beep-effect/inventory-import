# @beep/openai

Call OpenAI's models as a product-neutral Effect language model

## Use

```ts
import * as OpenAi from "@beep/openai/OpenAi"
import * as OpenAiConfig from "@beep/openai/OpenAiConfig"
```

`OpenAi.OpenAiLanguageModelLive` provides `effect/ai`'s `LanguageModel` for the model `AI_OPENAI_MODEL` names, and
`OpenAi.makeOpenAiEmbeddingModelLive(dimensions)` an `EmbeddingModel` with its vector size, both with the key read as
redacted config from `AI_OPENAI_API_KEY`. The `make…Layer` builders leave the client to the caller.

## Boundaries

Layers only; prompts, inputs and what an answer means belong to the caller. The key is never logged or put on a
span. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite; it runs
against an HTTP client double and never calls OpenAI.

## Related docs

- [Entry point](./src/OpenAi.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
