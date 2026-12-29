---
type: Decision
title: "Removing a member stays our own write: the row is kept, its account unlinked and stamped removed"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep our removal, named as ours"
  - "removeMember with a before-hook that unlinks instead of deleting"
  - "Delete, and move activity off the foreign key"
recommended: "Keep our removal, named as ours"
answer: "Keep our removal, named as ours"
decides: goals/better-auth-api#4
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
---

# Removing a member stays our own write

**Question.** Our removal keeps the `member` row, sets `userId` to null and stamps `removedAt`; Better Auth's
`removeMember` deletes the row. Which does the port use (open question 3 of the [SPEC](../SPEC.md))?

**Answer.** I chose "Keep our removal, named as ours"; the agent recommended the same.

**Rationale.** Activity lines and imports point at the member row, so it must stay. The write is named in the code as
ours, with this reason, and the law of the goal allows it. Rejected: a before-hook that turns Better Auth's delete
into an unlink, which bends an endpoint into doing the opposite of its name; deleting the row, which loses who did
what.

**Reverse.** A new decision once activity no longer needs the row.
