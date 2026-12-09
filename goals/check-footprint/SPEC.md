---
type: Goal
title: "check-footprint"
description: The checks a workstation and CI run for this repository, measured for time, memory and repeated work, then made to cost about half as much, so that many agents checking at once no longer take the machine, with nothing checked less than it is now.
status: active
from: explorations/ideal-architecture
---

# `check-footprint`

Benjamin asked on 2026-12-04: "Local checks that run on pre-push hooks & checks generally that run locally & in CI
have been taking a very long time & have been using a lot of memory. Earlier my workstation was basically unusable
[...] I had a lot of agents running but I think we can do a better-job of managing compute & optimizing our checks
for performance & memory footprint. Many such strategies are employed in [beep-effect]. I want you to explore what
I'm talking about & open a new goal packet to perform a comprehensive CI, Quality check audit & turbo.json
performance & efficiency audit & help improve the speed & memory foot print of those checks, ci jobs, etc."

Not graduated from a brief: he asked for it by name. The exploring is done and is in [AUDIT.md](AUDIT.md), with every
number and where it comes from. [ci-speed](../ci-speed/SPEC.md) made a CI run answer sooner by splitting its jobs
and is done; this goal is about what a check costs, on the workstation first.

## Objective

Today, measured on 2026-12-04:

- A `git push` runs the pre-push hook for 28 to 33 minutes, about 680 tasks, and replays none of them.
- A check on the workstation replays a third of its tasks; a pull request's CI replays 3%.
- 101 tasks run on every check whatever changed.
- Nothing bounds a check's memory, and nothing was ever measured of it. On 2026-12-03 and 04 the workstation's
  48 GiB of swap was full for eight hours and its available memory fell to 8.7 GiB.

When the goal is done:

1. **Known.** Every check run on the workstation leaves a record of its wall time, its CPU time and the peak memory
   of its processes, and the plan holds a baseline taken before any change.
2. **Bounded.** However many agents check and push at once, the checks leave the host its memory and its swap, and
   leave nothing behind when they end or are killed.
3. **About half.** A push, a warm `bun run check` and a `check:changed` each take at most half of what the
   baseline measured, and a pull request's CI uses fewer runner-minutes and waits less for a runner.

## Non-goals

- No check, law, test or proof removed, loosened or moved to a later tier, unless Benjamin decides it in a decision
  below.
- No change to what the pre-push hook covers: the pull request's checks on the merge with main
  ([his decision of 2026-12-03](../../explorations/ideal-architecture/decisions/2026-12-03-local-checks-before-pr-publication.md)).
  It may replay from the workstation's shared cache, by a decision below.
- No queue of check runs for CPU: he chose that runs share the pool and none waits (2026-12-03, the operations
  record's `standards/decisions.md`). A run waits only when memory is short, by a decision below.
- No caching of the laws that compare with main, and no change to what they compare with
  ([ci-speed](../ci-speed/SPEC.md), Non-goals). The process they run in may change, by a decision below.
- No new writer of the shared cache, and main's push keeps forcing the check's tasks, unless he decides otherwise.
- Nothing of ci-speed done again: its job split stays.
- No setting of the host changed from this repository: a limit on the agents' slice, `TMPDIR`, a timer that trims a
  cache and deleting another session's folders are his, through the operations record
  ([PLAN](PLAN.md), "On the host").
- No deploy by an agent, of the GitHub stack or of anything else.

## Constraints

- **Measured, not assumed.** A step is counted by what several runs show, on a host whose load at the time is
  written beside the number. An estimate is called one.
- **A replay is only as safe as a task's inputs.** A task whose inputs are narrowed, or that becomes cacheable, is
  proved by the hash experiment both ways, as ci-speed's step 5 was: an edit that must change its hash does, and one
  that must not does not, shown with `turbo run ... --dry=json` and held by a test.
- **A width is never a check.** A width, a worker count or a thread count enters no cache key, and CI keeps naming
  its own.
- **Each uncached law runs** when its inputs are unchanged
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md)),
  except `promises:check`, which a decision below reopens by name.
