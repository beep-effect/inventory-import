---
type: Decision
title: Workers Paid applies to staging account and staging hold is released
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Not yet, keep holding"
  - "Yes, it applies now"
recommended: "Not yet, keep holding"
answer: "Yes, it applies now"
---

# Workers Paid applies to staging account and staging hold is released

## Question

After [the earlier hold decision](./2026-12-10-keep-staging-activation-held-until-workers-paid-applies.md), does Workers
Paid now apply to Cloudflare account `Inventory Import Staging` (`86180979…`) so the isolated staging cutover can
re-verify Step 7 and proceed through activation (`STAGING_DEPLOY_ENABLED=true` in the protected `staging` environment)?

- **Not yet, keep holding.** Keep staging activation held and legacy staging (`29979135…`) quiesced while billing on
  `86180979…` is resolved.
- **Yes, it applies now.** Release the staging hold: verify Workers Paid on `86180979…` read-only and live first; if
  Step 7 passes cleanly without `Error 1102`, finish staging activation (keeping production and legacy deletion held).
  If the account fails verification, stop before activation and report back.

## Answer

Yes, it applies now. I chose; the agent recommended "Not yet, keep holding".

The staging hold was released subject to verifying Workers Paid live on `86180979…` first. Live `wrangler tail` checks
on `2026-12-10` (both on the `06:58:05Z` upload and after an authorized retained redeploy at `18:20:15Z`) still failed
with Cloudflare `HTTP 503 / Error 1102` and `outcome: "exceededCpu"` at `cpuTime: 9–10 ms` once the isolate's ~5s burst
budget was spent, so activation stayed held and no Cloudflare support ticket or billing change was made. Full evidence
is recorded in
[the staging cutover runbook](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md).

## How to reverse

Keep staging activation (`STAGING_DEPLOY_ENABLED` and the `staging` environment cutover) held until Cloudflare enforces
Workers Paid CPU limits (30s default, no 10ms cliff) on `86180979…` and Step 7 passes under `wrangler tail`, or
re-enable legacy staging (`29979135…`) under the runbook's rollback and re-reconciliation rules.
