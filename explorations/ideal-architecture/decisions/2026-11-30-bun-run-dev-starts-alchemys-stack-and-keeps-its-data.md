---
type: Decision
title: "`bun run dev` starts Alchemy's stack, and keeps its data across restarts"
date: 2026-11-30
state: answered
governs:
  - packages/infra/src/InventoryLocal.stack.ts
  - apps/inventory/src/server/Models.service.ts
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-plain-vite-answers-live-reads#nothing is pushed live under plain Vite"
---

This replaces my earlier pick, a model Worker beside plain Vite
([2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md](2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md)),
knowing it does. Two questions, in a dialog. I chose; the agent recommended the same, each time.

- What does `bun run dev` start? Options: "dev starts Alchemy's stack (Recommended)"; "A model Worker beside plain
  Vite". Answer: Alchemy's stack, the site's Worker under Vite and the model's Worker with its Durable Objects beside
  it, as deployed: one dev path, two tabs see each other's changes live, about a 16 s start, the site on 1337 (the
  next free port when 1337 is taken). #405's polling goes; plain Vite (`bun run --cwd apps/inventory dev`) still
  starts, with the models in memory and nothing pushed live.
- What happens to local data on a restart? Options: "Keep data across restarts (Recommended)"; "Start empty each
  time". Answer: kept. The local database's record is kept in Alchemy's state on disk, and the two Workers get fixed
  names, so their Durable Objects' records are found again; all of it under `.alchemy/`, git-ignored. The sign-in
  secret is read from the app's git-ignored `.dev.vars` and held in memory only, never in Alchemy's state, a log or
  a pull request: in-process memory is fine, the state file on disk holding it in plain text was the concern.

`bun run dev:alchemy` stays the fresh stack, empty on every start, which the two-reviewers journey starts.
