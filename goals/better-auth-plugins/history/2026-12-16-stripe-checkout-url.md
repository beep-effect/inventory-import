---
type: History
title: "Stripe returned a second hosted Checkout path"
description: "The trial migrated Neon, refused both cross-organization requests and opened a zero-dollar session. URL validation stopped the browser."
---

# Stripe Checkout on December 16

[Run 49714628676](https://github.com/beep-effect/inventory-import/actions/runs/49714628676), attempt 1,
ran on `main` at `c43dcb296c8ebe5a9a6ed29e399eeb60bf6f4a79`. Under the
[runner decision](../decisions/2026-12-16-only-the-trial-stage-runs-on-github-hosted-ubuntu.md),
the provider and teardown jobs ran on AWS. The [stage job](https://github.com/beep-effect/inventory-import/actions/runs/49714628676/job/153143956605)
ran on GitHub-hosted Ubuntu, completed the Neon migration and retained the live removal record.

At 04:04:07 UTC Inventory refused the Northline-only account's requests to upgrade Prairie and read its
subscriptions. Both returned HTTP 401. Prairie's administrator received HTTP 200 on upgrade. The CLI
rejected the response before opening Checkout. A Stripe test-mode read for this run's customer showed
an open subscription session for USD 0 with payment method collection set to `if_required`. The URL
used `https://checkout.stripe.com/g/pay/` followed by the session ID. The decoder expected `/c/pay/`.

The revised decoder accepts both paths for the same test session ID. Step 18 remains open for a new
hosted run to submit Checkout, verify the signed webhook and check duplicate delivery.

## Removal

The [AWS cleanup job](https://github.com/beep-effect/inventory-import/actions/runs/49714628676/job/153145014734)
completed the session expiration step at 04:05:35 UTC and destroyed the stage at 04:05:53 UTC.
Stripe readback at 04:05:55 UTC confirmed the product and price were archived, the customer was
deleted and the webhook endpoint was absent. No card was entered.
At 04:07:38 UTC `trial-removed` reported all seven resources absent against the retained receipt.
These were the two Workers, D1, Hyperdrive, both Neon branches and project `restless-sea-77725082`.
