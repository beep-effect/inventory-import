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
| 1b | The census is given a quota guard: it reads GitHub's remaining core quota before it starts and refuses, in words, a window whose calls (one listing a hundred runs, one of jobs a run) would take more than half of what is left; `--budget` overrides. The baseline week is run after it lands, in a quiet hour | 1 merged and `main` green | doing |
| 2 | The forced run moves to the merge group: `ci.yml`'s token, mode, force and environment expressions; the `turbo-cache-write` environment admits `gh-readonly-queue/main/*` (through the API while the stack's deploy is held, [#1157](https://github.com/beep-effect/inventory-import/issues/1157), and in `packages/infra` so the two agree); the hook's fingerprint of `ci.yml`. One merged pull request is read for a forced group and a replayed push | nothing | done |
| 3a | The plan, without the workflow: `Partition` and `CiPlan` schemas, the table (each partition naming the rule of `CheckProfile.schema.ts` that says what reaches it, its weight and, where it runs alone, the reason), `bun run beep ci plan` printing the matrix for an event and a change, the derive-again check a job runs, and the law that holds the table to the workspace. `ci.yml` is not touched | 1, for the weights | done |
| 3b | The planned matrix in `ci.yml`: a plan job, the jobs allocated from its output, each deriving the plan again, short work packed by weight, the two aggregates passing a stated skip; the hook reading the table; the fingerprint | 2 and 3a, which change the same file and the table | doing |
| 4 | The cuts: the root laws and the CLI with the catalog's domain, cut in the table by what turbo's kept times show, until no job's work passes 8 minutes at p95 | 3b | todo |
| 5 | The verdict: the census of a week after step 3 in which `main` was green. Over 15 minutes at p95, the overflow question goes to Benjamin | 3, and a week | todo |

## Baseline

Not taken yet. One afternoon is in [report 01](../../explorations/ci-sharding/research/01-where-the-time-goes.md).

## Log

- 2026-12-05. Seeded from the brief. Benjamin: "It matches; graduate and start".
- 2026-12-05. Steps 1 and 2 started, a lane each off `main` (`ci-plan/census`, `ci-plan/merge-group-forces`).
- 2026-12-05. Step 1 merged as #1355 during the admin drain with its run red; #1359 mends `main`'s type check in the census files.
- 2026-12-05. Step 3 split in two so the table and its command can be built while step 2 changes `ci.yml`: 3a started in a lane (`ci-plan/plan-table`).
- 2026-12-05. A seven-day census run from the lane took the account's whole core quota (0 of 5,000 until 19:19 UTC), which every session's gate and watchers share. No census is run again until step 1b gives it a guard.
- 2026-12-05. Step 2's two account settings applied through the API, the stack's deploy being held (#1157), and
  read back at 21:25 UTC. Ruleset 28833065 "merge queue branches": active, include
  `refs/heads/gh-readonly-queue/**/*`, creation and update restricted, the one bypass GitHub Merge Queue's
  integration (262318). A first pattern, `gh-readonly-queue/**`, matched nothing (a trailing `**` does not cross a
  `/`) and a probe branch was created under it; it was deleted and the pattern corrected, live and in
  `packages/infra`. Under the corrected one a push of `gh-readonly-queue/main/probe-764a94aeb` was refused
  ("Cannot create ref due to creations being restricted"). Environment `turbo-cache-write` admits `main` (policy
  69316237) and `gh-readonly-queue/main/*` (69678254). Not yet seen: a merge group created since the ruleset went
  active; if the first one fails to be created, the ruleset is set to `disabled`. #1354 waits for a green `main`.
- 2026-12-05. #1354 merged at 21:34 UTC as 69818ec91, by bypass on Benjamin's word with the evening's merge-all
  (the orchestrator's record), with no merge group. Its own push to `main` is therefore one no group passed, which
  forces and writes as before. Step 2 stays `doing` until one pull request merged through the gate has been read
  for a forced, writing group and a replayed push.
- 2026-12-05. From the check-selection session: `ci census` fails on tbk-worker before any call, its `gh` (2.46)
  having no `--slurp`. Step 1b's pull request is to read pages without it or say the version it needs.
- 2026-12-06. `main` went green at bda63a045 (run 47604922766) and the queue was used again. Merge groups are
  created under ruleset 28833065 (first: run 47606822138). Every group was then cancelled in "The root laws" at
  the job's 15 minutes: a group forces since #1354, and the root laws uncached took 824 s on `main`'s push and
  longer in a group. #1393 gives the job 30 minutes as a stopgap; Benjamin chose that it lands by bypass once
  green, and the queue was emptied meanwhile. Step 4's cut of the root laws is brought forward.
- 2026-12-06. `Census.property.test.ts` ("generate only valid values") failed #1393's run once with "Property
  exhausted": a generator that discards most draws. Step 1b's pull request builds its values by construction.
- 2026-12-06. Step 1b merged at 05:29 UTC as 1287bbd55 (#1390), through a merge group that passed every job. The
  baseline week is still to run, in a quiet hour, with `--budget`.
- 2026-12-06. Step 2 read on #1390, from job durations (the turbo logs were not read). Its merge group, run
  47611530144, ran forced: the CLI with the catalog's domain 632 s, all but the two longest 720 s, the slow tests
  with the data grid 434 s, the root laws 832 s, which is 68 s under the limit of that hour. The queue's push to
  `main`, run 47613314222, replayed: the CLI with the catalog's domain 44 s, the slow tests 101 s, the app's slow
  tests' first half 29 s. Two jobs did not come down with it: the root laws took 525 s and all but the two longest
  319 s on the push, so they hold work the cache does not cover. Step 4 has to find it.
- 2026-12-06. #1393 merged at 07:50 UTC as c4e8877b8: the root laws have 30 minutes until step 4 cuts them, and the
  limit comes back down with that cut. The queue has landed pull requests since (`main` green at 04c4a8920).
- 2026-12-06. Step 3a (#1391) green at b4b90c128 with `main` merged in, and entered the queue at 12:25 UTC.
- 2026-12-09. The census's flaky property test was still in `main` after step 1b: a percentile's time is a
  `Duration` held finite by a filter, and half of the draws of a `Duration` are infinite (run 47648974370, at
  `Census`). #1410 draws the time as whole milliseconds; merged as 25f73fb02, its run green.
- 2026-12-09. Benjamin had every open pull request merged by an admin drain. Step 3a (#1391) merged as 16a7ca79c
  with its run red on two root laws (two spreads of a class instance in `CiPlan.test.ts`, the order of two entries
  in `docs/laws.md`). Benjamin chose that the mend rides the pull request repairing `main`; #1412 carried both
  fixes and merged as b5aa5a2ab, its 27 checks green. The plan log's pull request, #1407, merged as 64515dec6.
- 2026-12-09. Step 4's research lane failed before writing anything, the Claude weekly limit being spent until
  2026-12-12. Not restarted yet.
- 2026-12-09. Step 3b built on branch `ci-plan/planned-matrix`, unrun on this machine (compute hold; hosted CI is the
  check). `ci.yml` has a plan job ("The plan of this run", `ci plan --github HEAD^1`, which also names the main a
  pull request's run tested) and four jobs allocated from its outputs: `laws`, `parts` (every other partition
  "Check, test and build" waits for), `model` and `reason`. Packing is within a job, so no runner's result is shared
  by both required names: on a merge group the plan packs the two reviewers with the catalog's screens and the proofs
  with the search, eleven runners for thirteen partitions. Each runner runs `ci plan --verify` for its partitions
  first. The two required names pass a job the plan skipped and print what it left out. The pre-push hook selects
  from one `ci plan` call. The `LEDGER_BASE` step still names `dual`, `decision-pointers` and `hazards`, which read
  no ledger and replay there from the cache; dropping them is for the check-selection session.
