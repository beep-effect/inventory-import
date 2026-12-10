---
type: Decision
title: "The pilot starts with six reason codes"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Keep the six proposed codes (WaitsOnPullRequest, WaitsOnGoal, WaitsOnStep, WaitsOnDecision, CheckFailing, WaitsOnBenjamin) — each names its dependency, and only you can clear WaitsOnStep and WaitsOnBenjamin."
  - "Use five codes without WaitsOnStep — step-on-step waits become WaitsOnBenjamin."
  - "Keep the six codes and add a StepDone probe — amends D12's closed set of five probes."
recommended: "Keep the six proposed codes (WaitsOnPullRequest, WaitsOnGoal, WaitsOnStep, WaitsOnDecision, CheckFailing, WaitsOnBenjamin) — each names its dependency, and only you can clear WaitsOnStep and WaitsOnBenjamin."
answer: "Keep the six proposed codes (WaitsOnPullRequest, WaitsOnGoal, WaitsOnStep, WaitsOnDecision, CheckFailing, WaitsOnBenjamin) — each names its dependency, and only you can clear WaitsOnStep and WaitsOnBenjamin."
---

# The pilot starts with six reason codes

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

Which closed list of reason codes should the pilot start with?

## Answer

The six proposed codes: `WaitsOnPullRequest`, `WaitsOnGoal`, `WaitsOnStep`, `WaitsOnDecision`, `CheckFailing` and
`WaitsOnBenjamin`. Four pair with probes (`PullRequestState`, `GoalDone`, `DecisionAnswered`, `CheckConclusion`),
and the two without probes (`WaitsOnStep` and `WaitsOnBenjamin`) can only be cleared by my own proposal.

## Rationale

Each code names its concrete dependency without adding an unproved sixth probe or folding step-on-step waits into
`WaitsOnBenjamin` ([design spine](../design/00-spine.md#the-proposed-reason-codes)).

## How to reverse

A new decision that adds or retires a reason code (and, if needed, adds a probe); earlier versions keep the code
they were published with.
