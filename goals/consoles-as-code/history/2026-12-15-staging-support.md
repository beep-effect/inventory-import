---
type: History
title: Inventory Import Staging support inquiry awaits dashboard verification
description: Benjamin authorized an account inquiry. Cloudflare sign-in verification blocked submission before a case number was issued.
---

# Inventory Import Staging support inquiry

[Benjamin authorized an account inquiry](../../../explorations/agent-autonomy/decisions/2026-12-15-authorize-staging-entitlement-support.md) about
[the CPU refusal](https://github.com/beep-effect/inventory-import/pull/1846) at head `6223bf59`.

## Submission attempt, December 15 at 12:45 UTC

Cloudflare's [support instructions](https://developers.cloudflare.com/support/contacting-cloudflare-support/)
direct account inquiries to the dashboard. The isolated account's Support page redirected to “Sign in to Cloudflare”.
The dedicated agent profile received the Email and Password fields from 1Password. Before form submission, Turnstile
reported `600010` and the Sign in button stayed disabled. Reloading produced the same message, “There was a problem
with verification. Please reload and try again.”

No case was submitted and no ticket number was issued. No payment, plan, billing, DNS, membership or production
change was requested. Keep activation and the PostgreSQL copy on hold.

## Inquiry prepared for Cloudflare

**Subject** — Inventory Import Staging reports Free CPU restrictions despite an existing Workers Paid entitlement

Please investigate the Workers entitlement for Inventory Import Staging. The account owner reported Workers Paid
active, but at approximately 12:30 UTC on December 15, 2026, setting `limits.cpu_ms` to 30000 on the Website
Worker `inventory-website-staging-hgxdu2givsgjk2yz` returned HTTP 400, code 100328, “CPU limits are not supported
for the Free plan.” The Cloudflare Ray was `a6a575d6dfa95b23-MSP`.

After successful sign-in, three authenticated reads of `GET /api/v1/imports/open` across two test organizations
returned HTTP 503 with Error 1102. Example Ray `a6a574c91cb41345-MSP`. Wrangler tail recorded `exceededCpu`.
The Worker has standard usage and no custom CPU limit. This blocks a non-production staging migration.
There is no production outage.

Please confirm whether the existing entitlement is applied to this account and correct any provisioning discrepancy
within that entitlement. If that requires a plan or billing change, please stop and explain the discrepancy.
We authorize no purchase, plan change, payment change or other account configuration change.
