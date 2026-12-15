---
type: Decision
title: "An auth write's activity line is written in Better Auth's organization after-hooks"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Written in Better Auth's organization after-hooks"
  - "Written by the adapter after the call returns"
  - "An outbox read on the next request"
recommended: "Written in Better Auth's organization after-hooks"
answer: "Written in Better Auth's organization after-hooks"
decides: goals/better-auth-api#4
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor#the lines of a person added, a role changed and a person removed"
---

# Audit lines are written in the organization after-hooks

**Question.** Today a write and its activity line are one D1 batch. Through `api` they cannot share a batch, and on a
PostgreSQL stage they never could. Where is the line written (open question 7 of the [SPEC](../SPEC.md))?

**Answer.** I chose "Written in Better Auth's organization after-hooks"; the agent recommended the same.

**Rationale.** An after-hook runs only once the write has happened, so a line never names a change that did not
happen, whoever made the write (our adapter, a plugin, SCIM). The hooks run on the
[managed runtime](2026-12-09-auth-callbacks-run-on-a-managed-runtime.md), which gives them the activity store.
Rejected: the adapter writing after the call, which misses writes made elsewhere; an outbox, which is more to build.

**Reverse.** A new decision naming another place for the line.
