---
type: Decision
title: "Step 5 stays doing until every job kind is told whole"
date: 2026-12-11
state: answered
decides: goals/back-pressure#5
chose: orchestrator
asked: delegated
options:
  - "Done"
  - "Doing until cut fixed"
recommended: "Done"
answer: "Doing until cut fixed"
---

# Step 5 stays doing until every job kind is told whole

## Question

The tell's first live passes ([seen live](../../../goals/back-pressure/history/2026-12-10-step-5-proof.md)) told three
laws jobs of #1674 to its owner 27 to 43 seconds after they ended, and the owner fixed them from the message alone. For
a Fallow similar-code review and a build job, the cut left out what the owner needed, and it read both logs from
GitHub. Does step 5 of [back-pressure](../../../goals/back-pressure/PLAN.md) count as done?

## Answer

The orchestrator chose "Doing until cut fixed", against the agent's recommendation of "Done" (delegated,
2026-12-11).

## Rationale

The step reads "the failing job's refusal lines reach the session that owns the pull request, which asks GitHub nothing
more for them", and for the Fallow review and the build the owner did ask GitHub. The records argue for the stricter
reading. "Done" would have counted the laws jobs as the step's return and left the other kinds to a follow-up.

The cut is fixed in a code pull request of this goal, not a separate one. For a Fallow similar-code failure, the told
lines hold the `FAIL` line and every candidate line (its id, review key, score and both `file:line` names). For a build or
test failure, they hold the `error TS`, `file:line`, `AssertionError` and `FAIL` lines, not the YAML warnings or the
summary. Fixtures come from the two real logs.

## How to reverse it

Step 5 is done once, after that pull request merges, one more owner is seen fixing a Fallow or build red from the told
lines alone: recorded in the history note, with the status cell flipped in a Markdown-only pull request.
