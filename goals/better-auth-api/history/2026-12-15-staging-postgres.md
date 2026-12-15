---
type: History
title: "Staging moved Better Auth to PostgreSQL"
description: "Both Workers bound the same uncached Hyperdrive. All 59 rows matched across 23 tables before sign-in."
---

# Staging moved Better Auth to PostgreSQL

On December 15 I followed the [launch decision](../../../decisions/2026-12-15-launch-staging-remediation-and-better-auth-api-step-11.md)
after [isolated staging passed Step 7](../../consoles-as-code/history/2026-12-15-staging-paid.md).
Plugin steps 9 and 18 remain separate work. No integration-only switch was enabled.

## What moved

Both guarded plans retained Database and ModelWorker. At 19:25 UTC the Standby deployment added only
the protected Neon project, migrated branch and uncached Hyperdrive. Both Workers still used D1.
GitHub deployment stayed disabled and I stopped staging probes until the bound comparison finished.

The first readback found 59 rows in D1 and an empty PostgreSQL store. At 19:26 UTC I ran
`bun run beep app auth store copy` once. It committed all 23 tables in one transaction.
The Postgres plan added the directory credential and updated both Workers. At 19:27 UTC Website
`0c1bef07` and ModelWorker `cc511761` served all traffic with the same Hyperdrive `9cd47323…`
and D1 `4373ed9c…`. The six deploy outputs for the Workers, D1, Hyperdrive, project and branch
matched Standby. Website retained its 30,000 ms CPU limit.

| Readback | D1 rows | PostgreSQL rows | D1 identifier digest | PostgreSQL identifier digest |
| --- | ---: | ---: | --- | --- |
| Before copy | 59 | 0 | `91d6e99a35dfc9a9` | `e3b0c44298fc1c14` |
| After commit | 59 | 59 | `91d6e99a35dfc9a9` | `91d6e99a35dfc9a9` |
| Both Workers bound | 59 | 59 | `91d6e99a35dfc9a9` | `91d6e99a35dfc9a9` |

The digest is the first 16 hexadecimal characters of SHA-256 over sorted identifier lines without the
store prefix, joined by a newline. The CLI independently compared every identifier and count and all
shared values except transient rate-limit values. At 19:28 UTC `bun run beep app auth store readback --bound`
passed before the first sign-in. D1 has no cross-table read lock. New sessions can diverge after this check.

## Sign-in and routes

| Test account | Credential | Result |
| --- | --- | --- |
| Prairie (Marcus) | Repository public test password | 401 |
| Prairie (Marcus) | Staging test-account password | 200 |
| Northline (Elena) | Staging test-account password | 200 |

Each account listed one organization. Item totals were 155 and zero, with one and two past imports
respectively. Organization, API key and session lists returned 200 for both. Both sign-outs returned
200 followed by 401 for open imports. GET probes for organization creation and deletion, JWKS and
OpenAPI returned 404. No destructive route was exercised. The site excludes organization creation
and deletion and keeps integration plugin switches off. The [roster decision](../../better-auth-plugins/decisions/2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes.md)
keeps member reads and writes together on D1 for inventory foreign keys. The [member ownership decision](../../../explorations/alchemy-domain/decisions/2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md)
governs member and invitation writes. PostgreSQL owns the other Better Auth records.

After verification I set the protected staging environment's PostgreSQL phase, Neon organization and API key.
The [rollback procedure](../../better-auth-plugins/history/2026-12-09-staging-postgres-cutover.md#rollback)
returns both Workers to Standby. Preserve the populated store and reconcile any newer writes before rollback.
