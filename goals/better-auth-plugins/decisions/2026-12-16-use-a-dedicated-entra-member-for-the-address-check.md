---
type: Decision
title: "Use a dedicated Entra member for the address check"
date: 2026-12-16
state: answered
decides: goals/better-auth-plugins#9
chose: benjamin
asked: dialog
options:
  - "Create it and disable it afterward"
  - "Create it and remove it afterward"
  - "Keep the tenant unchanged"
recommended: "Create it and disable it afterward"
answer: "Create it and disable it afterward"
---

# Use a dedicated Entra member for the address check

**Question.** How should the agent perform the two live Microsoft sign-ins for
[Step 9](../PLAN.md) while preserving Benjamin's account settings?

**Answer.** Benjamin authorized one unlicensed, non-admin member in the existing tenant that owns the
trial app. The agent may sign in with that test identity, change its address and sign in again.
Block sign-in afterward and retain the identity for repeat checks.

The [live acceptance condition](2026-12-15-keep-the-live-microsoft-address-check-open.md) still applies.
The same Microsoft identity must return a different email address and keep one Inventory person,
one membership and one Microsoft link. Benjamin's work account stays unchanged.

## Enrollment

The tenant requires multifactor authentication to register security information. Benjamin chose
to use an existing approved enrollment method for this test identity only. A Temporary Access Pass
is an option only if the existing tenant policy allows it. Leave tenant policies unchanged.
