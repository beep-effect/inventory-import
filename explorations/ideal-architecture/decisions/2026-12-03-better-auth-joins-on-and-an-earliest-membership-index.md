---
type: Decision
title: "Better Auth's joins go on, with an index for the earliest membership"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The session lookup reads session and user in two queries, and the sign-in hook reads `member` by `userId` ordered by `createdAt` with no index for it. He was asked by dialog, with the recommended option
first, and chose it.

- Question: turn on Better Auth's joins and add the index, as part of owning the auth tables?
- Answer: "Joins + index, measured (Recommended)". `advanced.database.joins` on (experimental in Better Auth), and an index `member(userId, createdAt)`, each proved by the D1 query-plan test and the sign-in walk on screen.
- Rationale: one query, not two, on every signed-in request. Rejected: "index only" and "neither in this goal".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: turn the option off; the index stays harmless.
