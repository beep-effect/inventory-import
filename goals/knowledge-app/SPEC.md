---
type: Goal
title: See and rule on knowledge in its own app after a month of real use
description: After a month of the knowledge CLI on real goal steps, run locally, build apps/knowledge (queue, versions, pulse, opening evidence, private measures, the signing page) and a paired run against memory-off.
status: dropped
from: explorations/federated-knowledge
---

# See and rule on knowledge in its own app after a month of real use

**Dropped on 2026-12-29** by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md). The
[closing note](PLAN.md#closing-note) says what stays and how to take it up again. The text below is as it was.

## Objective

Give Benjamin one place to see what his agents claim about goal steps and to rule on it: a queue of proposals that
need him, a step's versions over time, a pulse of open steps, the evidence behind each answer, and a private page
of numbers per harness and model. First comes a month of real use through the CLI, which measures his review load;
then a paired run checks whether reading accepted claims helps agents more than it hurts them.

This is the third goal in the [brief](../../explorations/federated-knowledge/BRIEF.md#appetite). Its scope is in the
[phased plan](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md#goal-3-goalsknowledge-app). It was seeded on
2026-12-18, and its build waits for the month
([decision](../../explorations/federated-knowledge/decisions/2026-12-18-knowledge-app-is-seeded-now-and-built-after-the-month.md)). The
[plan](PLAN.md) tracks it.

## Non-goals

Teams, roles beyond an organization admin, exports, retrieval and vectors, a write MCP tool, injection at session
start, an offline queue, bulk accept, and numbers per agent on the pulse. No staging or production deploy: the
project runs locally ([decision](../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)). A queue cap is not built
unless the month's measures lead Benjamin to choose one
([D18](../../explorations/federated-knowledge/decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md)).

## Constraints

- No screen of `apps/knowledge` is built before the month's measures exist: thirty days of real proposals and
  rulings on a local site, read with `GetReviewMeasures`.
- The month runs on a local site on DankStation, whose store is kept for the whole month
  ([decision](../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)).
- `apps/knowledge` is a new app bound to `apps/model`, separate from the inventory app
  ([D05](../../explorations/federated-knowledge/decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md)). It is built from `@inventory/ui`
  under `docs/ui.md`, and the signing page moves into it. `create-package` makes no app, so how the app is
  made is asked before its first step.
- The pulse shows work items only and counts the open steps of active goals
  ([decision](../../explorations/federated-knowledge/decisions/2026-12-09-the-pulse-counts-open-steps-of-active-goals.md)). Rates per harness and model
  are on a separate page for Benjamin
  ([D19](../../explorations/federated-knowledge/decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md)).
- Agents read accepted claims only when they ask
  ([D15](../../explorations/federated-knowledge/decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)). The paired run compares the
  same tasks with the reads and without, and the live gating eval runs beside it
  ([decision](../../explorations/federated-knowledge/decisions/2026-12-10-the-gating-eval-runs-offline-then-live.md)).

## Acceptance

- [ ] The month: a local site served proposals and rulings on real goal steps for thirty days, and its measures
  (`GetReviewMeasures`: queue age, minutes per ruling, counts by harness and model) are recorded in
  `history/`.
- [ ] Hosted CI is green on `apps/knowledge`.
- [ ] Each screen (Needs you, a step's versions, Pulse, opening evidence, private measures, signing) was seen in a
  local browser in all four states (loading, empty, error, data), recorded in `history/`.
- [ ] The paired run's twenty task outcomes (rescues and regressions, with the reads and without) are recorded in
  `history/`.

## Open, Benjamin's

- **The paired run's tasks** (product requirements, open question 4): twenty real goal steps drawn from the month,
  each run once with the reads and once without (recommended), or twenty synthetic tasks on the T-17 fixture.
  Asked when the month ends.
- **A queue cap**: asked on the month's measures
  ([D18](../../explorations/federated-knowledge/decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md)).
- **How `apps/knowledge` is made**, as an app with no deploy: asked before step 3.

## Decisions

- [knowledge-app is seeded now and built after the month](../../explorations/federated-knowledge/decisions/2026-12-18-knowledge-app-is-seeded-now-and-built-after-the-month.md)
- [The month runs locally](../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)
- [The app is a new app, apps/knowledge](../../explorations/federated-knowledge/decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md)
- [The review load is measured before it is capped](../../explorations/federated-knowledge/decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md)
- [Per-agent numbers are on a private page](../../explorations/federated-knowledge/decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md)
- [Agents read accepted claims only when they ask](../../explorations/federated-knowledge/decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)
- [The pulse counts open steps of active goals](../../explorations/federated-knowledge/decisions/2026-12-09-the-pulse-counts-open-steps-of-active-goals.md)