- **Anything run is a command** ([commands-only](../../docs/standards/commands-only.md)): the measuring, the
  reaping and the listing here are `effect/cli` commands of the repository's CLI, never a script.
- **Another session's work is never removed.** A worktree, a folder or a process that may be in use is listed for
  Benjamin; only what a dead process of this repository's own commands left is removed. An orphaned package folder of
  build outputs is such a thing, and goes [without asking](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-an-orphan-of-build-outputs-only-is-removed-unasked.md).
- The ruleset still requires "Check, test and build" and "Proofs and search of the model" by name.
- What ci-speed's constraints say of the proofs and of [docs/verify.md](../../docs/verify.md) holds.

## Acceptance

The numbers are proposed with the packet and are Benjamin's to change.

- [ ] Every run of `bun run check`, `bun run check:changed` and the pre-push hook writes one record (start, end,
      widths, how many runs went beside it, CPU seconds, peak memory of its process tree) that
      `bun run beep check history` prints, and [PLAN](PLAN.md) holds a baseline taken in quiet hours before the
      steps that change what a run costs: ten runs each of the two checks, three of each kind of push, four checks
      at once and two pushes at once. For the missing code-push and simultaneous-push cases, use the
      [approved retrospective measurements](../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-reconstruct-the-missing-push-baseline.md).
- [ ] A push takes at most 15 minutes at the median of three pushes of code changes, against 28 to 33 before,
      read from the records.
- [ ] A push that changes only documents takes at most 5 minutes, measured against its baseline.
- [ ] A warm `bun run check` (nothing changed since the last) and a `check:changed` of a one-file change each take
      at most half their baseline median.
- [ ] Four checks and two pushes at once on the workstation keep available memory above 32 GiB and add no swap,
      read from the records and the host's pressure recorder for the same minutes.
- [x] A check started while available memory is under the floor prints that it is waiting and starts when memory
      returns, and one started above it starts at once: shown once each, with the floor and what step 1 measured
      beside it.
- [ ] The hook's receipt says how many tasks it replayed from the shared cache, and the hook writes nothing there:
      the folder's newest file is no newer after a push.
