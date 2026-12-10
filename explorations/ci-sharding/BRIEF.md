---
type: Brief
title: Brief
description: "One goal, ci-plan: a census that judges CI at 15 minutes p95 with queue time counted, the forced run moved from main's push to the merge group, a plan job with a partition table so a job a change cannot reach takes no runner, and the two longest jobs cut at an 8-minute ceiling."
---

# Brief

## Problem

A CI run has two waits ([report 01](research/01-where-the-time-goes.md)). With a runner free for every job it answers
in nine to ten minutes, as long as its two longest jobs. In a burst it does not: on 2026-12-05 between 12:00 and
13:00 UTC, 34 pushes reached `main` and a run took 86 to 91 minutes of which at most ten were work. The rest was the
wait for one of the organization's 60 hosted runners, which this repository shares with beep-effect.

Benjamin asked for sharding as beep-effect has it. A shard is one more job: it shortens the first wait and lengthens
the second, and the second was nine times the first. What beep-effect's sharding rests on is a plan that allocates
only the jobs a change needs, and that is the part this repository lacks. Each merged pull request costs three runs
of 13 jobs here, every job takes a runner to learn whether it has work, and main's push repeats, forced, what its
merge group passed.

Eight decisions, all answered on 2026-12-05 ([decisions](decisions/)), make the plan below.

## Appetite

One goal of four steps, about a week of agent work. Steps 1 and 2 are a day each and stand on their own; step 3 is
the build; step 4 is small once step 3 exists. A week of runs after step 3 is the census that judges it.

## Sketch

### 1. The census

`bun run beep ci census` reads a window of `ci.yml` runs through `gh` and prints, for each event and each job: runs,
the wait for a runner and the work at p50 and p95, and, for the two required names, the time from the run being made
to the name's answer. It reads GitHub's own history, so the baseline is the week before the goal started and nothing
waits for data. It is the one judge of the target
([15 minutes at p95](decisions/2026-12-05-fifteen-minutes-at-p95.md)) and of the ceiling
([8 minutes of work](decisions/2026-12-05-a-job-is-cut-past-eight-minutes.md)), and it reports a red `main`'s share
apart, so reruns are not laundered into the percentiles.

### 2. The forced run moves to the merge group

[Decision](decisions/2026-12-05-the-merge-group-forces-and-writes.md). A `merge_group` run passes `--force` and
writes the shared cache; a push to `main` whose commit a group passed reads it and replays. The four expressions of
`ci.yml` that say "a push to main" for the token, the mode, the force and the environment change together, and the
`turbo-cache-write` environment admits `gh-readonly-queue/main/*` beside `main`. A push to `main` that no group
passed still forces and writes, a release branch's push keeps reading, and a ruleset first keeps
`gh-readonly-queue/` branches to the queue
([decision](decisions/2026-12-05-only-the-merge-queue-creates-its-branches.md)). Shown by one merged pull request:
its group's jobs ran forced, and its push's jobs replayed every task.

### 3. The plan job and the partition table

[Decision](decisions/2026-12-05-a-plan-job-and-a-partition-table.md). Schema first: a `Partition` (its name, the
tasks or packages it runs, its weight in seconds, the reason if it runs alone) and a `CiPlan` (the partitions a run
allocates and, for each left out, why). The table is data in the CLI beside `CheckProfile.schema.ts`; each partition
names the rule of that file's table of jobs that says what reaches it. `bun run beep ci plan` reads the event and the change (`beep check profile`'s rules, unchanged) and
publishes the matrix; a pull request allocates the partitions its change reaches, a merge group and a push all of
them. Each allocated job derives the plan again and fails if a partition with work was left out. The two aggregate
jobs keep the required names and pass a stated skip.

Short work is packed by weight up to the ceiling
([decision](decisions/2026-12-05-short-work-is-packed-by-weight.md)); the fold, the sample of mutants and the
reasoner stay alone, each with its reason in the table. A law in `bun run check` holds the table to the workspace:
every package and every CI task is in exactly one partition, and a weight older than the census allows is refused.

