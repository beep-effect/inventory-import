---
type: Plan
title: Knowledge app implementation plan
description: A month of the knowledge CLI on a local site, then apps/knowledge screen by screen, then the paired run.
---

# Knowledge app implementation plan

## Launch

Benjamin chose on 2026-12-18 to seed the goal now and build it after the month
([decision](../../explorations/federated-knowledge/decisions/2026-12-18-knowledge-app-is-seeded-now-and-built-after-the-month.md)), on a local site
([decision](../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)). Step 1 starts the month. Steps 3 to 8 wait for
step 2.

## Steps

| # | Step | Status |
| --- | --- | --- |
| 1 | Start the month on a local site: the knowledge routes, the device grant and Benjamin's passkey working locally, the CLI proposing real goal steps, the start date recorded. | todo |
| 2 | After thirty days, read `GetReviewMeasures` from the local store, record it in `history/`, and ask Benjamin about a cap and the paired run's tasks. | todo |
| 3 | Make `apps/knowledge`, bound to `apps/model`, and move the signing page into it. | todo |
| 4 | Build Needs you, the queue of proposals waiting on Benjamin. | todo |
| 5 | Build a step's versions and opening the evidence behind an answer. | todo |
| 6 | Build the pulse of open steps of active goals. | todo |
| 7 | Build the private measures page by harness and model. | todo |
| 8 | Verify every screen in a local browser in all four states, then run the paired run and record its twenty outcomes. | todo |

## Blocker

Steps 3 to 8 wait for the month (step 2). It ends thirty days after step 1 records its start.

## Closeout

Once the work has merged, close the goal in its own pull request and check that
`bun run beep goals done knowledge-app` prints `goals/knowledge-app: complete`.
