---
type: Decision
title: "a table carries every invariant its definition can hold"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Benjamin said on 2026-12-03, unasked: "make use of `check`
constraints on drizzle tables to make sure that two layers of protection exist ... one at the application layer &
schemas like we have now & one on the table definitions themselves. To the degree our constraints & invariants can
be enforced on the table definitions themselves they should be."

- Question: how much of an invariant goes on the table?
- Answer: all that the table definition can express: checks, uniques, foreign keys, not-null. The Effect Schema
  stays the first layer; the table is the second.
- Rationale: his words.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: drop the checks in a migration; the schemas still hold.
