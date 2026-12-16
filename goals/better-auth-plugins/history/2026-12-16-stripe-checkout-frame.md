---
type: History
title: "Stripe put the trial button inside its hosted form"
description: "The browser reached Checkout but searched only the top document. The trial stopped before submission and cleanup passed."
---

# Stripe Checkout on December 16

[Run 49743411048](https://github.com/beep-effect/inventory-import/actions/runs/49743411048), attempt 1,
used `main` at `38f7ffd8e389a108c78ac0d9953667b9b2022596`. The
[stage job](https://github.com/beep-effect/inventory-import/actions/runs/49743411048/job/153237985663)
refused both Northline requests for Prairie with HTTP 401. Prairie's administrator opened a
USD 0 test session. Inventory rejected the unsigned webhook with HTTP 400. The browser timed out
looking for “Start trial” in the top document at 07:28:58 UTC.

A separate unsubmitted USD 0 test Checkout showed the seven-day trial summary on
`checkout.stripe.com` and the button inside a `js.stripe.com` frame. The diagnostic session
was expired and its inline price was inactive. Neither session received card details.

The trial command now checks both Stripe origins as the form loads and looks for visible card
fields across all frames before clicking. Step 18 still needs a hosted run to verify completion,
signed delivery and the subscription after a duplicate event.

## Removal

The [AWS teardown](https://github.com/beep-effect/inventory-import/actions/runs/49743411048/job/153239576912)
passed. At 07:30:48 UTC Stripe confirmed that the product and price were archived, the customer
was deleted and the webhook endpoint was absent. At 07:32:11 UTC the removal check reported
both Workers, D1, Hyperdrive, both Neon branches and project `jolly-cake-66459148` absent.
