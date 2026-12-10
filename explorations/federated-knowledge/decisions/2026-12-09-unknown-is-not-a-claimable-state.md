---
type: Decision
title: "Unknown is not a claimable state"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "No — only Blocked and Cleared can be claimed; \"Not known\" appears where no version applies."
  - "Yes — add \"Unknown\" as a third claimable state that you can accept when nobody knows."
recommended: "No — only Blocked and Cleared can be claimed; \"Not known\" appears where no version applies."
answer: "No — only Blocked and Cleared can be claimed; \"Not known\" appears where no version applies."
---

# Unknown is not a claimable state

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

Should "Unknown" be a claimable state?

## Answer

No. Proposals and versions carry only `Blocked` or `Cleared`. `NotKnown` is the read answer when no unrefuted
version applies at the requested `(validAt, knownAt)` pair.

## Rationale

Keeping `BlockerState` binary prevents agents from proposing "Unknown" to clear or muddy a blocker, while still
preserving honest absence of knowledge in `WorkItemAnswer` ([design spine](../design/00-spine.md#the-states-of-each-record-and-the-words-a-person-reads)).

## How to reverse

A new decision that adds `Unknown` to `BlockerState` and defines its probe and transition rules.
