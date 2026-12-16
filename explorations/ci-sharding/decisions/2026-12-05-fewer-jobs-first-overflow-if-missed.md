---
type: Decision
title: "Capacity comes from fewer jobs first; beep-effect's overflow pool only if a week's census still misses the target"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Fewer jobs first, overflow if missed"
  - "Fewer jobs and overflow now"
  - "Fewer jobs only"
recommended: "Fewer jobs first, overflow if missed"
answer: "Fewer jobs first, overflow if missed"
---

# Fewer jobs first, overflow if missed

## Question

When the organization's 60 hosted runners are busy, where does the capacity come from? Each merged pull request costs
three runs of 13 jobs: its own, its merge group's, and main's forced push, which re-ran a commit its merge group had
already passed in 7 of 7 cases ([check-footprint's audit](../../../goals/check-footprint/AUDIT.md), "CI").

## Answer

Benjamin chose "Fewer jobs first, overflow if missed"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Fewer jobs first, overflow if missed.** Spend fewer jobs: a plan that allocates only the jobs a change reaches,
  and main's forced re-run reopened. beep-effect's EC2 overflow pool is joined only if a week's census still misses
  the target. No new spend unless the numbers ask for it.
- **Fewer jobs and overflow now.** Fastest to the target; EC2 minutes on beep-effect's signed monthly budget from the
  first week, and a self-hosted trust boundary on a public repository.
- **Fewer jobs only.** Never self-hosted runners here; the next lever would be the merge queue's width or the plan.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one. Joining the overflow pool is spend and stays Benjamin's to start,
whatever the census says.
