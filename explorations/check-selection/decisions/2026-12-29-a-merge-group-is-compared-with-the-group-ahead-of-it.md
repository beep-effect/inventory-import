---
type: Decision
title: "A merge group is compared with the group ahead of it"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection
supersedes:
  - "explorations/check-selection/decisions/2026-12-15-merge-group-and-queue-pushes-select-by-plan#the base a merge group is planned against"
  - "explorations/check-selection/decisions/2026-12-05-the-merge-group-proves-and-main-replays#the merge group asks the profile against main"
options:
  - "Compare with the one ahead"
  - "Compare with main"
recommended: "Compare with the one ahead"
answer: "Compare with the one ahead"
---

# A merge group is compared with the group ahead of it

## Question

When several pull requests wait in the merge queue, each is tested on top of the ones ahead of it. Your December answers say CI picks
its checks for such a pull request by comparing it with main. The workflow really compares it with the pull request just ahead of it, and
does so today. Which one should be the rule?

## Answer

I chose "Compare with the one ahead"; the agent recommended the same.

- CI picks a merge group's checks from the whole change since the group ahead of it, or since `main` when none is ahead.
- This is what the workflow already does, so nothing about a run changes.

## What it rests on

- The queue lands a group only when it and every group ahead of it are green (its grouping is `ALLGREEN`).
- The group ahead has its own run, which checks what it brought.
- When a group ahead is dropped, GitHub builds the later ones again on a new base, and they are planned again.

If one of these stops being true, this answer has to be asked again.

The rest of both December answers stays in force: merge groups and queue pushes select by the plan, the group proves the tree that lands,
and `main` replays it with a full run each night.

## How to reverse it

Let `ci plan` read a merge group's change against `main` whatever `GROUP_BASE` names (`changeOf` in `CiPlan.task.ts`).
