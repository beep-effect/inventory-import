---
type: Decision
title: "Better Auth gets a plain drizzle-orm/d1 instance over the same tables"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The adapter awaits Promises, and a database made by `drizzle-orm/effect-d1` returns Effects, so the adapter cannot run on it. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how does Better Auth's Drizzle adapter get its database?
- Answer: "Plain drizzle-orm/d1 for auth (Recommended)". Better Auth alone gets a Promise `drizzle-orm/d1` instance over the same D1 binding and the same `.table.ts` definitions (provider sqlite, transactions off, camelCase). Our own queries stay on effect-d1.
- Rationale: it is the adapter as shipped; two runtimes read one set of tables. Rejected: "custom adapter over effect-d1" (we would own the adapter contract, and it needs an exception to the Promises law) and "keep Kysely for now".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move to an Effect adapter when Better Auth or drizzle ships one.
