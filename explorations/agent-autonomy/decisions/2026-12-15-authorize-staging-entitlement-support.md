---
type: Decision
title: Authorize a Cloudflare support inquiry for the isolated staging entitlement
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Authorize a Cloudflare support request to correct the existing entitlement without changing billing — Have the agent open a Cloudflare support inquiry citing Ray a6a575d6dfa95b23-MSP without touching payment methods or paid plans, then rerun Step 7 and better-auth-api Step 11 once limits.cpu_ms=30000 is accepted."
  - "Keep staging held while Benjamin updates the isolated staging Cloudflare plan directly — Wait for Benjamin to enable Workers Paid on Inventory Import Staging (paid plans are a Benjamin-only hard stop), then notify the thread to rerun Step 7."
  - "Keep isolated staging held pending independent provider resolution — Let PR #1846 land and pause staging cutover, better-auth-api Step 11, doc-site Step 6, and repository-acceptance Step 7 for now."
recommended: "Authorize a Cloudflare support request to correct the existing entitlement without changing billing — Have the agent open a Cloudflare support inquiry citing Ray a6a575d6dfa95b23-MSP without touching payment methods or paid plans, then rerun Step 7 and better-auth-api Step 11 once limits.cpu_ms=30000 is accepted."
answer: "Authorize a Cloudflare support request to correct the existing entitlement without changing billing — Have the agent open a Cloudflare support inquiry citing Ray a6a575d6dfa95b23-MSP without touching payment methods or paid plans, then rerun Step 7 and better-auth-api Step 11 once limits.cpu_ms=30000 is accepted."
---

# Authorize a Cloudflare support inquiry for the isolated staging entitlement

## Question

Isolated staging (Inventory Import Staging) reproduced Error 1102 under load because Cloudflare refused Website
`limits.cpu_ms=30000` with HTTP 400 code 100328 ("CPU limits are not supported for the Free plan", Ray
`a6a575d6dfa95b23-MSP`), holding activation and better-auth-api Step 11 (evidence queued in
[PR #1846](https://github.com/beep-effect/inventory-import/pull/1846)). How should the staging-remediation thread proceed?

## Answer

I chose the support inquiry. The agent recommended the same. Ask Cloudflare to correct the existing Workers
entitlement for Inventory Import Staging. Cite Ray `a6a575d6dfa95b23-MSP`. Change no payment method, plan,
billing setting, DNS record, organization membership or production resource.

Once Cloudflare accepts the 30,000 ms Website CPU limit, repeat the full
[Step 7 verification](../../../goals/consoles-as-code/history/2026-12-09-staging-cutover-runbook.md).
The [activation condition](2026-12-10-workers-paid-applies-and-staging-hold-is-released.md) still applies.
Proceed to [Better Auth Step 11](../../../goals/better-auth-api/PLAN.md) once staging passes and its prerequisites hold.

## How to reverse

Stop further support follow-up and leave activation and the PostgreSQL cutover on hold. A submitted inquiry
remains in Cloudflare's support history.
