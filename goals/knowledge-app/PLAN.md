---
type: Plan
title: Knowledge app implementation plan
description: A month of the knowledge CLI on a local site, then apps/knowledge screen by screen, then the paired run.
---

# Knowledge app implementation plan

## Launch

Benjamin chose on 2026-12-18 to seed the goal and build it after the month
([decision](../../explorations/federated-knowledge/decisions/2026-12-18-knowledge-app-is-seeded-now-and-built-after-the-month.md)), on a local site
([decision](../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)). Step 1 started the month. Steps 3 to 8 waited for
step 2.

## Steps

| # | Step | Status |
| --- | --- | --- |
| 1 | Start the month on a local site: the knowledge routes, the device grant and Benjamin's passkey working locally, the CLI proposing real goal steps, the start date recorded. | done |
| 2 | After thirty days, read `GetReviewMeasures` from the local store, record it in `history/`, and ask Benjamin about a cap and the paired run's tasks. | dropped |
| 3 | Make `apps/knowledge`, bound to `apps/model`, and move the signing page into it. | dropped |
| 4 | Build Needs you, the queue of proposals waiting on Benjamin. | dropped |
| 5 | Build a step's versions and opening the evidence behind an answer. | dropped |
| 6 | Build the pulse of open steps of active goals. | dropped |
| 7 | Build the private measures page by harness and model. | dropped |
| 8 | Verify every screen in a local browser in all four states, then run the paired run and record its twenty outcomes. | dropped |

## Blocker

None: the goal is dropped.

## Closing note

Dropped on 2026-12-29 by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).

- **What works and stays.** Step 1: the knowledge routes, the device grant and the signing page on a local site, and the
  CLI that proposes a goal step. They came with [knowledge-domain](../knowledge-domain/PLAN.md) and
  [knowledge-surfaces](../knowledge-surfaces/PLAN.md), which are done.
- **What stopped.** The month is no longer waited for or measured, and `apps/knowledge` is not built.
- **How to take it up again.** Record a new answered decision and set the SPEC's `status` to `active`. It also says what
  replaces the thirty days of step 2, since [no goal waits for a date](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).
