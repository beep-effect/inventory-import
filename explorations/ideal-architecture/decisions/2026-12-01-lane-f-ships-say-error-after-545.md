---
type: Decision
title: "Lane f ships in two pull requests, the client's SayError lines after #545"
date: 2026-12-01
state: answered
---

Census lines 4 to 12 of `packages/client` are all in `SayError.rules.ts`, which #545 (reference-grade step 6,
access-host) also changes. Asked by dialog on 2026-12-01, in schema-and-unions lane f. Benjamin delegated this
decision to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

Lane f's first pull request holds everything outside `SayError.rules.ts` and merges when green. The nine SayError lines
are a second pull request, from `main` once #545 has merged.

The other choice was one pull request held until #545 merged.
