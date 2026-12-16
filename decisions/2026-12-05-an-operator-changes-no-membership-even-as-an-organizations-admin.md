---
type: Decision
title: "An operator changes no membership, even as an organization's admin"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse on People too"
  - "Allow as an admin"
recommended: "Refuse on People too"
answer: "Refuse on People too"
decides: goals/better-auth-plugins#12
---

# An operator changes no membership, even as an organization's admin

**Question.** An account on the operator list can also be an admin of an organization. Better Auth's membership routes already refuse operators. Should the operator also be refused membership changes on Inventory's People screen and API?

**Answer.** I chose Refuse on People too. The agent recommended the same.

**Rationale.** [Operators cannot change memberships](2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md). While an account is on the operator list, the People API refuses its membership changes in every organization. Someone else is that organization's admin for those changes. No stored data changes.

**Reversal.** A later decision can let an operator who is also an organization's admin keep that admin's People rights.
