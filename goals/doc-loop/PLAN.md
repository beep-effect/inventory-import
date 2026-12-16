---
type: Plan
title: "doc-loop, plan"
description: The steps of the doc-loop goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The code hash per export and `bun run beep docs stale` | `doc-standard` | done |
| 2 | The lens, the verdict schema and the verifier | 1 | done |
| 3 | `bun run beep docs loop <package>`, one pull request, run once on a real package | 2 | done [CSV loop](history/2026-12-10-csv-loop.md) |
| 4 | The no-churn rule proved by a second run; `docs/agents.md` | 3 | done |

## Closing note

The stale queue detects code changes per export without a model call. The loop uses that queue to review a package,
verify findings and publish fixes in one pull request. The [CSV run](history/2026-12-10-csv-loop.md) recorded two
confirmed findings and a passing hosted check. The second-run proof showed that unchanged code does not send the same
blocks back through the loop. [The agent guide](../../docs/agents.md) documents the command and its pools.
