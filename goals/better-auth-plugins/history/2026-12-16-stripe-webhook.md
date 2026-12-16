---
type: History
title: "Stripe Checkout and signed webhook delivery for Prairie"
description: "The test subscription stayed at one row after Stripe accepted a resend. Northline could neither start Checkout nor read Prairie's subscription."
---

# Stripe test-mode proof on December 16

[Run 49775782149](https://github.com/beep-effect/inventory-import/actions/runs/49775782149), attempt 1,
ran on `main` at `4f77eb8876aa1d068a627830dfc6dcecf88b9724`. The
[provider check](https://github.com/beep-effect/inventory-import/actions/runs/49775782149/job/153345915559)
passed on AWS. The [stage job](https://github.com/beep-effect/inventory-import/actions/runs/49775782149/job/153346815370)
ran on GitHub-hosted Ubuntu under the [runner decision](../decisions/2026-12-16-only-the-trial-stage-runs-on-github-hosted-ubuntu.md).

## Checkout and delivery

- At 10:35:00 UTC the Northline-only member received HTTP 401 for both starting Checkout and
  listing Prairie's subscriptions. Prairie's administrator saw no subscription before Checkout.
- The administrator opened a USD 0 test session for Prairie. Inventory rejected an unsigned
  webhook with HTTP 400. At 10:35:06 UTC a fresh browser without an Inventory session submitted
  the hosted trial form without card details.
- At 10:35:12 UTC Stripe showed a completed Checkout and a trialing subscription for the expected
  customer and price. No payment method was attached. The invoice check found zero due and zero paid.
  Inventory returned exactly one trialing row for Prairie with the matching plan, price and Stripe
  subscription ID after signed delivery.
- Stripe recorded delivery of the matching `customer.subscription.created` event and accepted a
  resend to this run's endpoint. Five seconds later, at 10:35:18 UTC, Prairie still had exactly one
  row with the same row ID, Stripe subscription ID, status and trial dates.

The proof uses Distilled for provider reads. It sends the retry request directly to Stripe's
event retry endpoint because the pinned Distilled package lacks the resend operation.

## Removal

The [AWS cleanup job](https://github.com/beep-effect/inventory-import/actions/runs/49775782149/job/153348313748)
confirmed cancellation of the same test subscription at 10:36:53 UTC. At 10:37:11 UTC Stripe
confirmed that the product and price were archived, the customer was deleted and the webhook
endpoint was absent. All four Stripe IDs matched the retained deployment record.

By 10:38:35 UTC the removal check reported all seven recorded resources absent. The two Workers,
D1 database, Hyperdrive configuration, both Neon branches and project `cool-band-75396192` matched
the IDs recorded for this run. All three jobs passed.
