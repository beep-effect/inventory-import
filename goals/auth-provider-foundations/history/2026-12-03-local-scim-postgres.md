---
type: History
title: "SCIM transactions through the site Worker route"
description: "Schema, scoped provisioning and commit-time rollback on a disposable PostgreSQL cluster."
---

# Local directory provisioning

Run `bun run --cwd apps/inventory test:slow test/server/ScimPostgres.slow.test.ts` as an ordinary user on Linux. The test starts PostgreSQL 17.12 on a socket inside a private temporary directory, generates fresh credentials and removes the cluster after the test. It exercises the site's `makeApp`, request guards, Better Auth handler and `/api/auth/scim/v2` routes in the local Worker test harness. Drizzle ORM 1.0.0-rc.6 uses the node-postgres pool and the relations-v2 adapter with native transactions enabled. [Executable trial](../../../apps/inventory/test/server/ScimPostgres.slow.test.ts)

Better Auth and its SCIM plugin are pinned to 1.7.29. The trial uses the site's organization and session options with two static directory connections. The existing account-creation hook also applies to directory provisioning. The fixture admits two synthetic addresses through that hook and disables public email registration. An unlisted SCIM user receives 403. [Trial configuration](../../../apps/inventory/test/server/support/scim/options.ts)

## Schema and database observations

The checked-in PostgreSQL declarations come from the pinned Drizzle adapter's `createSchema` for these options, including the seven SCIM tables used by static connections. Drizzle Kit generates the SQL from those declarations. The trial applies it to an empty cluster, compares every resulting table and column to Better Auth's requested schema and runs Better Auth's migration planner against the live database. All 15 tables match, with zero missing columns or requested indexes and zero reported schema problems. The separate D1 migration check matches its snapshot and migrated database. Its auth-schema check reports the existing nullable member user ID used for historical attribution. [PostgreSQL declarations](../../../apps/inventory/test/server/support/scim/schema.ts)

| Operation | HTTP result | Committed state |
| --- | --- | --- |
| Prairie creates and reads its editor | 201, then 200 | One Better Auth user, one SCIM link and one subject belong to the provisioned identity. The link names the Prairie connection and organization. |
| Northline requests Prairie's user | 404 | Northline can list its own users and receives an empty collection. |
| PostgreSQL aborts a second user creation at commit | 500 | The original user, link and subject remain. No second identity or membership appears. |
| PostgreSQL aborts a group creation at commit | 500 | No group, membership link or role grant remains. A PostgreSQL sequence records both deferred triggers firing. |
| Prairie retries group creation | 201 | One group, one membership link and one editor grant for that user in Prairie. |
| Prairie sends the same group replacement twice | 200 both times | The group keeps one membership link and one editor grant. The inventory membership count remains zero. |
| Prairie removes its group | 204 | The membership link and grant disappear while the original user, link and subject remain. |

The local test uses a synthetic role mapper and reads the plugin's committed grant rows. Step 3 owns the D1 Access handoff and stable-ID migration. Hosted Neon, Hyperdrive, a real directory and cross-Worker revocation still need their own proofs. The site's shipped authentication configuration continues to use D1. [Goal plan](../PLAN.md)
