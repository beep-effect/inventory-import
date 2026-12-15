---
type: History
title: Cloudflare case 02490555 for Inventory Import Staging
description: Cloudflare accepted a general support inquiry about Workers enforcement. The Website CPU limit still failed on readback.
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

## Case 02490555, December 15 at 12:57 UTC

Benjamin signed in through the dedicated profile in a regular Chrome window. The dashboard listed only Default.
The separate CLI profile `inventory-staging-admin` authenticated to Inventory Import Staging alone. Its grants
cover Worker operations and the CLI offers no support-case command.

I used Default's Support page for a P4 general inquiry. I identified Inventory Import Staging as the affected
account, explicitly excluded changes to the submitting account and asked for the owner's verification route if
needed. I selected no zone and added no participants or files. Cloudflare confirmed “Your case number is
#02490555.” The support portal's case summary showed `02490555` with status **New**.

At 12:57 UTC the isolated Website still ran version `e258ccb2…` on D1 `4373ed9c…`. A repeat PATCH for
`limits.cpu_ms=30000` returned HTTP 400 code 100328, Ray `a6a59cd25cb79007-MSP`. The Website bindings
compared equal across the request and its CPU limit remained unset. The case is open. Wait for Cloudflare's
response and acceptance of the CPU limit before repeating Step 7. Activation and the PostgreSQL copy remain held.

## Inquiry submitted to Cloudflare

Workers entitlement discrepancy for Inventory Import Staging — Ray a6a575d6dfa95b23-MSP

Please route this general inquiry to the Workers entitlement team. The affected account is Inventory Import Staging, separate from the Default account used to contact you. Please do not change the submitting account or disclose another account’s private information. We can verify the affected account through its administrator if needed.

The owner reported Workers Paid active on Inventory Import Staging. On 15 December 2026 at approximately 12:30 UTC, a Website Worker settings PATCH on that staging account requesting limits.cpu_ms=30000 returned HTTP 400, code 100328, “CPU limits are not supported for the Free plan.” Ray a6a575d6dfa95b23-MSP. Three authenticated reads under load on that staging Worker returned HTTP 503 Error 1102. Wrangler tail showed exceededCpu. This blocks a non-production migration. No production outage.

Please investigate the discrepancy associated with this Ray and correct any provisioning error within the existing entitlement on Inventory Import Staging only, subject to your ownership verification. If you need the staging administrator to verify the account, please provide the supported verification route. No purchase, payment, billing, plan, DNS, membership, or production change is authorized.
