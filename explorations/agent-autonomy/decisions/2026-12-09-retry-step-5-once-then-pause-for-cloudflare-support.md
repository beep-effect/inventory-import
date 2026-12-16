---
type: Decision
title: Retry Step 5 once after three hours, then pause for Cloudflare support if 10208 persists
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Retry Step 5 deploy once now; if 10208 persists, stay paused for Cloudflare support"
  - "Retry once; if 10208 persists, open a PR to omit ConfirmPlanSweep's cron on staging"
  - "Keep Step 5 paused and re-enable legacy staging workers.dev now"
  - "Leave both Step 5 paused and legacy staging quiesced until you check Cloudflare"
recommended: "Retry Step 5 deploy once now; if 10208 persists, stay paused for Cloudflare support"
answer: "Retry Step 5 deploy once now; if 10208 persists, stay paused for Cloudflare support"
---

# Retry Step 5 once after three hours, then pause for Cloudflare support if 10208 persists

## Question

More than three hours after the bounded retry (`2026-12-10T00:37:00.378Z`, `cf-ray: a6782db58dcc8569-MSP`) recorded in
[the earlier retry decision](2026-12-09-bounded-retry-for-staging-workflows-cron-entitlement.md), restored `Database`
(`4373ed9c…`) and `ModelWorker` (`4be8373d…`) remain intact in `Inventory Import Staging` (`86180979…`), and legacy
staging (`29979135…`) remains quiesced (HTTP 404). Because `STAGING_CLOUDFLARE_API_TOKEN` cannot read `/subscriptions`
(error `10000`), retrying `ConfirmPlanSweep` is the only check of whether Cloudflare propagated Workers Paid to
Workflows crons. How should we proceed?

- **Retry Step 5 deploy once now; if 10208 persists, stay paused for Cloudflare support.** Tests propagation after 3+
  hours while keeping staging identical to production. Stops with fresh `cf-ray` and UTC evidence if `10208` persists.
- **Retry once; if 10208 persists, open a PR to omit `ConfirmPlanSweep`'s cron on staging.** Unblocks isolated staging
  deploy at the cost of diverging staging from production and relaxing `Retention.test.ts`.
- **Keep Step 5 paused and re-enable legacy staging `workers.dev` now.** Restores legacy traffic immediately, requiring
  re-quiescing and full D1 + model reconciliation before resuming Steps 5–7 later.
- **Leave both Step 5 paused and legacy staging quiesced until you check Cloudflare.** Makes no Cloudflare calls now.

## Answer

I chose to retry Step 5 once now and stay paused for Cloudflare support if `10208` persists; the agent recommended the
same.

The retry ran at `2026-12-10T03:56:51Z` (`alchemy deploy --stage staging --include Database --include ModelWorker`) and
again failed on `ConfirmPlanSweep` with `workflows.api.error.workflow.cron_requires_paid_plan`. A direct witness call
at `2026-12-10T03:57:23.483Z` returned HTTP 403, code `10208`, `cf-ray: a679533e1c288569-MSP`. Deploy attempts remain
paused with restored resources and legacy rollback preserved, recorded in
[the cutover runbook](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md).

## How to reverse

Once Cloudflare resolves the Workflows cron entitlement on `86180979…`, resume Steps 5–7 (provided legacy stayed
quiesced; otherwise re-quiesce and re-reconcile first). Alternatively, record a new decision to drop `ConfirmPlanSweep`'s
cron on staging or to re-enable legacy staging's `workers.dev` while waiting.
