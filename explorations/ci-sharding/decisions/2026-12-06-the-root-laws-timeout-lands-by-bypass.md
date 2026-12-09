---
type: Decision
title: "The pull request that gives the root laws their room is merged by bypass once its own run is green"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
options:
  - "Bypass-merge #1393 once its PR CI is green"
  - "Let it go through the queue"
  - "Pull everything out of the queue, then queue #1393 alone"
recommended: "Bypass-merge #1393 once its PR CI is green"
answer: "Bypass-merge #1393 once its PR CI is green"
decides: goals/ci-plan#2
---

# The root laws' timeout lands by bypass

## Question

Since #1354 a merge group forces, so the root laws run uncached in every group. Uncached they took 824 s on
`main`'s push (run 47604922766) and passed the job's 15 minutes in each group of 2026-12-06 from 04:09 UTC: four
groups were cancelled with every other job green, and nothing could leave the queue. #1393 gives the job 30
minutes. It would itself wait behind groups that each take 16 minutes to be cancelled. How does it land?

## Answer

Benjamin chose "Bypass-merge #1393 once its PR CI is green"; the agent recommended the same. He was asked twice,
by the orchestrator's dialog (the labels above) and by this session's, where he chose "Bypass-merge it now" of
"Bypass-merge it now", "Through the gate only" and "Revert step 2 instead" (2026-12-06).

## Options

- **Bypass-merge #1393 once its PR CI is green.** The queue works again within minutes of its run passing; the
  other pull requests are taken out of the queue meanwhile, so no runner is spent on a group that will be cancelled.
- **Let it go through the queue.** No bypass, and an hour or more in which nothing lands.
- **Pull everything out of the queue, then queue #1393 alone.** No bypass, at one forced group's length, about
  sixteen minutes more than the first.

## Consequences

- The bypass is for this one pull request at its green head; every other pull request lands through the gate.
- Thirty minutes for one job is a stopgap outside the goal's 15-minute target. The cut of the root laws (step 4)
  is brought forward, and the timeout comes back down with it.
