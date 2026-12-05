---
type: History
title: Staging isolation and request guard checks
description: What the provider inventory showed, what the deployment and redirect guards check, and which migration evidence remains outstanding.
---

# Staging and request guards

The GitHub staging environment restricts deployment to main. At the time of the audit, its Cloudflare account ID matched preview. GitHub showed a staging sign-up secret and a successful deployment. These observations establish that the stage can hold invited users' records. They do not establish how many records it holds. The administrator profile could see production only. The audit did not read user records.

The repository stack now requires three distinct account IDs, an account-owned token for staging and a separate staging test password. The staging workflow uses dedicated settings. An eligible deploy fails while activation is off. The staging plan must retain its database and model Worker. A local Alchemy command stopped at service resolution when activation was off. In the pinned formatter, both an unchanged plan and a website-only update listed the database and model Worker as unchanged. The infra package passed 195 tests.

For the migration, the D1 exporter uses separate source and destination profiles. With an in-memory state provider and deployment disabled, the pinned Alchemy CLI read the staging database record from each selected profile. No application stack was evaluated. This check covers profile selection. The [cutover plan](../PLAN.md#staging-cutover) requires a separate transfer and comparison for Durable Object records before deployment can be enabled.

The return-path schema checked the parsed origin before serializing the path. Normalization could leave the resulting string beginning with two slashes. The schema now checks the normalized pathname as well. The application security suite passed all sixteen tests, including ordinary dot-segment normalization and refusal of an ambiguous normalized path. The helper had no production caller at the time of review.
