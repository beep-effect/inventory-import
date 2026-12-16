---
type: Decision
title: "A Cleared proposal reuses its dependency reason code"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Reuse the same dependency Reason code as the Blocked version it clears, rendered in cleared tense (e.g., \"Pull request {number} merged\", \"Cleared by Benjamin\") — keeps one closed list of six codes and pairs directly with ProbeNotForThisBlocker."
  - "Add separate ClearedReason codes (e.g., PullRequestMerged, GoalCompleted, ClearedByBenjamin)."
  - "Carry Reason on Blocked only; Cleared renders from its probe or \"Cleared by Benjamin\"."
recommended: "Reuse the same dependency Reason code as the Blocked version it clears, rendered in cleared tense (e.g., \"Pull request {number} merged\", \"Cleared by Benjamin\") — keeps one closed list of six codes and pairs directly with ProbeNotForThisBlocker."
answer: "Reuse the same dependency Reason code as the Blocked version it clears, rendered in cleared tense (e.g., \"Pull request {number} merged\", \"Cleared by Benjamin\") — keeps one closed list of six codes and pairs directly with ProbeNotForThisBlocker."
---

# A Cleared proposal reuses its dependency reason code

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

What reason should a `Cleared` proposal carry?

## Answer

A `Cleared` proposal carries the same dependency `Reason` code as the `Blocked` version it clears. The locale
catalog renders each code in blocked tense when `state` is `Blocked` and in cleared tense when `state` is `Cleared`
(such as "Pull request {number} merged", "Goal {goal} is done", "Cleared by Benjamin").

## Rationale

One closed list of six `Reason` codes keeps the contract small and pairs directly with `ProbeNotForThisBlocker`
without duplicating every dependency across a second `ClearedReason` union
([design spine](../design/00-spine.md#the-proposed-reason-codes)).

## How to reverse

A new decision that introduces a separate `ClearedReason` union or makes `reason` optional on `Cleared`.
