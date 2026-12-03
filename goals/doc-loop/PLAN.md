---
type: Plan
title: "doc-loop, plan"
description: The steps of the doc-loop goal and their status.
from: explorations/documentation
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`. Nothing is built yet.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The code hash per export and `bun run beep docs stale` | `doc-standard` | todo |
| 2 | The lens, the verdict schema and the verifier | 1 | todo |
| 3 | `bun run beep docs loop <package>`, one pull request, run once on a real package | 2 | todo |
| 4 | The no-churn rule proved by a second run; `docs/agents.md` | 3 | todo |

## Blockers

Waits on `doc-standard`.
