---
type: History
title: "Step 1: the baseline"
description: What the baseline measured on 2026-12-04, at which commit and under what host load, which cases were taken on an unchanged main and which on a moving one, the two cases that were not measured before the goal's changes merged, and what stopped two earlier passes.
date: 2026-12-05
---

# Step 1, the baseline

The runs were taken on the workstation on the evening of 2026-12-04 (the night of 2026-12-05 UTC) under the pinned
Node 22.23.4, one case after another, with every pull request of this goal that changes a check's cost held out of
`main`. They are in the host's record under the label `baseline-20261205-node22`, and
`bun run beep check history --label baseline-20261205-node22 --summary` prints the table below.

## What was measured

Wall time, CPU and memory are the median of the case's runs, with the range or the most seen. Memory is the private
memory of the run's process tree at its heaviest two-second sample. The load is the host's one-minute load average
when the case started; no other worktree's turbo was running at any start.

| Case | Runs | Wall | CPU | Private memory | Host load at start | Commit |
| --- | --- | --- | --- | --- | --- | --- |
| `check:changed`, one file changed | 10 | 2m 36s (2m 34s to 3m 52s) | 1,281 s (1,267 s to 1,314 s) | 9.4 GiB (most 9.8 GiB) | 3.4 | `a5d62123b` |
| `bun run check`, warm, alone (10) and four at once (4) | 14 | 1m 50s (1m 26s to 3m 19s) | 701 s (680 s to 770 s) | 6.4 GiB (most 8.1 GiB) | 4.8 alone, 13.7 for the four | `a5d62123b` |
| `promises:check` alone | 3 | 56s (54s to 57s) | 264 s (256 s to 266 s) | 5 GiB (most 5.4 GiB) | 7.7 | `a5d62123b` |
| The tooling CLI's type check alone | 3 | 2s | 8.2 s (7.9 s to 8.8 s) | seen at one sample only: 1.4 GiB | 8.3 | `a5d62123b` |
| The tooling CLI's tests alone | 3, one failed | 55s (54s to 55s) | 318 s (318 s to 319 s) | 1.8 GiB (most 1.9 GiB) | 10.8 | `a5d62123b` |
| A push of one Markdown file, through the hook | 3 | 12m 9s (11m 35s to 12m 9s) | 2,542 s (2,485 s to 2,556 s) | 8.5 GiB (most 9.2 GiB) | 7.9 | `8b1bc2765`, `adba0ef5b`, `a7bbf4afe` |

The Markdown push's three steps, each the median of three:

| Step | Wall | CPU | Private memory |
| --- | --- | --- | --- |
| CI documentation laws | 2m 16s (2m 15s to 2m 18s) | 537 s | 5.7 GiB (most 7.2 GiB) |
| CI root laws | 1m 47s (1m 44s to 1m 47s) | 776 s | 8.5 GiB (most 9.2 GiB) |
| Remaining workstation check tasks | 7m 46s (7m 19s to 8m) | 1,218 s | 2.3 GiB (most 3.6 GiB) |

In the third step turbo ran 215 tasks and replayed none.

## What each number rests on

- **On an unchanged tree.** The first five cases ran from one commit, `a5d62123b`, which holds none of this goal's
  steps 4 to 12.
- **On a moving `main`.** The hook reads its plan from the checkout it runs in and refuses a push when a workflow
  file on `main` has no fingerprint there, so the push case had to run from `main` as it stood. `main` moved twice
  during its three runs. Those commits hold step 11 (a workflow file and the merge gate) and step 12 (two new
  commands), neither of which changes what a workstation check or the hook runs, and pull requests of other work.
  The three runs differ by 34 seconds.
- **The four at once are inside the warm row.** The record groups the four runs taken at once with the ten taken
  alone, under one name. The longest, 3m 19s, and the most memory, 8.1 GiB for one run, are of the four at once.
  Matching the recorder's `Started` and `Ended` rows by ID separates these cases. Ten measured loop runs were
  sequential (IDs `mx9sct1z-u3iy94` through `mx9svrm8-pt4gkd`), and four measured loop runs overlapped each
  other. Under the exact label `baseline-20261205-node22`, the ten sequential runs had a median of 90.863 s
  (86.001 to 117.998 s). The concurrent four had a median of 195.2955 s. The ten one-file runs had a median of
  156.098 s. For the like-for-like comparison in step 13, half the sequential warm median is 45.4315 s, and
  half the one-file median is 78.049 s. The warm-up runs have their own label.
- **The failed test run** is one test of the recorder's own (`CheckRecorder.test.ts`, the Ended line when the full
  file cannot be moved aside), which failed once in three; `main` has since mended its order.
- **The type check's memory** is mostly unseen: a run of two seconds ends before a sample falls while its children
  live, as the recorder's note says.

## What was not measured

- **A push of a code change**, three runs, and **two pushes at once**. Benjamin released the held pull requests on
  2026-12-05 at about 03:30 UTC, before these cases ran, so the goal's changes merged without a "before" for them.
  Step 13 measures both; it can compare them only with the Markdown push above and with the audit's estimates.
- **Ten runs of each push.** The plan's row for step 1 says ten; Benjamin's decision for the baseline was three of
  each push case, and three were taken of the one that ran.

## The two passes that measured nothing of a push

- The first pass ran under Node 26, the shell's default, and the hook stopped each push: "Use node v22.23.4 from
  the checked tree's tool pins". Its check cases were measured and are close to the table's (`check:changed` 2m 35s
  and 9.1 GiB; warm check 1m 31s and 7.3 GiB), but they are not the baseline: the pinned Node is.
- The second pass ran under the pinned Node from `a5d62123b`, and the hook stopped each push at once for the
  fingerprint of `ci.yml` and for a new workflow, `hold.yml`, both of which `main` had gained since. The record
  shows these as stopped runs: three of the Markdown push and five of the code push.

A stopped push ended in under ten seconds each time. The baseline's driver took the exit code of the command and
not what it said, so both passes read as finished; the logs were what showed it.

## Reconstruction of the missing cases

Benjamin chose to reconstruct the three code-push trials and the pair of simultaneous pushes on the pinned pre-change code. The original table above remains the record of what ran on December 4. Add retrospective results under a separate label with the commit, host load and tool versions. [Decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-reconstruct-the-missing-push-baseline.md)
