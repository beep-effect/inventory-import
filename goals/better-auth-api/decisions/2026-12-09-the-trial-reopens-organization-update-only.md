---
type: Decision
title: "The integration trial reopens /organization/update; /organization/delete stays off"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Reopen /organization/update; delete stays off until an organization's records can be kept"
  - "Reopen both, with a before-hook that refuses an organization that has activity"
  - "Reopen both as Better Auth ships them"
recommended: "Reopen /organization/update; delete stays off until an organization's records can be kept"
answer: "Reopen /organization/update; delete stays off until an organization's records can be kept"
decides: goals/better-auth-api#10
governs:
  - packages/access/host/src/TrialSignIn.route.ts
---

# The trial reopens /organization/update only

**Question.** `/organization/delete` is disabled site-wide (`AuthOptions.config.ts`, `disabledPaths`) because
activity rows name their member through a foreign key. What does the trial serve (open question 4 of the
[SPEC](../SPEC.md))?

**Answer.** I chose "Reopen /organization/update; delete stays off until an organization's records can be kept";
the agent recommended the same.

**Rationale.** Renaming an organization keeps every record; deleting one would be refused by the database once
anyone has done anything, or would lose the records if it were not. Rejected: a refusing before-hook, which opens a
route that answers no for any real organization; reopening both as shipped.

**Reverse.** A new decision once an organization's records can be kept after it is deleted.
