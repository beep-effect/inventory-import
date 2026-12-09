---
type: History
title: "type-aware-lint: CI's lint refuses the untyped four, and what the typed law costs on a runner"
description: A draft pull request planting one site of each untyped rule failed CI's lint on all four; the typed law ran uncached in 58.2 s on a CI runner, beside the two typed laws that were already there.
---

# CI's proof and the law's cost

## The untyped four fail CI's lint

Draft pull request #1461 added one site of each untyped rule to a new file in `packages/infra`, on `main` at
`057db66dd`, and was closed without merging once its run reported. CI's lint for the package, in the job "Check, test
and build (all but the two longest)" of
[run 48288297347](https://github.com/beep-effect/inventory-import/actions/runs/48288297347/job/148249164759),
refused all four:

```text
src/PlantedSites.rules.ts:6:7: Variable 'unread' is declared but never used. Unused variables should start with a '_'.
src/PlantedSites.rules.ts:7:26: Unnecessary escape character ':'
src/PlantedSites.rules.ts:8:26: This number literal will lose precision at runtime.
src/PlantedSites.rules.ts:9:53: Redundant double negation
```

## The typed law's cost on a CI runner

Pull request #1450's run on its last head,
[run 48277993422](https://github.com/beep-effect/inventory-import/actions/runs/48277993422), job "The root laws",
ran the three typed laws uncached (turbo's run summary, `turbo-runs-laws`, each task's start and end):

| Task | Cache | Wall |
| --- | --- | --- |
| `typed-lint:check` | miss | 58.2 s |
| `misused-spread:check` | miss | 59.4 s |
| `deprecated:check` | miss | 94.2 s |

The job runs its laws ten at once (`--concurrency=10`), so a law's wall time there is longer than alone: the same
law took 12.5 to 20.4 s on tbk-worker ([typed law](2026-12-09-typed-law.md),
[two more rules](2026-12-09-typed-law-more.md)). The SPEC's estimate, about 30 s, was for a run alone.

CI records memory for the whole job, not for one task: that job peaked at 13.6 GiB private across 54 processes. So
the law's peak memory was measured on tbk-worker, not on a runner: 1.6 to 1.8 GB a run, against the estimate of about
1.7 GB. That was accepted as the evidence for the SPEC's acceptance line
([decision](../../../explorations/ideal-architecture/decisions/2026-12-09-the-typed-laws-memory-is-measured-on-tbk-worker.md)).

When none of its inputs changed, turbo replays the law and it costs nothing.