- [x] `promises:check` replays when no installed type changed and runs again when one did, and the laws that
      compare with main run in one process and are never replayed: the hash experiment and one run's log: [the hash experiment](history/2026-12-05-step-9-two-exceptions.md#promisescheck-is-cached),
      [the runs in CI](history/2026-12-05-step-9-two-exceptions.md#replayed-on-a-passing-main-in-ci).
- [x] The hook's runs appear in `~/.cache/beep/host-runs/` and take their part of the host's widths: the first line
      of each step says so.
- [x] A check or a push killed with `kill -9` leaves no turbo, Vitest or workerd process after a minute, and the
      next push removes the clone, the base folder and the ref it left: shown once for each.
- [x] A push whose hook runs longer than 20 minutes lands on the remote, shown once; and a branch that edits a
      workflow file without its fingerprint fails `bun run check`: [the 25-minute push](history/2026-12-04-the-push-keepalive.md#a-25-minute-hook-followed-by-its-remote-ref-update),
      [the whole check refusing](history/2026-12-04-the-workflow-fingerprints-law.md#the-whole-check-refuses-a-stale-fingerprint).
- [ ] `bun run test`, `bun run lint`, `bun run build` and a bare `vitest run` in a package start no more workers
      than the host's budget gives: read from the process list during each.
- [x] Between two pushes of branches that differ in one package and whose mains differ by a merge that touched only
      the CLI, at least half of the cacheable tasks have the same hash: shown with `turbo run ... --dry=json`, against
      none today: [the whole push, in CI](history/2026-12-05-what-every-task-hangs-from.md#the-whole-push-in-ci).
- [x] A pull request's CI replays at least a quarter of its tasks at the median of ten runs, against 3%, and a job
      waits under a minute for a runner at the median while the merge queue is busy:
      [49.1% and 10.5 s](history/2026-12-05-merge-queue.md#the-runner-wait-resampled).
- [x] `bun run beep` lists the hook's leftovers, the dev stacks and the worktrees that are merged and clean, and
      removes on request only what the constraint above allows.
- [x] A checkout or merge that takes a package away leaves no folder of it: `bun run beep leftovers folders` lists
      none in that checkout afterwards, shown on a real branch switch, and a folder holding a local database is kept
      and named: [what was run](history/2026-12-08-orphaned-package-folders.md#what-was-run).
- [x] `docs/standards/engineering.md` says what a workstation check now carries and what bounds it.
- [ ] `bun run check:full` passes at the goal's last commit.

## Decisions

Opened from his request of 2026-12-04, above. Answered the same day, each in the exploration's `decisions/`:

- [CI's job layout and its wait for a runner are ci-plan's](../../explorations/ci-sharding/decisions/2026-12-05-this-packet-owns-ci.md) (2026-12-05): the acceptance lines above on CI are met through [ci-plan](../ci-plan/SPEC.md)
- [A check waits only when memory is short](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-may-a-check-wait-for-memory.md)
- [The pre-push hook reads the shared cache and writes nothing](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md)
- [Two cache exceptions are reopened: `promises:check`, and the process the ledger laws run in](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-which-uncached-laws-are-reopened.md)

Answered on 2026-12-04 as the steps were designed:

- [The baseline takes ten runs of each check and three of each push](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-how-many-runs-the-baseline-takes.md)
- [The baseline runs in quiet hours, with other sessions' checks held](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-when-the-baseline-may-load-the-workstation.md)
- [A check on CI records too, one line a job](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-a-check-on-ci-records-too.md)
- [The hook never runs wider than the host's budget, alone or not](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hook-never-runs-wider-than-the-budget.md)
- [A bare Vitest run starts four workers, and the budget file is not read for it](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-a-bare-vitest-run-starts-four-workers.md)
- [The packages' lint lines keep their threads until a lint task is measured](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-package-lint-lines-keep-their-threads.md)
- [The hook's old unmarked leftovers are removed on request](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md)

Answered on 2026-12-08, for step 16, from his request that stale folders be cleaned up without anyone remembering:

- [A stale folder is an orphaned package folder](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md)
- [Git's configured post-checkout and post-merge hooks run the clean-up, not Lefthook](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-gits-configured-hooks-run-the-clean-up.md)
- [An orphan holding only build outputs is removed without asking](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-an-orphan-of-build-outputs-only-is-removed-unasked.md)
- [Orphaned folders are a kind of `beep leftovers`](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-orphaned-folders-are-a-kind-of-beep-leftovers.md)
- [Removed at once, unless a process works in it](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-no-wait-but-never-under-a-working-process.md)
- [The hook cleans its own checkout, the command by hand every worktree](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-the-hook-cleans-its-checkout-and-the-command-every-worktree.md)
- [A kept orphan is named on every checkout](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-a-kept-orphan-is-named-on-every-checkout.md)
- [The clean-up is step 16 of this goal](../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-the-build-is-a-step-of-check-footprint.md)

Open, his, and asked when their step is reached:

- [The src-only type check](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md)

Answered on 2026-12-05 after the trial at two groups:

- [The merge queue builds five groups at once](../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-build-five-merge-groups-at-once.md)

Binding from before: [the publication decisions](../../explorations/ideal-architecture/decisions/2026-12-03-local-checks-before-pr-publication.md),
[the cache exceptions](../../explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md),
[the shared cache for workstation checks](../../explorations/ideal-architecture/decisions/2026-12-03-use-the-shared-cache-for-workstation-checks.md)
and ci-speed's, in [its SPEC](../ci-speed/SPEC.md).
