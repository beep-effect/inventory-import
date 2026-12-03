---
type: Decision
title: "@better-auth/core is pinned with better-auth, for its own schema diff"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 6
([history](../../../goals/drizzle/history/2026-12-03-step-6-access.md)). He was asked by dialog, with the recommended
option first, and chose it.

- Question: "Its test that Better Auth finds nothing to add or change uses Better Auth's own diffSchema, which is
  exported only from @better-auth/core/db/internal. So the step adds @better-auth/core 1.7.29 to the root catalog,
  pinned exact with better-auth, as a dev dependency of access-host. Keep it?"
- Answer: "Keep it (Recommended)": the test runs Better Auth's own diff and moves when Better Auth moves; it reaches
  into an entry Better Auth calls internal, so an upgrade could break the test, not the app.
- Rejected: "Remove it, copy the diff": no new dependency, but our copy can drift.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 6: `@better-auth/core` exact in the root catalog
  and `.syncpackrc.json`'s groups, a dev dependency of access-host, and `config-sync:check` holding it at
  `better-auth`'s version beside the adapter
  ([config-sync holds the exact pins](2026-12-03-config-sync-holds-the-exact-pins.md)).
- Reverse: drop the dev dependency, the catalog entry and the pair, and copy the diff into the test.
