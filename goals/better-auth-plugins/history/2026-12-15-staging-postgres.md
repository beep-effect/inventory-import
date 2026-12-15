---
type: History
title: "Step 20 staging sign-in"
description: Both test accounts signed in on PostgreSQL with staging credentials. The public test password failed.
---

# Step 20 staging sign-in

The [cutover receipt](../../better-auth-api/history/2026-12-15-staging-postgres.md) records both Worker
bindings and the before and after identifier comparisons. The [rollback procedure](2026-12-09-staging-postgres-cutover.md#rollback)
keeps the populated PostgreSQL store.

| Account | Credential | Sign-in |
| --- | --- | --- |
| Marcus, Prairie | Staging test-account password | 200 |
| Marcus, Prairie | Repository public test password | 401 |
| Elena, Northline | Staging test-account password | 200 |
