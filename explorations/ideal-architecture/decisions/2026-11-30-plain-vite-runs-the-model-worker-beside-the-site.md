---
type: Decision
title: "Plain Vite runs the model's Worker beside the site"
date: 2026-11-30
state: superseded
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data"
---

Superseded the same day by
[2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md](2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md):
`bun run dev` starts Alchemy's stack instead, and this one was never built.

Plain `bun run dev` (Vite alone) hosted the models in memory, inside the request that called them, so a change made
in one tab never reached another without a reload: workerd resumes a fiber only in the request that started it, and
refuses a WebSocket send from another request. Three ways out were offered: a model Worker beside plain Vite, polling
kept as it was (#405), or `bun run dev` moving to Alchemy's stack.

I chose an auxiliary model Worker beside plain Vite, #405's polling deleted, proved with two tabs. The agent
recommended the same.
