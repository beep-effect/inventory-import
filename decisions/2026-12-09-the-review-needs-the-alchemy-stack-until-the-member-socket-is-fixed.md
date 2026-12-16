---
type: Decision
title: "The review's edits need the Alchemy stack until the member socket is fixed"
date: 2026-12-09
state: superseded
chose: orchestrator
asked: delegated
options:
  - "Say so in docs/commands.md and open an issue"
  - "Fix the in-memory member socket now"
recommended: "Say so in docs/commands.md and open an issue"
answer: "Say so in docs/commands.md and open an issue"
decides: goals/fallow-burndown#6
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-plain-vite-answers-live-reads"
---

# The review's edits need the Alchemy stack until the member socket is fixed

**Question.** Under the lightweight `bun run --cwd apps/inventory dev`, the review stays read-only: the member socket
gets a 400 in memory. Fix the socket now, or say so and track it?

**Answer.** The orchestrator, to whom Benjamin delegated the night's decisions, chose the recommendation.
`docs/commands.md` says the review's edits need the Alchemy stack from root `bun run dev`, and issue #1484 tracks
the in-memory socket. The issue says the walkthrough did not rule out plain localhost versus the HTTPS address as
the cause.

**Rationale.** The root `bun run dev` already runs the whole import, so a person following the page is not stuck.
The socket fix is separate work, with its own cause still to find.
