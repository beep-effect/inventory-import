---
type: Decision
title: "The merge group runs forced and writes the shared cache; main's push still runs and replays it"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Group forces and writes; push replays"
  - "Group forces and writes; no push run"
  - "Keep main's forced push"
recommended: "Group forces and writes; push replays"
answer: "Group forces and writes; push replays"
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-05-a-release-push-keeps-reading#a release branch's push still forces and writes"
---

# The merge group forces and writes

## Question

With the merge queue, main's push is the commit its merge group already passed: 80 of 80 merges landed at the head of
their last group ([check-footprint's history](../../../goals/check-footprint/history/2026-12-05-merge-queue.md)). Today
the group replays from the cache, and main's push then runs all 13 jobs again with `--force` to write the shared
cache: a third of every merged pull request's jobs. Where should the one forced run be?

## Answer

Benjamin chose "Group forces and writes; push replays"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Group forces and writes; push replays.** A `merge_group` run runs every task forced and writes the cache. Main's
  push still runs, so the deploy's trigger and the base of the bans' ledgers keep their passing push, and it replays
  what its group wrote. A group the queue throws away forces too; a replaced group's run is cancelled already.
- **Group forces and writes; no push run.** 13 jobs a merge gone, and the deploy's trigger and the ledgers' base
  re-pointed at the last merge group that landed: a larger change with the release path in it.
- **Keep main's forced push.** Nothing of ci-speed reversed; the third run of 13 jobs a merge stays.

Recommended: the first.

## What it changes

It changes two settled things, and the goal says so where it builds them:

- "CI speed: what a shared cache asks, now that the workstation writes" (2026-11-26, in
  [the frozen architecture log](../../ideal-architecture/DECISIONS.md)) and
  [ci-speed](../../../goals/ci-speed/SPEC.md)'s constraint that only main's push and the workstation write the
  cache, and that main's push forces. The writers become the merge group and the workstation; the forced run becomes
  the group's. What the rule protected stays: a result a pull request replayed from a workstation is made again on
  CI before it reaches main, now at the group and not after the merge.
- The `turbo-cache-write` environment, which only `main` may use
  (`packages/infra/src/TurboCache.rules.ts`), must admit the queue's refs (`gh-readonly-queue/main/*`), which only
  the queue makes. That is a change to the GitHub stack, deployed as the stack is.

A push to `main` that no group passed (a release branch, or `main` while it has no queue) still forces and writes.

## Reversing it

A new answered decision that supersedes this one; the workflow's two expressions and the environment's branch rule
go back as they were.
