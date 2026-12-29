---
type: Decision
title: "The merge queue and main do the same short check for a documents-only change"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
supersedes:
  - "explorations/check-selection/decisions/2026-12-15-merge-group-and-queue-pushes-select-by-plan#where the laws of a documents-only merge group and queue push run"
  - "explorations/check-selection/decisions/2026-12-15-merge-group-and-queue-pushes-select-by-plan#the base a merge group is planned against"
  - "explorations/check-selection/decisions/2026-12-05-the-merge-group-proves-and-main-replays#the merge group asks the profile against main"
  - "explorations/check-selection/decisions/2026-12-21-caller-tests-run-on-a-pull-request-only-when-the-app-is-reached#the merge queue runs all 34 tests for a documents-only change"
options:
  - "Yes, the same short check"
  - "Keep the full repeat"
recommended: "Yes, the same short check"
answer: "Yes, the same short check"
---

# The merge queue and main do the same short check for a documents-only change

## Question

When only documents changed, may the merge queue and main do the same short check as the pull request?

A documents-only change cost 23 billed minutes at the median over ten merges on 2026-12-29, against a limit of 5. The pull request took 4
or 5 of them, in one job beside the two required names. The merge group and the push to `main` took about 9 each: the plan, the root
laws and the domain verification had a runner each.

## Answer

I chose "Yes, the same short check"; the agent recommended the same.

- For a change of documents only, the merge queue and `main` still check the merged documents against the laws, in one short job each.
- The 34 tests of older app versions and the domain verification are left out there, since a document cannot change their result.
- The nightly run on `main` still checks everything.
- This does not reach 5 minutes by itself. It is measured again, and I get the real number.

## What it binds

- A merge group is judged by its whole change since the group ahead of it, or since `main` when none is ahead, and a push by all of its
  commits. The queue lands a group only after the ones ahead of it, whose own runs check what they brought. Any code in either is
  selected by the plan as before, and a change that cannot be read runs everything.
- A group of documents alone runs its laws again with nothing taken from the shared cache, and writes nothing to it. The push to `main`
  then runs again the laws those documents changed.
- The push to `main` keeps comparing the bans' ledgers with the last passing push.
- The two required names stay as they are.

The rest of the decisions named above stays in force: merge groups and queue pushes select by the plan, and the 34 tests run before
anything lands that is not documents only.

## How to reverse it

Give `runsLawsInPlan` (`CiPlan.rules.ts`) back its condition on the pull request event, and the plan job's steps in `fleet-ci.yml`
theirs.
