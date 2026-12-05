---
type: Plan
title: "doc-loop, plan"
description: The steps of the doc-loop goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
The [CSV run](history/2026-12-04-verification.md) records the verifier’s verdicts and the repeat on the same package.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The code hash per export and `bun run beep docs stale` | `doc-standard` | done |
| 2 | The lens, the verdict schema and the verifier | 1 | done |
| 3 | `bun run beep docs loop <package>`, one pull request, run once on a real package | 2 | doing |
| 4 | The no-churn rule proved by a second run; `docs/agents.md` | 3 | done |

## Blockers

Step 3 has verification from the apply-only run. Acceptance still requires evidence of publication through the loop and a passing check on the combined pull request.
