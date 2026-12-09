---
type: Decision
title: "The access host reads Better Auth's records through Better Auth's adapter on the same Database"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Through Better Auth's adapter on the same Database"
  - "Through api with the person's headers"
  - "Drizzle, pointed at the store the stage chose"
recommended: "Through Better Auth's adapter on the same Database"
answer: "Through Better Auth's adapter on the same Database"
decides: goals/better-auth-api#6
---

# Reads go through Better Auth's adapter

**Question.** Where do `MemberDirectory` and the reads of `PeopleStore` and `GroupStore` read Better Auth's records
(open question 5 of the [SPEC](../SPEC.md))?

**Answer.** I chose "Through Better Auth's adapter on the same Database"; the agent recommended the same.

**Rationale.** The reads then hit the one store Better Auth writes on every stage, D1 or PostgreSQL, and the reads
across organizations (`actorFor`, `organizationsOf`, `testAccounts`) still work, which no session-scoped endpoint
serves. Rejected: `api` with the person's headers, which cannot read across organizations; Drizzle pointed per stage,
which keeps two schemas of the same tables.

**Reverse.** A new decision naming another read path.
