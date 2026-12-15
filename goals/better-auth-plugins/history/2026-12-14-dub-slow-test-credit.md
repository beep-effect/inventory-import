---
type: History
title: "Dub slow-test credit and Free-plan API check (step 19)"
description: "Records the 2026-12-14 Dub Free-plan API block on MARKETING_DUB_TOKEN and credits packages/access/host/test/DubLead.slow.test.ts to close Step 19."
---

# Dub slow-test credit and Free-plan API check (step 19)

Per [Benjamin's 2026-12-14 decision](../decisions/2026-12-14-credit-dub-slow-test-for-step-19.md), Step 19 in
[the plan](../PLAN.md) closes on slow-test credit for `packages/access/host/test/DubLead.slow.test.ts` without a live
Dub API run.

## Implementation and slow-test evidence on `main`

`packages/access/host/src/DubLead.config.ts` and `packages/access/host/test/DubLead.slow.test.ts` run in hosted CI
under `Slow tests and the data grid` (`packages/access/host` `test:slow`) and verify the full
[agreed field contract](../../../decisions/2026-12-05-dub-receives-its-click-id-and-the-user-id-only.md):

1. `"stays off without a token"`: `configuredDub` returns `O.none()` when no Dub token is configured and `O.some(...)`
   with plugin id `"dub"` when configured.
2. `"sends the click id and the user id only after an admitted email sign-up"`:
   - Admitted sign-up with a `dub_id` cookie (`clk_prairie`) sends one lead payload containing
     `{ clickId: "clk_prairie", customerExternalId: user.user.id, eventName: "Sign Up" }` and no extra fields.
   - Sign-up without a `dub_id` cookie succeeds with HTTP `200` and sends zero Dub events.
   - Refused sign-up (`mayCreateAccount` returning `false`) returns non-`200` and sends zero Dub events.

## Live Dub API probe (`2026-12-14`)

Probing the configured token (`MARKETING_DUB_TOKEN` in `beep-dev-secrets`, item `beep-marketing`) against `https://api.dub.co`
confirmed valid authentication on a Free-tier workspace where lead/conversion tracking APIs are disabled:

- `GET /domains` -> HTTP `200` (`[]`)
- `GET /links` -> HTTP `200` (`[]`)
- `GET /customers?limit=1` -> HTTP `403` (`{"error":{"code":"forbidden","message":"Unauthorized: Need higher plan."}}`)
- `GET /events?event=leads&limit=1` -> HTTP `429` (`x-ratelimit-limit: 0`)
- `GET /analytics?event=leads` -> HTTP `429` (`x-ratelimit-limit: 0`)

Live lead tracking on Dub requires a Dub Business plan ($81–$90/mo), which would add paid spend and was refused per
the Step 19 decision.

## Cost and teardown

- Spend incurred: `$0.00`.
- Resources created or modified: none (no hosted integration stage or Dub link/lead was created, so no teardown readback
  applies).
