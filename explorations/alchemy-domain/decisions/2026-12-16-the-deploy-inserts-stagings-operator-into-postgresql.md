---
type: Decision
title: "The deploy inserts staging's operator into PostgreSQL"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Deploy inserts it"
  - "Preview only for now"
  - "The app provisions it"
recommended: "Deploy inserts it"
answer: "Deploy inserts it"
---

Asked when the seed command was built and read against the stages it must run on.

**Question:** Staging's sign-in store is PostgreSQL (`STAGING_AUTH_STORE=Postgres` since 2026-12-15), and the seed
command creates the one operator account in D1 only. On staging nobody could found the 2 seeded organizations or
make their 6 memberships facts; for example, `org_prairie` with Dana as first admin. Who creates the operator
account on staging's PostgreSQL store?

**Answer:** I chose that the deploy inserts it; the agent recommended the same.

- The staging deploy principal inserts the one verified operator and its password hash into the PostgreSQL branch
  the staging Worker is verified to use, in one transaction.
- It is the same trust boundary as the D1 insert on a preview.
- Previews ship first. Staging's insert follows as its own pull request, and until it lands the staging seed step
  stays skipped while staging is on PostgreSQL.

**Why:**
- One way to make the operator on every stage, by the principal that already deploys it.
- Staging's organizations get founded, so journeys there exercise the model's people.
- Rejected, preview only: staging's people stay on the old path with no date to leave it.
- Rejected, the app provisions it: a new privileged route with its own authorization and lifecycle, to create one
  account.
