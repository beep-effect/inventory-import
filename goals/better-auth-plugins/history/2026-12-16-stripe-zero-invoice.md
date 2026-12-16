---
type: History
title: "Stripe marked a zero-dollar trial invoice paid"
description: "Hosted Checkout completed without a card. The proof stopped at the payment status before it checked Inventory's subscription."
---

# Stripe Checkout on December 16

[Run 49754276158](https://github.com/beep-effect/inventory-import/actions/runs/49754276158), attempt 1,
ran on `main` at `f1d04caf846aad852106f89db14bf076d5614e5e`. The
[stage job](https://github.com/beep-effect/inventory-import/actions/runs/49754276158/job/153273990518)
verified HTTP 401 for both Northline requests against Prairie and HTTP 400 for an unsigned webhook.
At 08:43:25 UTC Chromium clicked “Start trial” in Stripe's form without entering card details.
At 08:43:30 UTC the proof rejected the completed session because it expected `no_payment_required`.

A Stripe test-mode read matched the Checkout session to the run metadata, customer and canceled
subscription. The session was complete with `payment_status=paid`, a USD 0 total and no payment
intent. The invoice showed USD 0 due and USD 0 paid. The subscription creation event showed
`trialing` with no default payment method.

The proof now accepts either status for a completed USD 0 test subscription with no payment intent
and checks the customer again. Step 18 still needs to verify Inventory's row after signed delivery
and after resending the event. This run stopped before those reads.

## Removal

The [AWS cleanup job](https://github.com/beep-effect/inventory-import/actions/runs/49754276158/job/153279400359)
verified cancellation at 08:45:17 UTC. At 08:45:34 UTC it confirmed the product and price were
archived, the customer was deleted and the webhook endpoint was absent. By 08:47:11 UTC it had
verified both Workers, D1, Hyperdrive, both Neon branches and project `silent-mode-03316416`
absent against this run's removal record.
