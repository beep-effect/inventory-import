---
type: History
title: "Step 11: merge queue width and cancellation"
description: Benjamin restored the merge queue width to five after a trial at two. This history records both decisions and the evidence for cancelling a replaced group's run.
date: 2026-12-05
---

# Step 11, the merge queue

## Back to five

On 2026-12-05 Benjamin chose “Back to 5”, superseding his earlier choice of two concurrent builds.
GitHub recorded five in `max_entries_to_build` on the `main` ruleset at 04:44:58 UTC.
The corresponding stack property is `mergeQueue.maxEntriesToBuild`.
[Replacement decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-build-five-merge-groups-at-once.md) ·
[Ruleset history, version 61190107](https://api.github.com/repos/beep-effect/inventory-import/rulesets/28105025/history/61190107)

The width was changed through the GitHub API. The stack deployment remains on hold because its plan proposed
replacing twelve resources, including the repository. [Held stack investigation #1157](https://github.com/beep-effect/inventory-import/issues/1157)

## Original implementation at two groups

- **Two groups at once.** `mergeQueue` of the `main` ruleset in `packages/infra/src/GitHub.stack.ts` gains
  `maxEntriesToBuild: 2` ([Benjamin's decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-how-many-merge-groups-build-at-once.md)).
  `@alchemy.run/github`'s `Ruleset` sends it as `max_entries_to_build` and fills every other field of the queue
  with GitHub's defaults, which are what the live ruleset holds today (read with `gh api` on 2026-12-05:
  `check_response_timeout_minutes` 60, `grouping_strategy` ALLGREEN, `max_entries_to_build` 5,
  `max_entries_to_merge` 5, `merge_method` MERGE, `min_entries_to_merge` 1, `min_entries_to_merge_wait_minutes` 5).
  So only the number built at once changes. `StackDeclarations.test.ts` holds the 2.
- **A replaced group's run is cancelled.** `ci.yml`'s concurrency keys a `merge_group` run by the message of the
  group's head commit, and `cancel-in-progress` is now true for merge groups as for pull requests. A push to main
  keeps its group per run and every other run its group per ref, as before. The fingerprint of `ci.yml` in
  `PrePushWorkflows.data.ts` changed with it (that one line). `CiConcurrency.test.ts` holds both expressions.

## Why the message is the key

GitHub names a group's branch `gh-readonly-queue/main/pr-<n>-<sha>`, where the sha is the group's **base** (the
head of the group ahead of it), not the group's own head. The workflow's expressions cannot cut a string, so the
pull request's number cannot be taken out of the ref. The group's head commit is the queue's merge of that pull
request, and with the repository's merge message setting (`MERGE_MESSAGE` and `PR_TITLE`) its message is "Merge pull
request #<n> from <owner>/<branch>", a blank line and the title. It is the same for every rebuild of one pull
request's group and differs between two pull requests. It is passed through `toJSON`, so the key holds no line
break. If the message were empty, the key falls back to the per-ref group, which cancels nothing.

A key that is wrong one way only fails safe: a title edited between two rebuilds makes two keys, and the older run
is simply not cancelled. The other way, two pull requests sharing a key, cannot happen while the number is in it.

## What the queue's history shows

Read on 2026-12-05 with `gh run list --event merge_group --workflow ci.yml -L 300 --json
databaseId,headBranch,headSha,status,conclusion,createdAt,updatedAt` (189 runs, 2026-12-04 05:54 to 2026-12-05
00:13 UTC), and the queue's branch creations and deletions with
`gh api "repos/beep-effect/inventory-import/activity?activity_type=branch_deletion&per_page=100" --paginate` (and
`branch_creation`): 186 group branches deleted, 189 created, every deletion by `github-merge-queue[bot]`.

- **A pull request merges from its last group only.** Of the 80 pull requests the queue merged in that window, 80
  merged at the head sha of the last group built for them, 0 at an earlier one.
- **A replaced group is gone before its successor is built.** 103 pairs of consecutive groups of one pull
  request; in 58 the earlier run was still going when the next group was made (the audit's 25 of 43, counted over a
  longer window). In all 58, the earlier group's branch was deleted at or before the next group's branch was
  created. 0 exceptions.
- **Two branches of one pull request alive at once:** two cases, neither with a run going. Pull request 1058: the
  old branch deleted one second after the new one was created, its run having failed 28 seconds before. Pull
  request 1040: one group's branch (`pr-1040-d49e0302…`) was never deleted and is still on the remote; its run had
  passed at 07:00:13, four minutes before the next group was made at 07:03:55, and the pull request merged from a
  later group. An orphaned branch does not matter to the key, which does not read branches.
- **Every group's head names its own pull request.** For all 189 runs, the first line of the head commit's message
  was "Merge pull request #<n> from ..." with the same `<n>` as the branch's `pr-<n>`
  (`gh api repos/beep-effect/inventory-import/commits/<headSha>`). The run's `head_commit.message` is the same text
  (`gh api repos/beep-effect/inventory-import/actions/runs/47449885818`).

So the run the new key cancels is always one whose group the queue had already thrown away, and on this history
the cancel would have ended up to 58 runs early.

## Evidence still outstanding when two groups were proposed

- **The key on a real merge group.** Nothing here can make a merge group without enqueueing. The first group of this
  pull request itself runs with the new `ci.yml`: if GitHub refused the expression, that run fails to start and the
  queue ejects this pull request, and nothing reaches main. What to watch after it merges, until ten groups have run
  beside the audit's table: a rebuild of one pull request's group shows the earlier run as `cancelled` within
  seconds of the new group's run starting (`gh run list --event merge_group --json
  databaseId,headBranch,conclusion,createdAt,updatedAt`), and no pull request is ejected with a cancelled check
  (`gh pr view <n> --json timelineItems`, no "removed from the merge queue" after a cancelled run). A very long
  title makes a long key; no length limit is documented and none was tried.
- **The two-at-once setting live.** The original plan called for a stack deployment and a readback of two.
  The subsequent API change and the stack hold are recorded in [issue #1157](https://github.com/beep-effect/inventory-import/issues/1157).
- **No local check ran** (the baseline measurement holds the workstation); CI is the check.

## Ten PR runs during the five-group queue

At 13:08 UTC on December 5, the ten most recently created PR CI runs with a success or failure conclusion and a
creation time before 13:00 UTC had a median Turbo replay rate of **48.4%**. Three runs replayed nothing. The audit
had found 3% across its earlier sample of eleven PR and merge-group runs.

Across the 130 jobs in this sample that could start immediately, the median time from GitHub creating the job to
starting it was **816 seconds (13 minutes 36 seconds)**. This misses the one-minute target. Merge groups were
active during the sample, including [#1198's group](https://github.com/beep-effect/inventory-import/actions/runs/47514881915)
and [#1266's group](https://github.com/beep-effect/inventory-import/actions/runs/47515767665).

| PR CI run | Cached / total tasks reported | Replay rate | Median job wait |
| --- | ---: | ---: | ---: |
| [47516106706](https://github.com/beep-effect/inventory-import/actions/runs/47516106706) | 224 / 435 | 51.5% | 899 s |
| [47516107464](https://github.com/beep-effect/inventory-import/actions/runs/47516107464) | 282 / 429 | 65.7% | 605 s |
| [47516376014](https://github.com/beep-effect/inventory-import/actions/runs/47516376014) | 192 / 437 | 43.9% | 968 s |
| [47516740366](https://github.com/beep-effect/inventory-import/actions/runs/47516740366) | 197 / 413 | 47.7% | 671 s |
| [47516758240](https://github.com/beep-effect/inventory-import/actions/runs/47516758240) | 0 / 437 | 0.0% | 763 s |
| [47517325354](https://github.com/beep-effect/inventory-import/actions/runs/47517325354) | 223 / 437 | 51.0% | 998 s |
| [47517361539](https://github.com/beep-effect/inventory-import/actions/runs/47517361539) | 0 / 437 | 0.0% | 1096 s |
| [47517610772](https://github.com/beep-effect/inventory-import/actions/runs/47517610772) | 225 / 437 | 51.5% | 1091 s |
| [47517945529](https://github.com/beep-effect/inventory-import/actions/runs/47517945529) | 215 / 437 | 49.2% | 660 s |
| [47518741360](https://github.com/beep-effect/inventory-import/actions/runs/47518741360) | 0 / 425 | 0.0% | 429 s |

For each run, the numerator and denominator are the sums of the top-level Turbo `Cached` lines in the job logs.
Each run contributes one fraction to the replay median. The wait uses the 13 directly scheduled CI jobs per run,
with timestamps from GitHub's jobs API. The two aggregation jobs depend on other jobs and are excluded.
Cancelled runs and runs still in progress have no complete observation here. This sample predates the final drain.

## What the runner wait includes

For each of those ten runs, take the shortest wait among its 13 directly scheduled jobs. Even the first job waited
between 335 and 883 seconds. The median of the ten shortest waits was 653.5 seconds. A runner had yet to start any
part of the run during that wait.

Fourteen of the 130 jobs printed `run=false` after getting a runner. Those jobs together occupied runners for
457 seconds, out of 30,696 seconds for all 130. The median wait among the other 116 jobs was 855 seconds. Moving the
profile check earlier could save the time spent on those 14 jobs. These figures do not predict how GitHub would
schedule the jobs under a different workflow.

## A replaced group and its successor

GitHub created a replacement group for #1213 at 08:30:23 UTC. Its predecessor's CI run ended as cancelled at
08:31:54. The replacement passed at 08:52:29 on `88ebb4d2a`. Ten seconds later, GitHub merged that exact commit.
The pull request stayed in the queue from 08:15:16 through the merge.
[Replaced group](https://github.com/beep-effect/inventory-import/actions/runs/47498155139) ·
[Replacement group](https://github.com/beep-effect/inventory-import/actions/runs/47499441704) ·
[Pull request timeline](https://github.com/beep-effect/inventory-import/pull/1213)

Of the 100 latest CI merge-group runs created that day through 12:45:04 UTC, 45 consecutive pairs for the same
pull request had different heads and an older run whose last update was at or after the newer run's creation.
All 45 older runs had a cancelled conclusion. The median interval from the newer run's creation to the older run's
last update was one second, with 31 intervals under a minute and the longest 36 minutes 42 seconds.
These are workflow timestamps. They do not measure the time individual runners took to free their slots.

## After the queue drained

At 13:54 UTC on December 5, eight CI runs still had queued or running work for group refs that were gone. The queue was empty, and each PR had merged at a different commit. Before each cancellation, the queue, ref, run event and actual PR merge were checked again. Seven runs ended as cancelled (#1279, #1271, #1276, #1273, #1264, #1255 and #1262). The eighth, #1240, had already passed. A ninth run for #1270 still had a group ref and was left running. The median runner wait still needs a fresh ten-run sample while the queue is busy. [Cancelled run for #1279](https://github.com/beep-effect/inventory-import/actions/runs/47521306604) · [Completed run for #1240](https://github.com/beep-effect/inventory-import/actions/runs/47521068772)

## The runner wait, resampled

[Benjamin chose to resample the wait before recording it](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-runner-wait-is-resampled-then-recorded.md).
At 20:00 UTC on December 5, the sample was the ten most recently created PR CI runs that were created after 14:30 UTC,
ended in success or failure, and overlapped at least one merge-group CI run. Twenty-three runs qualified. The method
is the one in [Ten PR runs during the five-group queue](#ten-pr-runs-during-the-five-group-queue): the 13 directly
scheduled jobs of each run, wait = `started_at` minus `created_at` from GitHub's jobs API, and the two aggregation
jobs excluded. The `Fallow` job, which one run listed with no steps, is not one of the 13 and is left out.

Across the 130 jobs, the median wait was **10.5 seconds**, under the one-minute target. The median of each run's
shortest wait was 1.5 seconds; the longest single wait was 666 seconds. The median replay rate, from the top-level
Turbo `Cached` lines of the same runs' logs, was **49.1%**.

| PR CI run | Overlapping merge-group runs | Cached / total tasks | Replay rate | Shortest wait | Median job wait |
| --- | --- | ---: | ---: | ---: | ---: |
| [47553115752](https://github.com/beep-effect/inventory-import/actions/runs/47553115752) | 47552688914 | 206 / 449 | 45.9% | 1 s | 1 s |
| [47552676708](https://github.com/beep-effect/inventory-import/actions/runs/47552676708) | 47552688914 | 226 / 463 | 48.8% | 2 s | 6 s |
| [47552669157](https://github.com/beep-effect/inventory-import/actions/runs/47552669157) | 47552688914 | 217 / 439 | 49.4% | 1 s | 2 s |
| [47552378357](https://github.com/beep-effect/inventory-import/actions/runs/47552378357) | 47552688914 | 221 / 439 | 50.3% | 1 s | 2 s |
| [47552292756](https://github.com/beep-effect/inventory-import/actions/runs/47552292756) | 47552688914, 47551141108 | 44 / 466 | 9.4% | 1 s | 2 s |
| [47552021899](https://github.com/beep-effect/inventory-import/actions/runs/47552021899) | 47552688914, 47551141108 | 262 / 463 | 56.6% | 1 s | 36 s |
| [47551176398](https://github.com/beep-effect/inventory-import/actions/runs/47551176398) | 47551141108 | 206 / 449 | 45.9% | 28 s | 327 s |
| [47550748534](https://github.com/beep-effect/inventory-import/actions/runs/47550748534) | 47551141108, 47549680837 | 217 / 439 | 49.4% | 152 s | 362 s |
| [47549309762](https://github.com/beep-effect/inventory-import/actions/runs/47549309762) | 47551141108, 47549680837 | 0 / 463 | 0.0% | 130 s | 189 s |
| [47548626141](https://github.com/beep-effect/inventory-import/actions/runs/47548626141) | 47549680837 | 222 / 439 | 50.6% | 369 s | 575 s |

Two limits on this sample. The queue held one group at a time, not five, so it was busy but less loaded than the
13:00 sample. All ten runs failed, because `main` was red at the time, and jobs that fail early free their runners
sooner. The four oldest runs still waited minutes; the six newest started almost at once.
