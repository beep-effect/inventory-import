---
type: Decision
title: "Plan for two passkeys registered from the start"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Two passkeys registered from the start"
  - "One passkey and a recovery path"
  - "One passkey, the risk accepted"
recommended: "Two passkeys registered from the start"
answer: "Two passkeys registered from the start"
---

# Plan for two passkeys registered from the start

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same. This is a design decision only, with no account membership or live credential changes.

## Question

How should the pilot plan for a lost passkey?

## Answer

Plan for two passkeys registered from the start, without building a separate unsigned recovery bypass for rulings.

## Rationale

Preserves the invariant that every ruling carries a verified passkey signature ([D16](2026-12-09-a-passkey-touch-signs-each-decision.md)) while avoiding lockout if one authenticator is lost.

## How to reverse

A new decision that specifies an explicit recovery workflow or accepts single-passkey risk.
