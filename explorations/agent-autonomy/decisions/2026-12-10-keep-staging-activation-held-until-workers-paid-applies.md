---
type: Decision
title: Keep staging activation held and legacy staging quiesced until Workers Paid applies
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Keep held, fix billing"
  - "Turn old staging back on"
  - "I'll check the account ID first"
recommended: "Keep held, fix billing"
answer: "Keep held, fix billing"
---

# Keep staging activation held and legacy staging quiesced until Workers Paid applies

## Question

Steps 5 and 6 of the isolated staging cutover succeeded on `main` (`243c19a9dc`), deploying `Website`
(`inventory-website-staging-hgxdu2givsgjk2yz`) and `ModelWorker` (`4be8373d…`) against restored D1 `4373ed9c…` and
restored `Catalog.Domain` (`f76f6fbc…`) and `Usage.Domain` (`2481ed01…`) in `Inventory Import Staging` (`86180979…`).
Step 7 verified unauthenticated 401s, restored items and imports (including the Acceptance import: 200 rows, 155
imported, 45 not imported), and cross-tenant 404 isolation, but `POST /api/auth/sign-in/email`, `GET /api/v1/imports/open`
(`org_northline`), and `GET /api/v1/imports/:id` (own imports) returned `HTTP 503 / Error 1102: Worker exceeded resource
limits` (`cf-ray: a67a632f89601425-MSP`, etc.). Combined with the earlier Workflows `10208` refusal on `86180979…`,
Cloudflare is still enforcing the 10ms Workers Free CPU cap on `86180979…`. How should we proceed while billing is
resolved?

- **Keep held, fix billing.** Keep activation (`GitHub.stack.ts` apply and `STAGING_DEPLOY_ENABLED`) held and keep
  legacy staging (`29979135…`) quiesced and untouched while Benjamin resolves Workers Paid on `86180979…`. Preserves
  the clean quiesced checkpoint so no D1 or model re-reconciliation is needed before re-running Step 7 verification.
- **Turn old staging back on.** Re-enable legacy staging's `workers.dev` immediately while billing is investigated;
  requires re-quiescing and re-reconciling D1 and models before activation later.
- **I'll check the account ID first.** Check whether Workers Paid was applied to a different Cloudflare account ID
  before deciding next steps.

## Answer

Keep held, fix billing. I chose; the agent recommended the same.

Activation stays held, legacy staging (`29979135…`) stays quiesced and nothing is deleted, and fixing the Workers Paid
entitlement on `86180979…` stays with Benjamin (billing is a hard stop). Once Benjamin confirms Workers Paid applies
to `86180979…`, the agent re-runs the Step 7 sign-in and `/api/v1/imports/:id` / `/open` verification checks before
proceeding with activation as
[the cutover runbook](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md) specifies.

## How to reverse

Re-enable legacy staging's `workers.dev` address before activation (following the runbook's re-quiesce and
re-reconciliation rule before resuming Steps 5–7 later).
