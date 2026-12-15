---
type: Decision
title: "Agents run the Stripe and Dub live proofs; Benjamin runs the live sign-ins"
date: 2026-12-14
state: answered
decides: goals/better-auth-plugins
chose: benjamin
asked: dialog
options:
  - "Agents: Stripe, Dub"
  - "All three with me"
  - "Hold all of them"
recommended: "Agents: Stripe, Dub"
answer: "Agents: Stripe, Dub"
---

# Agents run the Stripe and Dub live proofs; Benjamin runs the live sign-ins

I chose; the agent recommended the same.

## Question

Three steps of the [plan](../PLAN.md) wait on live proofs: Microsoft and Google One Tap sign-in (step 9), Stripe in
test mode (step 18) and Dub (step 19). The sign-ins need a person at a real account. Who runs which?

## Answer

Agents: Stripe, Dub. Agents run the Stripe test-mode and Dub hosted proofs now, with the test keys already stored.
I run the Microsoft and One Tap sign-ins myself. No payment method or paid plan is added.

## Rationale

Stripe's test mode and Dub need no person, so [their hold](2026-12-11-hold-stripe-and-dub-live-proofs-for-benjamin.md)
ends with my return. A live sign-in at my own accounts stays mine, so
[step 9 stays doing](2026-12-12-step-9-holds-live-interactive-sign-ins.md) until I have run it.

## How to reverse

Record a new decision before the proofs run.
