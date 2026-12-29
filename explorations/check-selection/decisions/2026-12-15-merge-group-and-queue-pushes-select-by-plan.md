---
type: Decision
title: "Merge groups and merge-queue pushes select partitions and tasks by the plan"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#3
options:
  - "Select on merge_group and queue pushes"
  - "Select on pull_request and merge_group only"
  - "Keep Step 3 pull_request-only"
recommended: "Select on merge_group and queue pushes"
answer: "Select on merge_group and queue pushes"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-the-queue-and-main-do-the-short-check-for-documents#where the laws of a documents-only merge group and queue push run"
  - "explorations/check-selection/decisions/2026-12-29-a-merge-group-is-compared-with-the-group-ahead-of-it#the base a merge group is planned against"
---

# Merge groups and merge-queue pushes select partitions and tasks by the plan

## Question

Live measurements on documents-only PR `#1821` (`goals/`, 2 files) showed `pull_request` taking ~4 billed minutes, while
`merge_group` (run `49522404685`) spent `6,800` wall-seconds (~113 billed minutes across 23 runners) and `push` to
`main` (run `49525310012`) spent `2,336` wall-seconds (~39 billed minutes across 23 runners), because `onOtherEvent`
still allocated every matrix partition outside `PullRequests` and `GroupChange`. How should `goals/check-relevance`
Step 3 handle `merge_group` and queue-pushed `push` runs to `main` alongside per-task input selection?

## Answer

Benjamin chose "Select on merge_group and queue pushes"; the agent recommended the same (dialog, 2026-12-15).

- Both `merge_group` (planned against `origin/main` per
  [The merge group proves and main replays](2026-12-05-the-merge-group-proves-and-main-replays.md)) and
  merge-queue-pushed `push` runs to `main` (`github.event.pusher.name == 'github-merge-queue[bot]'`, planned against
  `HEAD^1`) select partitions, root settings, and tasks by declared inputs once `bun run beep check replay` prints `0`.
- Non-queue pushes to `main` (direct/admin pushes), release branches, and the `03:17 UTC` nightly run on `main` keep
  allocating every non-PR partition in full; `merge_group` runs its allocated `laws-root` partition with `--force` in
  `laws`, and queue-pushed `main` runs execute their allocated `laws-root` partition in `laws` so `push` runs retain
  `LEDGER_BASE` comparisons against the last passing push.
- This reconciles [check-relevance SPEC](../../../goals/check-relevance/SPEC.md) Non-goals (`"not the merge group's
  selection"`) with Objective 5 (`<= 5` billed minutes for documents-only changes, merge queue included).

## Reversing it

A new answered decision reverting `planFor` (`CiPlan.rules.ts`) and `QUEUE_PUSH` (`ci.yml`) so `merge_group` and
queue pushes allocate all matrix partitions in full again.
