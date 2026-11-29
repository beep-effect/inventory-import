---
type: Plan
title: "fallow, plan"
description: The steps of the fallow goal in two pull requests, their status, and the numbers measured along the way.
from: explorations/fallow
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/fallow/BRIEF.md) holds the sketch.
Status is `todo`, `doing` or `done`. Pull request 1 is built on the branch `explore/fallow`.

| # | Step | PR | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Pin `fallow` and `fallow-similar-code` 3.51.0 in the root catalog | 1 | nothing | todo |
| 2 | `.fallowrc.jsonc` from research 01 §9, with the `workspaces` globs narrowed instead of the package ignores; re-measure | 1 | 1 | todo |
| 3 | Skills in `.agents/skills` with links; MCP server in `.mcp.json`; a row in `docs/agents.md` | 1 | 1 | todo |
| 4 | `fallow.yml` on pull requests, advisory | 1 | 2 | todo |
| 5 | Nightly mutation and similar-code jobs; time one run of each | 1 | 2 | todo |
| 6 | Badge job and `badges` branch; README link | 1 | 2 | todo |
| 7 | Delete the confirmed-unused files and dependencies | 2 | PR 1 merged | todo |
| 8 | Break the value cycles; allow `Otlp` ↔ `Telemetry` with its reason | 2 | PR 1 merged | todo |
| 9 | Type-aware coverage: all 26 projects; `type-aware-require` in the Action | 2 | PR 1 merged | todo |
| 10 | Gate on new dead code, dependency and cycle findings | 2 | 7 to 9 | todo |

Benjamin's: running `fallow similar-code setup --local` once on DankStation (decision 6). The `workflow_dispatch`
runs of step 5 and the first run of step 6 need the workflows on `main` or a push of the branch, so they happen after
PR 1 is pushed.
