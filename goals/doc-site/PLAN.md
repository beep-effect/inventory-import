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
| 3 | Every module: pages, `.md` twins, the `llms.txt` files | 2 | done |
| 4 | JSON-LD and its graph test | 2 | done |
| 5 | The responsive layout, seen at 390 px and with JavaScript off | 2 | doing |
| 6 | The site in the stack | 3, 4, 5 | doing |

## Hosted verification

The full build emitted 1,226 public module pages and Markdown twins, 38 agent indexes, and 1,264 HTML pages total.
Oxigraph loaded the JSON-LD from every HTML page and found no blank nodes or dangling references.
[Hosted build and graph check](https://github.com/beep-effect/inventory-import/actions/runs/47406899243/job/145299993480)

The same run launched Chromium and started the preview server. The browser test stopped at a harness assertion before
opening the Role module. The revised test still needs hosted proof of the light, dark and 390 px views with JavaScript disabled.

## Deployment

The staging stack declares the public static Worker once `DOCS_PUBLIC_HOSTNAME` names a host in the
`beep-effect.com` zone. The staging workflow reads this value from its environment’s GitHub variable.
The setting awaits Benjamin's deployment authorization.
