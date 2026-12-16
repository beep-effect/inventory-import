---
type: History
title: Isolated staging accepted the Website CPU limit
description: Workers Paid restored capacity on the isolated account. The staging stack now preserves the limit across Website uploads.
---

# Isolated staging accepted the Website CPU limit

Benjamin upgraded Inventory Import Staging (`86180979…`) to Workers Paid after the
[CPU refusal](2026-12-15-staging-cpu.md) and [support inquiry](2026-12-15-staging-support.md).
At 19:03 UTC on December 15 the Website settings request returned 200, Ray `a6a7b4d33e47fd0d-MSP`.
The settings read back `limits.cpu_ms=30000` with unchanged bindings. The usage-model endpoint still
reported `standard` with no user limit. Use the script settings and live requests to verify capacity.

## Verification on the restored version

On Website `fb759c8e` and ModelWorker `6bcb5fa3`, anonymous reads returned 401. The signed-out session
offered no test accounts. An invalid password returned 401 and the fifth repeated invalid attempt returned
429. Prairie read 155 items and its 200-row import with 45 rows not imported. Northline read zero items
and two taken-back imports with 41 rows not imported each. Both tenants opened their own details and tables.
Each received 404 for the other's import (Rays `a6a7b68dee56fb1d-BNA` and `a6a7b6baeb4dfb1d-BNA`).
Sign-out returned 200 and the next protected read returned 401. Sampled Wrangler tail events passed
5,000 ms of cumulative CPU and included successful requests above 1,000 ms. No request returned 1102.

## Deployment from main at `717ea02451`

The guarded staging deployment retained D1 `4373ed9c…` and ModelWorker. D1 advanced from 35 to 42
migrations with all 472 stored items and no foreign key violations. Two backfill controllers started
before the new Worker could serve them. After repeated missing-route errors I terminated those controller
instances. Alchemy started replacements and both completed. The Website build failed on a missing workspace
dependency. After a frozen install, a fresh plan kept the data resources unchanged. Workstation staging
left sign-up closed. The GitHub staging sign-up secret stayed in place.

The upload to `7b076223` cleared the explicit CPU limit. A settings-only correction returned 200
(Ray `a6a7c6876c37502f-MSP`) with identical bindings. I added the verified limit to the staging Website
declaration. The next guarded plan updated only Website. Version `5f20f3b8` read back 30,000 ms at
100 percent traffic alongside ModelWorker `333ff4b1`, with the same restored D1 and no Hyperdrive.

## Step 7 on the current client

The Items page initially showed zero Prairie items. The 19:20 UTC item seed brought the projection to
472 rows, matching the restored item count. I repeated the checks through the site's catalog client
(`ItemFacets`, `ItemsPage`, `PastImports`) because main retired the old item and past-import GET routes.
Both item reads returned 155 for Prairie and zero for Northline. Import histories matched the counts above.
The home page returned 200. Anonymous open and confirmed reads returned 401, a wrong password returned 401,
and repeated attempts reached 429. The signed-out page offered no test accounts.

Three sign-ins alternated between the two organizations. Each session listed only its own organization.
Open, confirmed, detail and table reads passed. The other tenant's detail returned 404 in both directions
(Rays `a6a7d0669e98020a-CLT` and `a6a7d0b7e917020a-CLT`). All three sign-outs succeeded and the
next protected read returned 401. The filtered Website tail recorded successful requests beyond the initial
5,000 ms of aggregate CPU, including one at 1,346 ms. No 1102 or exceeded CPU outcome occurred.

The [Cloudflare consent procedure](../../../docs/operations.md#cloudflare-cli-consent-for-isolated-staging)
verified only the isolated staging account. I added Hyperdrive Write to its existing deploy token and read
back the six permissions and single-account policy. The protected main-only staging environment received
the two staging secrets and three account variables. Automatic deployment stayed off during the copy.

After [the PostgreSQL check](../../better-auth-api/history/2026-12-15-staging-postgres.md) I removed
the obsolete generic Cloudflare credentials and preview password from the GitHub staging environment.
I also unset its `DOCS_PUBLIC_HOSTNAME` variable to keep automatic deployment from attaching
`docs-staging.beep-effect.com` to a Worker. No DNS record changed. Restore the variable only when
the doc-site owner can deploy that hostname. Keep automatic deployment off until the CPU declaration
lands on main. Legacy resources remain intact.
