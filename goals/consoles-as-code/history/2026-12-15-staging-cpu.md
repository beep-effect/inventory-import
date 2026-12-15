---
type: History
title: Cloudflare refused a CPU limit on isolated staging
description: The Website returned Error 1102 across two organizations and Cloudflare reported Free plan enforcement. Activation remains held.
---

# Isolated staging still fails Step 7

On December 15 at 12:29–12:31 UTC, I repeated part of [the cutover runbook](2026-12-09-staging-cutover-runbook.md)
against Inventory Import Staging (`86180979…`). Both Workers reported standard usage with no user limit. The
staging deploy token could read Worker settings and submit a Website settings change. I made no billing request.

## What failed

On one HTTPS connection, anonymous requests for items, the items page, open imports and past imports each returned
401. The Prairie test account signed in with the staging credential and read 155 items. Its next request,
`GET /api/v1/imports/open`, returned 503 with Error 1102. An earlier open request had succeeded. On another
connection the Northline test account signed in twice and the same read failed both times.

| Organization | Response | Cloudflare Ray |
| --- | --- | --- |
| Prairie | 503 | `a6a574c91cb41345-MSP` |
| Northline | 503 | `a6a5758ba8b42c5f-MSP` |
| Northline | 503 | `a6a575a07c812c5f-MSP` |

The Website's filtered Wrangler tail captured two 503 events with outcome `exceededCpu` at 2,010 and 1,122 ms CPU.
The trace did not cover every request. These observations do not establish a fixed per-request threshold.
The probes used normal sign-in and may have left sessions and rate-limit entries. No inventory writes ran.

## What Cloudflare refused

I submitted only `{"limits":{"cpu_ms":30000}}` to the isolated Website's Worker settings endpoint by PATCH.
Cloudflare returned HTTP 400, code `100328`, Ray `a6a575d6dfa95b23-MSP`, with the message
“CPU limits are not supported for the Free plan.” This establishes what Workers enforces on this account.
The subscription itself was not inspected. The Website's bindings compared equal before and after the refusal.

| Readback | Before | After |
| --- | --- | --- |
| Website version | `e258ccb2…` | `e258ccb2…` |
| ModelWorker version | `6bcb5fa3…` | `6bcb5fa3…` |
| D1 on both Workers | `4373ed9c…` | `4373ed9c…` |
| User CPU limits on both | unset | unset |
| Hyperdrive on both | absent | absent |

Catalog, Usage and Usernames still listed namespace prefixes `f76f6fbc…`, `2481ed01…` and `79f85a40…`.
The legacy Website root returned 404. GitHub's staging environment had neither `STAGING_DEPLOY_ENABLED` nor
`STAGING_AUTH_STORE` set. No deployment, support request, legacy change or activation followed.

## Resume after the provider resolves the discrepancy

Follow the [activation decision](../../../explorations/agent-autonomy/decisions/2026-12-10-workers-paid-applies-and-staging-hold-is-released.md).
Repeat the complete Step 7 sequence under Wrangler tail beyond the initial CPU burst, including sign-out, own
imports and cross-tenant refusals. Only a clean run permits activation. Step 4 still needs that proof and the
[remaining Access checks](2026-12-15-preview.md). Step 5 still depends on Steps 3 and 4. The docs site needs
a staging deploy from main and repository acceptance needs green CI and that deploy on the same closing revision.
