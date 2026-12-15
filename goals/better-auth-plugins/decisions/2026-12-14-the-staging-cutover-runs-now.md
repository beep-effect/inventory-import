---
type: Decision
title: "The staging cutover to PostgreSQL runs now"
date: 2026-12-14
state: answered
decides: goals/better-auth-plugins#20
chose: benjamin
asked: dialog
options:
  - "Run it on staging"
  - "Hold it"
recommended: "Run it on staging"
answer: "Run it on staging"
---

# The staging cutover to PostgreSQL runs now

I chose; the agent recommended the same.

## Question

[Step 20](../PLAN.md) moves staging's authentication store to PostgreSQL through Alchemy, with stable identifiers
read before and after. It is also [better-auth-api's step 11](../../better-auth-api/PLAN.md), and it was
[held for my return](2026-12-11-hold-stripe-and-dub-live-proofs-for-benjamin.md). Should an agent run it now?

## Answer

Run it on staging. An agent applies the cutover to staging only, reads the stable identifiers before and after, and
records the receipt and the readback.

## Rationale

Staging's sign-in records move to one PostgreSQL store and production is not touched. Both goals wait on it to
close.

## How to reverse

The cutover's own rollback ([apply and rollback](../history/2026-12-09-staging-postgres-cutover.md)), and a new
decision to hold it.
