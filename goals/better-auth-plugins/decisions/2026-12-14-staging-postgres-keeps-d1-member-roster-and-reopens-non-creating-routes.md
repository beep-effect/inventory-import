---
type: Decision
title: "Staging PostgreSQL keeps the D1 member roster and reopens non-creating routes"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-plugins#20
options:
  - "Keep D1 foreign keys intact, fix member writes/reads to D1, reopen non-creating routes, and run the staging cutover"
  - "Run the staging cutover as-is (narrow routes and known member write/read split) and fix routes in a follow-up"
  - "Remove D1 composite foreign keys on member and move member fully to PostgreSQL before the staging cutover"
recommended: "Keep D1 foreign keys intact, fix member writes/reads to D1, reopen non-creating routes, and run the staging cutover"
answer: "Keep D1 foreign keys intact, fix member writes/reads to D1, reopen non-creating routes, and run the staging cutover"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor#the reopened routes that write a member or an invitation"
---

# Staging PostgreSQL keeps the D1 member roster and reopens non-creating routes

I chose; the agent recommended the same.

## Question

During preparation for [step 20](../PLAN.md) and [better-auth-api step 11](../../better-auth-api/PLAN.md),
inspection of `trialBrowserDatabase` and `trialSignIn` showed two staging gaps: `trialBrowserDatabase` read `member`
from D1 while routing `member` writes to PostgreSQL, and `trialSignIn` with `pluginRoutes: false` closed
`/api/auth/organization/*`, `/api/auth/api-key/*`, and `/api/auth/change-password`. Should we fix the `member`
write/read split in `trialBrowserDatabase` while keeping D1 composite foreign keys intact and reopening non-creating
routes before running the staging cutover, run the staging cutover with the narrow routes as-is, or drop D1 foreign
keys on `member` first?

## Answer

Keep D1 foreign keys intact, fix `member` writes and reads to route to D1, reopen non-creating routes on staging, and
run the staging PostgreSQL cutover now (never touching production). Document this D1 foreign-key boundary when closing
`goals/better-auth-api`.

## Rationale

Inventory tables in D1 enforce composite foreign keys into `member` so organization removal atomically clears
organization-scoped access and preserves audit attribution. Keeping `member` reads and writes together in D1 preserves
those foreign keys without a destructive schema rewrite, while `organization`, `user`, `session`, `team`, `apikey`, and
native transactions move to PostgreSQL with cross-store join hydration. Reopening `/api/auth/organization/*` (except
`create` and `delete`), `/api/auth/api-key/*`, and `/api/auth/change-password` restores expected staging functionality
while keeping `SIGN_UP`, `/api/auth/organization/create`, `/api/auth/organization/delete`, and integration-only plugin
routes closed.

## How to reverse

Record a new decision before migrating D1 foreign keys or re-gating the reopened routes, and use
[apply and rollback](../history/2026-12-09-staging-postgres-cutover.md) if staging must return to `Standby`.
