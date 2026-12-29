---
type: Decision
title: "Report the missed cost target and judge the week by speed"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Record it as missed"
  - "Set a new cost target"
  - "Keep 89.6"
recommended: "Record it as missed"
answer: "Record it as missed"
decides: "goals/check-selection#6"
supersedes:
  - "explorations/check-selection/decisions/2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents#the requirement to halve billed job-minutes per merged pull request"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the speed targets are read over a full week"
---

# Report the missed cost target and judge the week by speed

## Question

Should closing [step 6](../../../goals/check-selection/PLAN.md) still require halving billed
job-minutes to 89.6 per merged pull request?

## Answer

Benjamin chose “Record it as missed” by dialog on December 24 at about 16:45 UTC. The agent
recommended the same. Keep the [December 5 timing targets](2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents.md).
Over a full week from push to both required gates, code must meet a 10-minute median and
a 20-minute p90, and documents alone a 3-minute median. Those times decide whether the week
passes. Keep every check and its requirements intact.

Report the after week's billed job-minutes per merged pull request alongside the times.
Compare them with 89.6 and explain the miss. The comparison remains part of the report.
It no longer decides whether the goal closes.

## Rationale

The [December 16–24 census](../../../goals/check-selection/history/2026-12-24-step-6-before-ci-changes.md)
predates #2348. It counted 481.8 billed job-minutes per merge, including 162.2 on cancelled
pull request runs. Even subtracting every cancelled minute across all events leaves 295.5 per
merge. Cancellations alone cannot explain the gap. The final reading comes from the after week.

## Options

- **Record it as missed.** Keep the original comparison visible and judge completion by speed.
- **Set a new cost target.** Choose a different threshold for closing the goal.
- **Keep 89.6.** Require the original reduction before closing the goal.

## Reversing it

Record a new decision that makes a cost threshold a condition of closing the goal.
