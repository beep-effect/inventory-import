---
type: Decision
title: "A proposal starting later than submit time is refused"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Refused (StartsInTheFuture) — nothing can be published about a future validFrom time."
  - "Allowed — a proposal may carry a future validFrom and is shown with its start."
recommended: "Refused (StartsInTheFuture) — nothing can be published about a future validFrom time."
answer: "Refused (StartsInTheFuture) — nothing can be published about a future validFrom time."
---

# A proposal starting later than submit time is refused

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

Should a proposal with a `validFrom` later than the submit time be refused or allowed?

## Answer

Refused with `StartsInTheFuture` when `validFrom > ctx.now` at `SubmitProposal`. Nothing is proposed or published
about a future valid-time start.

## Rationale

Blockers and clearances are evidence-backed facts about what has already happened, not scheduled future states
([design spine](../design/00-spine.md#open-for-benjamin)).

## How to reverse

A new decision that removes `StartsInTheFuture` and defines how future-dated versions appear on the queue and pulse.
