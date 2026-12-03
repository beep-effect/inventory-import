---
type: Reference
title: "Schema and unions, census of packages/drivers/openrouter"
description: The 3 places the census of 2026-11-30 found in packages/drivers/openrouter, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `packages/drivers/openrouter`

Read at `739d05b0`. Paths are from `packages/drivers/openrouter/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | U7 | C28 | `src/OpenRouter.schema.ts:333` | Trouble / troubleForReason | `type Trouble = { trouble: ModelTrouble; retryable: boolean }` is a schema-less record duplicating ModelUnavailable's fields; troubleForReason (292-313) builds these literals and plan.ts:157-158 and 160 copy them into ModelUnavailable.make. | Have troubleForReason return ModelUnavailable.make({...}) directly (a static `ModelUnavailable.fromAiError` in OpenRouter.errors.ts), or an S.Opaque Trouble struct whose fields ModelUnavailable sprea… | S |  | moved |  |
| 2 | U3 | C28 | `src/OpenRouter.test-layer.ts:52` | ScriptedReply | Exported test-support union `{ text; modelId } \| { hang: true } \| AiError.AiError` with no tag or schema, branched in generateText (lines 129-139) by `"hang" in reply.value` / `"text" in reply.value` probes with AiError as the fall-through. | Data.taggedEnum<ScriptedReply>({ Text: { text, modelId }, Hang: {}, Fail: { error: AiError } }) with ScriptedReply.$match in generateText (in-memory test script, never crosses a boundary) | L |  | kept | `ScriptedReply` is the scripts of about twenty test files in catalog-domain and the app; a `Data.taggedEnum` would rewrite each script, and the reply never crosses a boundary |
| 3 | T5 |  | `src/internal/plan.ts:183` | ask | The derived fact `fallback` is computed inline as `A.some(options.fallbackModels, (fallback) => Str.startsWith(fallback)(model))`, comparing the provider-reported ModelName with configured ModelId prefixes, instead of a rule beside ModelAnswered/ModelName. | A static beside the schema per SF-8, e.g. `ModelName.isFallbackOf(fallbackModels)` or `ModelAnswered.from({ model, fallbackModels, usage })` in OpenRouter.schema.ts | S |  | moved |  |
