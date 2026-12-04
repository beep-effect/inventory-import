---
type: Decision
title: "The baseline runs in quiet hours, with other sessions' checks held"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Quiet hours, others held"
  - "As soon as step 1 merges"
  - "I will say when"
recommended: "Quiet hours, others held"
answer: "Quiet hours, others held"
decides: goals/check-footprint#1
---

I chose that the baseline runs of [check-footprint](../../../goals/check-footprint/SPEC.md) are taken when few
agents are checking, with the orchestrator asked to hold other sessions' checks and pushes for the length of each
case, and the host's load written beside every number. The agent recommended the same.

A number taken beside other agents' work is of the crowd and not of the check, and the measurement after the goal
would have to be taken under the same crowd to compare. The recorder records every ordinary run meanwhile, so
nothing waits on the quiet hours but the baseline itself.

Turned down: running it as soon as the recorder merges, beside whatever else is running, and waiting for my word.
