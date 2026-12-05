---
type: Plan
title: Inventory observability audit plan
description: Set up Grafana MCP, observe synthetic user journeys, fix supported findings and repeat independent review in one pull request.
---

# Inventory observability audit plan

| Step | Work | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Agree the proof environment and register Grafana MCP for the project harnesses. | done | Check the effective launch and a diagnostic query in each harness. |
| 2 | Inventory existing signals, runtime boundaries, telemetry settings, tests and operator queries. | done | Map each surface to its source and verification method. |
| 3 | Exercise representative success, refusal, retry and failure paths. | done | Match the visible result and expected counts to collector queries over the same run. |
| 4 | Fix observed defects and improve the signals needed to explain the journeys. | done | Reproduce findings, then repeat their tests and queries. |
| 5 | Repeat independent codebase review, fixes and repository checks. | doing | The [review record](history/2026-12-04-review.md) contains the zero-finding source reviews. The published head awaits hosted checks. |
| 6 | Publish the single pull request and verify closure. | todo | Record the accepted evidence and run the goal completion command after merge. |

## Current blocker

The [local proof](history/2026-12-04-local-proof.md) records the harness checks, operator journey and collector observations. The [single pull request](https://github.com/beep-effect/inventory-import/pull/1201) holds the code and packet. Hosted verification and the post-merge goal check are pending.