The pre-push hook already projects the workflow's jobs (`PrePushPlan.task.ts`, held to `ci.yml` by fingerprints in
`PrePushWorkflows.data.ts`). It reads the same table, so the hook and CI select from one source.

### 4. The two longest jobs are cut

At the 8-minute ceiling the census names the root laws (up to 600 s) and the CLI with the catalog's domain (up to
582 s). Each is cut by what turbo's kept times show (`turbo-runs-*`): the CLI's tests into Vitest shards and the
catalog's domain to a partition of its own; the root laws into two groups by weight. The cut is a change to the
table, not to the workflow.

### After a week

The census is run over the week after step 3. If the required check's p95 is over 15 minutes, the question of
beep-effect's overflow pool goes to Benjamin with the census beside it
([decision](decisions/2026-12-05-fewer-jobs-first-overflow-if-missed.md)); it is spend, and his to start.

## Rabbit holes

- **The hop.** The plan job is a runner and an install before any work starts, about 40 s on every run. beep-effect
  fetches a prebuilt binary to avoid the install; here the plan job uses the same install as every job first, and a
  binary is a later step only if the census shows the hop matters.
- **A plan that leaves work out is a check that did not run.** The re-derivation in each job and the law over the
  table are the guard; neither is optional, and the first is shown by a test that removes a partition from a plan.
- **A group that never lands writes the cache.** Its results are keyed by their inputs, so a result is true for the
  tree that made it whether or not the group merged. The token reaches code that passed a pull request's checks and
  was queued through the gate, as main's push does today, one step earlier.
- **The GitHub stack's deploy is held** ([#1157](https://github.com/beep-effect/inventory-import/issues/1157)). The
  environment's branch rule is changed through the API, as the merge queue's width was, and the stack's declaration
  is changed with it so the two agree when the deploy is released.
- **Job names.** The names in the list of checks become partition names. [change-taxonomy](../change-taxonomy/README.md)
  has an open question on job names; the table takes its answer if there is one by step 3, and otherwise keeps
  today's names for today's jobs.
- **A red `main`.** Three of 155 runs passed on the afternoon measured. Nothing here repairs that, and no number of
  this goal is read from a window in which `main` was red without saying so.

## No-gos

- No check, law, test or proof removed, loosened or moved to a later tier.
- No self-hosted runner and no paid plan in this goal.
- No change to the merge queue's width: it is [check-footprint](../../goals/check-footprint/SPEC.md)'s step 11.
- No change to what the pre-push hook covers, and none to the two required names.
- No new workflow file and no script: every step is a command of the repository's CLI
  ([commands-only](../../docs/standards/commands-only.md)).
- No shard past what the ceiling asks for.

## Map

One goal, `ci-plan`.

| Part | Existing code or NET-NEW |
| --- | --- |
| The census command | NET-NEW command in `packages/tooling/tool/cli/src/commands/Ci/`; `CiGitHub.service.ts` already lists runs through `gh` |
| The forced run at the merge group | `.github/workflows/ci.yml` (the token, mode, force and environment expressions); `packages/infra/src/TurboCache.rules.ts` and `GitHub.stack.ts`; `PrePushWorkflows.data.ts` for the fingerprint |
| `Partition` and `CiPlan` schemas, the table | NET-NEW; each partition names a rule of the table of jobs in `Check/CheckProfile.schema.ts` |
| `beep ci plan` | NET-NEW command; reads the change through `Check/CheckProfile.command.ts`'s rules |
| The planned matrix in the workflow | `.github/workflows/ci.yml`, its 13 jobs and two aggregates |
| The law over the table | NET-NEW law beside `Laws/WorkflowFingerprints.check.ts` |
| The hook reads the table | `Ci/PrePushPlan.task.ts`, `Ci/PrePushWorkflows.data.ts` |
| The cuts | the table; `SLOW_SHARD` in the app is the existing way a package's tests are cut |

**First slice:** steps 1 and 2 together. The census prints the baseline week, and one merged pull request shows its
group forced and its push replayed. That alone takes a third of a merged pull request's work off the runners.

**Later, when the census after step 3 misses 15 minutes:** the overflow pool, by Benjamin's word.
