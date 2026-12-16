---
type: Decision
title: "MemberRows writes the member row, its activity line and the organization's anchor"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
options:
  - "MemberRows writes all"
  - "Organization wholly on D1"
  - "Keep hooks for lines"
recommended: "MemberRows writes all"
answer: "MemberRows writes all"
supersedes:
  - "goals/better-auth-api/decisions/2026-12-09-audit-lines-are-written-in-organization-after-hooks#the lines of a person added, a role changed and a person removed"
  - "goals/better-auth-plugins/decisions/2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes#the reopened routes that write a member or an invitation"
---

Asked before move 6 (people) began.

**Question:** Decisions 20 and 21 and the signed brief make the `Organization` and `Member` model the record, with a
`MemberRows` projection writing the member rows. Three later choices stood in its way: people's activity lines are
written by Better Auth's after-hooks (2026-12-09), a law refuses raw writes to the auth tables, and staging reopened the
organization routes that write members (2026-12-14). How do they give way?

**Answer:** I chose "MemberRows writes all"; the agent recommended the same.

- `MemberRows` writes the D1 organization anchor, the member row, its activity line and its marker in one batch. It is
  a named exception to the auth-table-writes law.
- The after-hooks stop writing the lines of a person added, a role changed and a person removed. The lines of teams,
  defined roles and grants stay in the hooks.
- The plugin's routes that write a member or an invitation close on every stage. Teams, roles and grants stay as built.
- On a PostgreSQL stage the organization row is upserted through Better Auth's adapter, so a replay writes it once.
- No stored member or line is lost: the rows that exist are seeded again as the model's facts (`access-17`).

**Why:**
- One writer for a row and its line: a retry cannot leave them disagreeing.
- Rejected, the organization wholly on D1: no row in two stores, but staging's PostgreSQL trial loses its organization
  rows.
- Rejected, hooks keep the lines: a line and its row would have two writers.
