---
type: History
title: "Stripe test checkout stopped at the integration route list"
description: "The first hosted Stripe trial verified the catalog and teardown. The cross-organization request returned 404 before authorization."
---

# Stripe trial on December 15

After [the test key was supplied](../decisions/2026-12-15-the-stripe-test-key-is-handed-over-in-a-private-card.md),
[run 49659271843](https://github.com/beep-effect/inventory-import/actions/runs/49659271843) ran
`proof=stripe` on `main` at `25c6e2cbe5586c634e4efb11d298d51bc548db46`, attempt 1.
The provider and empty-customer checks passed. Alchemy provisioned the preview stage and Stripe test objects.
The run retained the provider IDs and the removal receipt before preparing nine synthetic identities.

At 22:09:49 UTC the [proof job](https://github.com/beep-effect/inventory-import/actions/runs/49659271843/job/152953624599)
read back the Stripe product, USD 0 recurring price, Prairie customer and webhook endpoint. At 22:09:52 UTC the
Northline-only session received HTTP 404 on `POST /api/auth/subscription/upgrade`. The proof requires HTTP 401
from the membership check. The trial route list omitted upgrade, subscription list and the Stripe webhook.

The fix admits those three exact paths through the integration plugin switch. The regression test checks that a
viewer receives HTTP 401 for both subscription operations, an unsigned webhook receives HTTP 400, and all three
paths stay closed on staging. Step 18 still needs a fresh hosted run to prove cross-organization refusal,
card-free checkout, signed webhook delivery and duplicate handling.

## Removal

The [cleanup job](https://github.com/beep-effect/inventory-import/actions/runs/49659271843/job/152955487488)
verified at 22:10:58 UTC that Stripe archived product `prod_VohHqw70MNEeg9` and price
`price_1Un3tD9omomQmicjm70xqBaj`, deleted customer `cus_VohHasKgLio5hc` and removed endpoint
`we_1Un3tC9omomQmicj6iFkH65J`. At 22:12:33 UTC `trial-removed` reported both Workers, D1, Hyperdrive,
both Neon branches and project `proud-sky-43050165` absent against the retained receipt. No card was entered.
