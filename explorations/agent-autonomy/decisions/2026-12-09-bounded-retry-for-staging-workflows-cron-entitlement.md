---
type: Decision
title: Bounded retry for staging Workflows cron entitlement before pausing deploy
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
decides: goals/consoles-as-code#4
options:
  - "Wait a few minutes for Cloudflare entitlement propagation and run one bounded retry"
  - "Disable ConfirmPlanSweep's cron schedule on staging"
  - "Pause the cutover and re-enable legacy staging's workers.dev"
recommended: "Wait a few minutes for Cloudflare entitlement propagation and run one bounded retry"
answer: "Wait a few minutes for Cloudflare entitlement propagation and run one bounded retry"
---

# Bounded retry for staging Workflows cron entitlement before pausing deploy

## Question

After Benjamin confirmed Workers Paid showed Active on `Inventory Import Staging` (`86180979…`), Cloudflare's Workflows
API still returned HTTP 403 (`code 10208: workflows.api.error.workflow.cron_requires_paid_plan`) on `ConfirmPlanSweep`.
How should the cutover proceed?

- **Wait a few minutes and run one bounded retry.** Allow Cloudflare billing entitlement propagation, retry the same
  scheduled Workflow once while retaining the restored resources, and capture the UTC timestamp and `cf-ray` header if
  `10208` persists, pausing deploy attempts and preserving rollback.
- **Disable `ConfirmPlanSweep`'s cron schedule on staging.** Diverges staging from production via a code change.
- **Pause and re-enable legacy staging.** Restores legacy traffic immediately.

## Answer

The orchestrator selected the bounded retry under delegated authority (matching Benjamin's selection in dialog). The
bounded retry ran at `2026-12-10T00:37:00.378Z` and still returned HTTP 403 (`code 10208`,
`cf-ray: a6782db58dcc8569-MSP`). Deploy attempts are now paused, restored resources and legacy rollback are preserved,
and the service evidence is recorded in
[the cutover runbook](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md).

## How to reverse

Once Cloudflare Workflows accepts scheduled crons on `86180979…` (or if Benjamin chooses to remove the cron on staging),
resume Step 5 (`ModelWorker` in-place update), Step 6 (guarded deploy with retention flags) and Step 7 (verification),
provided legacy staging stayed quiesced throughout. To restore legacy staging immediately instead, re-enable
`workers.dev` on `inventory-website-staging-udqx6w33wfxvivtb`; if legacy `workers.dev` is re-enabled for any period,
quiesce legacy again and re-run D1 and model reconciliation against the current legacy state before resuming Steps 5–7.
