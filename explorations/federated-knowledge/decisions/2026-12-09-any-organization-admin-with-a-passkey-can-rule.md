---
type: Decision
title: "Any organization admin with a registered passkey can rule"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Any admin of the organization with a registered passkey; a second person is then a role, not a change of code"
  - "Benjamin's member id only"
recommended: "Any admin of the organization with a registered passkey; a second person is then a role, not a change of code"
answer: "Any admin of the organization with a registered passkey; a second person is then a role, not a change of code"
---

# Any organization admin with a registered passkey can rule

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same. This is a design decision only, with no account membership or live credential changes.

## Question

Who is permitted to issue rulings (`AcceptProposal`, `RejectProposal`, `WithdrawPublication`) in code?

## Answer

Scope ruling authority in code to any admin of the same organization who holds a registered passkey.

## Rationale

Matches the existing `packages/access` organization role model so adding a second reviewer later is a role assignment rather than a code change, while keeping Benjamin as the sole admin in the pilot ([D02](2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md)).

## How to reverse

A new decision that restricts rulings to an explicit member id allowlist or introduces a dedicated reviewer role.
