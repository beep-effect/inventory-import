---
type: Decision
title: Inventory Import Staging uses Workers Paid and approves the empty-stub exception
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Upgrade Inventory Import Staging to Workers Paid and approve the 1 empty-stub exception"
  - "Disable ConfirmPlanSweep's cron schedule on staging (stay on Free plan)"
  - "Pause the cutover and re-enable legacy staging's workers.dev"
recommended: "Upgrade Inventory Import Staging to Workers Paid and approve the 1 empty-stub exception"
answer: "Upgrade Inventory Import Staging (86180979…) to Workers Paid ($5/mo) and approve the 1 empty-stub (hasStoredData: false) Catalog exception"
---

# Inventory Import Staging uses Workers Paid and approves the empty-stub exception

## Question

During phase 2 of the isolated staging cutover ([runbook](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md)),
two decisions required Benjamin:

1. **Cloudflare plan (hard stop).** Deploying `ModelWorker` / `ConfirmPlanSweep` to `Inventory Import Staging`
   (`86180979…`) failed with `workflows.api.error.workflow.cron_requires_paid_plan` (HTTP 403, code 10208) because
   the account was on the Cloudflare Free plan, and adding a paid plan is a hard stop.
2. **Step 4 empty-stub reconciliation.** Every object with stored data in both namespaces was resolved, transferred and
   readback-verified (4/4 stored `Usage.Domain` objects, 5/5 total; 1,140/1,140 stored `Catalog.Domain` objects, plus
   86/87 empty `ItemRowsProjectionV2Run/~relay` stubs). One empty (`hasStoredData: false`) `Catalog.Domain` stub
   remained unnamed (0 KV entries, 0 SQL rows, 0 alarms). Because the runbook treats a missing name as a failure unless
   closed, should we record this single empty stub as an approved exception or redeploy the temporary `identify` Worker
   to keep searching for its name?

## Answer

Benjamin chose both recommended options by dialog:

- Upgrade `Inventory Import Staging` (`86180979…`) to Workers Paid ($5/mo) himself so staging matches production,
  including `ConfirmPlanSweep`'s scheduled Workflow.
- Approve the single unnamed `hasStoredData: false` Catalog empty-stub exception and proceed with adoption.

## How to reverse

Downgrade `Inventory Import Staging` in Cloudflare billing (removing the `ConfirmPlanSweep` cron schedule from staging
first) or re-enable legacy staging's `workers.dev` address before activation.
