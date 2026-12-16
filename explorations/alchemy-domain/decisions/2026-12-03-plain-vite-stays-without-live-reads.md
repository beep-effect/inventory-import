---
type: Decision
title: "Plain Vite stays without live reads"
date: 2026-12-03
state: superseded
chose: benjamin
asked: dialog
options:
  - "Say it is limited"
  - "Make live reads work there"
  - "Retire plain Vite dev"
recommended: "Say it is limited"
answer: "Say it is limited"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-plain-vite-answers-live-reads"
---

**Decision:** under plain Vite (`bun run --cwd apps/inventory dev`) the models run in the site Worker's memory, and
a live read, a WebSocket upgrade, is not answered: the server logs "Not an upgradeable ServerRequest". The Match
step enables its column selects and its Review button only once a live read shows the import open, so they stay
disabled there. Under the Alchemy local stack (`bun run dev`) live reads work. What should plain Vite be?

**Answer:** limited, and said so. Plain Vite does not run an import's Match or anything else that waits on a live
read; those are run under `bun run dev`. The note on the in-memory models and the commands page say it.

I chose; the agent recommended the same. The other two were to build live reads for the in-memory models, or to
retire plain Vite as a way to run the app.

**What it changes:** two sentences, one in a code note and one on the commands page. Nothing a person using the
deployed app sees.
