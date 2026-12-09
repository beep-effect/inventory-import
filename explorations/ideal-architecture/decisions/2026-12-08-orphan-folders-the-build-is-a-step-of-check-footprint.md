---
type: Decision
title: "The orphaned-folder clean-up is step 16 of check-footprint"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "A step of goals/check-footprint"
  - "Its own goal, goals/orphan-folders"
  - "Decisions only for now"
recommended: "A step of goals/check-footprint"
answer: "A step of goals/check-footprint"
decides: goals/check-footprint#16
---

I chose how the clean-up of
[orphaned package folders](2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md) is built: as
step 16 of [check-footprint](../../../goals/check-footprint/PLAN.md), the goal that owns the leftovers command and its
rules, in one pull request once main is green. The agent recommended the same.

Turned down: a goal of its own, a whole packet for one kind and two hook jobs, and recording the decisions with no
step.

To reverse: move the step to a packet of its own before it is built.
