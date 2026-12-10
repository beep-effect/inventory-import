---
type: Decision
title: "A new goal owns the gaps and the measure"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "The gaps and the measure"
  - "Take over the unbuilt steps"
  - "Amend check-selection"
recommended: "The gaps and the measure"
answer: "The gaps and the measure"
---

# A new goal owns the gaps and the measure

## Question

Benjamin asked on 2026-12-09 for a new goal packet, because a change still runs far more than it can fail.
[Report 05](../research/05-what-twenty-merged-pull-requests-ran.md) found that most of what the last 20 merged pull
requests wasted is already decided in [check-selection](../../../goals/check-selection/SPEC.md) and
[ci-plan](../../../goals/ci-plan/SPEC.md) and not built. What does the new goal own?

## Answer

Benjamin chose "The gaps and the measure"; the agent recommended the same (dialog, 2026-12-09).

The goal [check-relevance](../../../goals/check-relevance/SPEC.md) owns what the two goals leave out: the
workflows beside `ci.yml` that take a runner on every pull request, a change reaching only the tasks that read it,
and a report of the work a change could not have failed. check-selection and ci-plan keep their steps and lanes.

## Rationale

"Take over the unbuilt steps" would give one owner to everything left, but it moves lanes that are running and
supersedes a brief signed four days earlier. "Amend check-selection" adds steps to a goal whose order Benjamin set
and whose end is a measured week. The report judges all three goals, so it needs no owner among the two.

## How to reverse it

A new decision that moves this goal's steps into check-selection's plan and marks the goal `dropped`.
