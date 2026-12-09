---
type: Decision
title: "A cache token that cannot be read never stops a check"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Run on the local cache and say so"
  - "Stop the run, as today"
recommended: "Run on the local cache and say so"
answer: "Run on the local cache and say so"
---

Question: a check run stops with "Could not read the cache token" when 1Password does not answer
([the runner's entry points](../../../goals/check-footprint/history/2026-12-04-the-entry-points.md)). With every
agent on every machine reading a token, what does a run do when the token cannot be read?

Answer: it runs on the local cache and says so, in one line that names why the remote cache was skipped.
`bun run beep cache status` gives the same reason. "I chose; the agent recommended the same."

Rationale: a 1Password outage or rate limit would otherwise stop every agent's checks on every machine at once.
The cost is a slow run that nobody notices, which the line and the status command are there to show. Rejected:
stopping the run, as the runner does today.

Reverse: the runner fails again when the reference cannot be read.
