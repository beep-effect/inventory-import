---
type: Plan
title: Find a public import for a caller — plan
description: Provide bounded text and JSON lookup for public modules and compare agent results against ordinary repository search.
---

# Find a public import for a caller

[Acceptance checks](SPEC.md#acceptance) define the evidence for each step.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Freeze the task set, baseline and scoring method. | Include exact, pattern, ambiguous, forbidden, missing, renamed, private and cold-cache cases. | Resolver proof | done [protocol](history/2026-12-16-protocol.md) |
| 2 | Join current public paths to documentation and caller checks. | Fixtures resolve legal candidates and explain exclusions. | 1 | done |
| 3 | Expose concise text and stable JSON with tests for stale data. | Both formats agree after each source or policy mutation. | 2 | done |
| 4 | Run paired sessions in randomized order and retain raw outcomes. | Report failures and latency separately for cold and warm runs. | 3 | done [sessions](history/2026-12-16-sessions.md) |
| 5 | Publish the measured recommendation and CLI usage. | The recommendation follows the safety, accuracy and efficiency criteria. | 4 | done [results](history/2026-12-16-results.md) |
| 6 | Record results and remaining limitations in history, check the criteria, close the plan and merge the closeout. | After merge, `bun run beep goals done package-lookup` prints `goals/package-lookup: complete`. | 1–5 | todo |

## Current blocker

Wait for the merged [consumer resolution proof](../package-manifests/PLAN.md). The full metadata migration is independent.
