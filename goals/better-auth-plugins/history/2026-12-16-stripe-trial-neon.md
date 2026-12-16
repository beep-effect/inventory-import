---
type: History
title: "Stripe trial stopped during the Neon migration"
description: "The AWS runner timed out before Checkout. Alchemy destroyed the partial deployment and the provider reads confirmed cleanup."
---

# Stripe trial on December 16

[Run 49711916476](https://github.com/beep-effect/inventory-import/actions/runs/49711916476), attempt 1,
used `main` at `ca1307911f94d35dcdac0b3a565fbce5e753ebca` after [#1954](https://github.com/beep-effect/inventory-import/pull/1954)
added the [three missing routes](2026-12-15-stripe-trial-routing.md). The provider checks, stage availability and
Stripe test-key preflight passed. All times are UTC.

At 03:45:40 the [stage job](https://github.com/beep-effect/inventory-import/actions/runs/49711916476/job/153135307449)
reported a PostgreSQL connection timeout while migrating `AuthTrialBranch`. The Neon project advertised port
5432. The AWS fleet's outbound TCP rules cover ports 443, 80 and 53. The run stopped before roster preparation
and Checkout. Step 18 still needs the cross-organization refusals, card-free Checkout, signed delivery and
duplicate-event readback. For the retry, [only the stage job will run on GitHub-hosted Ubuntu](../decisions/2026-12-16-only-the-trial-stage-runs-on-github-hosted-ubuntu.md).

## Cleanup of the partial deployment

The failed deploy never returned stack outputs. No live removal record or trial artifact existed.
The [cleanup job](https://github.com/beep-effect/inventory-import/actions/runs/49711916476/job/153136807552)
failed its artifact steps but ran Alchemy destroy through project deletion at 03:47:40.
We retained resource IDs from the partial Alchemy state before destroy and verified them separately.

- `trial-stripe --phase removed` checked Stripe test metadata for run `49711916476-1`. Product
  `prod_VohHqw70MNEeg9` and price `price_1Un3tD9omomQmicjm70xqBaj` were archived, customer
  `cus_VomjVIsz2ve1u8` was deleted and webhook `we_1Un99e9omomQmicjvXiga2ox` was absent.
- Preview account `29979135c6a99c5286187fac6a73f005` returned HTTP 404 for D1
  `df23bf98-753d-4f1d-bb5d-d037e4cdbf0a`. No matching Worker or Hyperdrive configuration appeared in the account listings.
- Neon returned HTTP 404 for `wild-breeze-85190445`. Organization `org-floral-mode-51795665` recorded the
  project's deletion at 03:48:55. The migration failed before Alchemy returned a child branch ID.
- A fresh Alchemy listing passed `trial-available`. The full `trial-removed` check could not run without the original
  live record. No payment was made.
