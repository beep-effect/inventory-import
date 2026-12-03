---
type: Decision
title: "a metrics file is public and has a key"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/PLAN.md), by the fix lane of step 8. He was asked by
dialog, with the recommended option first, and chose it.

`packages/drivers/openrouter/src/OpenRouter.metrics.ts` has no key, and nothing outside the package reads it. PS-14
sends such a file under `internal/`; the metrics law allows `Metric.counter` only in a file ending `.metrics.ts`; and
PS-12 forbids a kind ending inside `internal/`. The three cannot all hold.

- Question: what happens to the file?
- Answer: "Give it a key (Recommended)": `"./OpenRouterMetrics"`, as catalog-host opens `Upload.metrics.ts` as
  `./UploadMetrics`. A metrics file is public.
- Rationale: it names what the app measures, which is fair surface, and no law changes. Rejected:
  "internal/metrics.ts, law follows" (a carve-out in the metrics law) and "Named exception".
- Lands with: goals/public-surface, step 8; [internals.md](../../../docs/standards/internals.md) PS-14 says it at
  the goal's close.
- Reverse: move it under `internal/` and have the metrics law accept the path.
