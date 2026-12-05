---
type: Decision
title: "Only the member and named operators see an authenticator recovery"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The member and named operators"
  - "Also show it to each organization’s admins"
recommended: "The member and named operators"
answer: "The member and named operators"
decides: goals/better-auth-plugins#6
---

# Only the member and named operators see an authenticator recovery

**Question.** Who can see the Activity entry for an operator’s reset of a lost authenticator when the member has accounts in multiple organizations?

**Answer.** I chose “The member and named operators.” Show who reset the authenticator and when in the member’s account activity. Keep it out of organization feeds. The agent recommended the same.

**Rationale.** Recovery concerns the member’s sign-in across Inventory. The account keeps one record with the operator’s identity and the time. Membership or an organization admin role alone grants no access to that record.

**Reversal.** A later decision can specify what to disclose to an organization and which roles may read it.
