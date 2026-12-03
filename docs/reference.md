---
type: Tooling Guide
title: The reference point
description: "Where an agent from another project reads this repository: the branch `reference`, the last commit whose push run of main passed, which only CI moves, forward only, and which a ruleset keeps every person from pushing."
tags: [tooling, reference]
---

# The reference point

What is where, generated from the structure (each module kind with the one file to copy and the laws that hold it,
the standards, and which folders are archive), is [the map](map.md).

Read this repository at the branch **`reference`**, not at `main`. It is the last commit of `main` whose push run of
CI passed, every job of it: `main` can be red for the minutes between a merge and its fix, and `reference` is not.

```bash
git clone -b reference https://github.com/kriegcloud/inventory-import.git
git fetch origin reference   # in a clone you have, to bring it up to date
```

## What moves it

Only CI. After a push run of `main` passes, `.github/workflows/reference.yml` runs `bun run beep ci reference
<commit>`, which moves the branch forward to the commit that run checked:

- the first time, it makes the branch at that commit;
- when the branch is behind the commit, it moves it there, by a push that is never forced;
- when the branch already holds the commit (an older commit's run that passed after a newer one's), it stays;
- when `main`'s history does not hold the commit, or the branch was moved off `main`'s history, it refuses and the
  job fails.

A failed or cancelled run moves nothing: the workflow's one job runs only when CI's run concluded `success`.

## Who else may push it

No one should. The ruleset "reference point" in `packages/infra/src/GitHub.stack.ts` refuses the branch's deletion and
every rewrite to everyone, an admin too, with no bypass, so the branch only moves forward. It does not refuse a push
forward: GitHub refused GitHub Actions as the ruleset's one bypass on this repository, which a person owns, so
someone with write access could move the branch to a commit of `main` that CI did not pass. Only the workflow is
meant to move it. The ruleset is live once Benjamin deploys that stack. Decisions: [the reference point is the branch
`reference`](../explorations/ideal-architecture/decisions/2026-12-01-the-reference-point-is-the-branch-reference.md),
and [it moves forward only](../explorations/ideal-architecture/decisions/2026-12-03-the-reference-point-moves-forward-only.md).
