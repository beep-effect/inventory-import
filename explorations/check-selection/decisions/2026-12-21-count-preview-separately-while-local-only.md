---
type: Decision
title: Count Preview separately while the app is local-only
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow only the disabled Preview job while local-only"
  - "Keep the acceptance box open until Preview runs again"
recommended: "Allow only the disabled Preview job while local-only"
answer: "Allow only the disabled Preview job while local-only"
---

# Count Preview separately while the app is local-only

## Question

The [full plan](../../../goals/back-pressure/history/2026-12-21-refusal-steps.md#the-plan-after-the-relevance-timeout-change)
still selects Preview. How should back-pressure compare the workload with the before week
while the [December 19 decision](2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md)
prevents that job from starting?

## Answer

Benjamin allowed only Preview to stay disabled during local-only operation. Keep the
16 Preview refusals in the before week's 2,324 late refusals. Every other job and task
remains required. This changes the workload comparison alone. It leaves deployments off
and changes neither the merge gate nor the observation window.

## Reversal

When local-only operation ends, require Preview to run again in the workload comparison.
