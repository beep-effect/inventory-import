---
type: Decision
title: "A person without an account is refused a team, with the reason"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse with a reason"
  - "Leave them out of the list"
recommended: "Refuse with a reason"
answer: "Refuse with a reason"
decides: goals/better-auth-plugins#11
---

# A person without an account is refused a team, with the reason

**Question.** A member who has never signed in has no sign-in account, and Better Auth's team row names an account. What should the admin see when adding them to a team?

**Answer.** I chose Refuse with a reason. The agent recommended the same.

**Rationale.** They are offered in the list, and the add is refused with a sentence saying they have no sign-in account yet, so they cannot join a team. Nothing is stored. They can be added once they sign in.

**Reversal.** A later decision can let a team name a membership that has no account.
