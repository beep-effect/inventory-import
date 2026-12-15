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
| 5 | The responsive layout, seen at 390 px and with JavaScript off | 2 | done |
| 7 | Apply the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) to step 6. The step owner deploys outside production and verifies staging. A production release still requires Benjamin. | Step 6 keeps dependencies 3, 4 and 5 | done |
| 6 | The site in the stack | 3, 4, 5 | doing |

## Verification pending

Step 2 needs the hosted workspace checks. For step 6, [Benjamin chose workers.dev only](https://github.com/beep-effect/inventory-import/pull/1940).
After a merge to `main`, verify the automatic staging deploy and fetch the index, a module, its Markdown
twin and the agent indexes on the isolated account. The [earlier deployment history](history/2026-12-04-verification.md#deployment)
predates the cutover. Leave the custom hostname unset and DNS unchanged.
