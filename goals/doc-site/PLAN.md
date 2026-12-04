---
type: Plan
title: "doc-site, plan"
description: The steps of the doc-site goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The deferred questions asked: the component export, the view-helper exception to the dual law, Shiki | `doc-standard` | done |
| 2 | `apps/docs` in the workspace, passing `bun run check`, one module page from the model | 1 | doing |
| 3 | Every module: pages, `.md` twins, the `llms.txt` files | 2 | doing |
| 4 | JSON-LD and its graph test | 2 | doing |
| 5 | The responsive layout, seen at 390 px and with JavaScript off | 2 | doing |
| 6 | The site in the stack | 3, 4, 5 | doing |

## Blockers

Hosted CI will check the workspace, build the complete model and reference, load each HTML page's JSON-LD in Oxigraph,
and read the Role module in Chromium with JavaScript disabled. The screenshots cover light, dark and 390 px.

The staging stack declares the public static Worker once `DOCS_PUBLIC_HOSTNAME` names a host in the
`beep-effect.com` zone. The staging workflow reads this value from its environment’s GitHub variable.
The setting awaits Benjamin's deployment authorization.
