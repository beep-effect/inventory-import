---
type: Plan
title: "ci-plan, plan"
description: The steps and current status of ci-plan.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/ci-sharding/BRIEF.md) gives the sketch.
One pull request a step; steps 1 and 2 are the first slice and may land in either order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The census: `bun run beep ci census` over a window of `ci.yml` runs, per event and per job, wait and work at p50 and p95, and the time to each required name's answer. The baseline of the week before step 2 is written here | nothing | doing |
| 2 | The forced run moves to the merge group: `ci.yml`'s token, mode, force and environment expressions; the `turbo-cache-write` environment admits `gh-readonly-queue/main/*` (through the API while the stack's deploy is held, [#1157](https://github.com/beep-effect/inventory-import/issues/1157), and in `packages/infra` so the two agree); the hook's fingerprint of `ci.yml`. One merged pull request is read for a forced group and a replayed push | nothing | doing |
| 3 | The plan: `Partition` and `CiPlan` schemas, the table, `bun run beep ci plan`, the planned matrix in `ci.yml` with each job deriving the plan again, short work packed by weight, the law over the table, and the hook reading the table | 1, for the weights | todo |
| 4 | The cuts: the root laws and the CLI with the catalog's domain, cut in the table by what turbo's kept times show, until no job's work passes 8 minutes at p95 | 3 | todo |
| 5 | The verdict: the census of a week after step 3 in which `main` was green. Over 15 minutes at p95, the overflow question goes to Benjamin | 3, and a week | todo |

## Baseline

Not taken yet. One afternoon is in [report 01](../../explorations/ci-sharding/research/01-where-the-time-goes.md).

## Log

- 2026-12-05. Seeded from the brief. Benjamin: "It matches; graduate and start".
- 2026-12-05. Steps 1 and 2 started, a lane each off `main` (`ci-plan/census`, `ci-plan/merge-group-forces`).
