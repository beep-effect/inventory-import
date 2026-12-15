---
type: Decision
title: "The Stripe test key is handed over in a private card"
date: 2026-12-15
state: answered
decides: goals/better-auth-plugins#18
chose: benjamin
asked: dialog
options:
  - "Private card now"
  - "I'll add it myself"
  - "Not now"
recommended: "Private card now"
answer: "Private card now"
---

# The Stripe test key is handed over in a private card

I chose; the agent recommended the same.

## Question

[Step 18](../PLAN.md) [waits for a Stripe test-mode secret key](2026-12-14-stripe-proof-waits-for-test-key-in-beep-dev-secrets.md)
in `beep-dev-secrets`, and on 2026-12-15 that vault held no Stripe item. How do I want to hand the key over?

## Answer

Private card now. I pasted the test-mode key into a private card in the agent's thread. The agent checked that it
starts with `sk_test_`, stored it without printing it, read it back and found the stored value equal to the pasted
one, and removed the card's file. The reference is
`op://beep-dev-secrets/Inventory auth-integration Stripe test mode/secret_key`. I also saved the same key in an item
of my own in `BEEP_SECRETS`; the agent compared the two and they hold the same value.

## Rationale

The key goes from Stripe's dashboard to 1Password in one step, and agents can run the hosted checkout and
signed-webhook proof. Stripe's test mode costs nothing.

- **Rejected: I'll add it myself.** Step 18 would wait on me for no gain.
- **Rejected: Not now.** Step 18 would stay `doing`.

## How to reverse

Roll the key in Stripe's dashboard. Archiving either 1Password item is mine to do.
