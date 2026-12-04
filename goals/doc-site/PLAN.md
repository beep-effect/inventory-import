---
type: Plan
title: "doc-site, plan"
description: The steps of the doc-site goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`. Nothing is built yet.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The deferred questions asked: the component export, the view-helper exception to the dual law, Shiki | `doc-standard` | done |
| 2 | `apps/docs` in the workspace, passing `bun run check`, one module page from the model | 1 | doing |
| 3 | Every module: pages, `.md` twins, the `llms.txt` files | 2 | done |
| 4 | JSON-LD and its graph test | 2 | done |
| 5 | The responsive layout, seen at 390 px and with JavaScript off | 2 | doing |
| 6 | The site in the stack | 3, 4, 5 | doing |

## Blockers

Waits on `doc-standard`. Step 6's deploy is Benjamin's to ask for.
