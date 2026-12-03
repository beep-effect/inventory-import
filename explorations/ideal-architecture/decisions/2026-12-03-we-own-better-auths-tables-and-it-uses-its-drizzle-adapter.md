---
type: Decision
title: "we own Better Auth's tables, and it reaches them through its Drizzle adapter"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Benjamin said on 2026-12-03, unasked: "better-auth doesn't
force the use of index's & constraints on its tables. We will want to define these tables for ourselves & apply
performance enhancements & check constraints on these tables so we can control them ourselves", and then: "We will
also want to use better-auths drizzle adapter". This supersedes the part of infra I3 in the frozen
[DECISIONS.md](../DECISIONS.md) that keeps Better Auth on its own Kysely D1 dialect; its tables stay ours to write,
as that record already had them.

- Question: who defines Better Auth's tables, and how does it reach the database?
- Answer: we define them as Drizzle tables, with the indexes its performance guide recommends and our own checks.
  Better Auth uses its Drizzle adapter over those definitions.
- Rationale: his words.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: return to the Kysely dialect; the tables stay as migrated.
