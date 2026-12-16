---
type: Decision
title: "Staging on PostgreSQL serves the integration stage's auth routes"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Integration route list"
  - "Build a sync first"
  - "Keep staging on D1"
recommended: "Integration route list"
answer: "Integration route list"
decides: goals/better-auth-plugins#20
---

# Staging on PostgreSQL serves the integration stage's auth routes

**Question.** On PostgreSQL, Better Auth writes users and organizations to PostgreSQL, while Inventory's roster, the
People page and D1's foreign keys read D1. How does staging keep the two stores in step?

**Answer.** I chose "Integration route list"; the agent recommended the same. Staging on PostgreSQL serves only the
integration stage's auth routes. Existing accounts sign in and keep their sessions, sign-up is closed, and every other
auth route answers 404 until a sync is designed.

**Why.** Nothing can create a user or an organization in PostgreSQL that D1 does not hold, so the stores do not split.
Step 20 as built already does this, so the rehearsal (copy, switch, readback and rollback) needs nothing more built.

**Not chosen.** "Build a sync first" would send Better Auth's user, organization and member writes to D1 as well, and
keep sign-up and every route open. It is more to build before the rehearsal. "Keep staging on D1" would apply only
`Standby` (copy and readback) and leave the switch untested.
