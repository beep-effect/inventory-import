---
type: Decision
title: "RejectProposal accepts a closed list of return reasons"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Closed list only (EvidenceDoesNotSay, WrongStep, WrongStart, AlreadyPublished, NotABlocker, NeedsAnotherReason) — keeps returns structured and prevents free-text instructions from leaking back to agents."
  - "Closed list plus one optional line of your own words."
  - "Free text only."
recommended: "Closed list only (EvidenceDoesNotSay, WrongStep, WrongStart, AlreadyPublished, NotABlocker, NeedsAnotherReason) — keeps returns structured and prevents free-text instructions from leaking back to agents."
answer: "Closed list only (EvidenceDoesNotSay, WrongStep, WrongStart, AlreadyPublished, NotABlocker, NeedsAnotherReason) — keeps returns structured and prevents free-text instructions from leaking back to agents."
---

# RejectProposal accepts a closed list of return reasons

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

What return reasons should `RejectProposal` accept?

## Answer

Only the closed list of six return reasons: `EvidenceDoesNotSay`, `WrongStep`, `WrongStart`, `AlreadyPublished`,
`NotABlocker` and `NeedsAnotherReason`. No free-text note is attached to a rejection.

## Rationale

Structured return reasons give proposing agents a clear signal without opening a free-text instruction channel back
into agent sessions ([design spine](../design/00-spine.md#the-proposed-reason-codes)).

## How to reverse

A new decision that adds a return reason code or permits an optional short note on rejections.
