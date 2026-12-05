---
type: Decision
title: "A defined role takes away only Better Auth's permissions"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Only Better Auth's"
  - "Product actions too"
recommended: "Only Better Auth's"
answer: "Only Better Auth's"
decides: goals/better-auth-plugins#11
---

# A defined role takes away only Better Auth's permissions

**Question.** An admin-defined role takes permissions away from its base. Should it also be able to take away product permissions (writing items, confirming imports, managing people), or only the team and organization-settings permissions Better Auth checks?

**Answer.** I chose Only Better Auth's. The agent recommended the same.

**Rationale.** Items, imports and People keep reading the stored admin, editor or viewer role, so every existing rule and audit line works unchanged. A defined role can take away team and organization-settings actions only. This follows [a team is a group and a defined role sits under the three](2026-12-05-a-team-is-a-group-and-a-defined-role-sits-under-the-three.md).

**Reversal.** A later decision can name product actions a defined role may take away.
