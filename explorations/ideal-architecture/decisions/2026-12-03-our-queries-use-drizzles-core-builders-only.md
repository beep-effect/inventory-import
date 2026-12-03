---
type: Decision
title: "our own queries use Drizzle's core builders, not its relational API"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). effect-d1's `make` defaults to empty relations; only `db.query` needs them. He was asked by dialog, with the recommended option
first, and chose it.

- Question: does our Effect-side code use `db.query`, which needs typed relations?
- Answer: "Core builders only (Recommended)". One `Drizzle` service in `@beep/d1` with no relations; a read is a select with explicit joins. Relations exist only in `access-host`'s `Auth.relations.ts`, for Better Auth's joins on its own instance.
- Rationale: it reads as the adapters' SQL does today, and one service serves both Workers. Rejected: "relational queries too" (a typed tag and a relations file for each host from the start).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: add a typed tag for a host; tables and migrations do not change.
