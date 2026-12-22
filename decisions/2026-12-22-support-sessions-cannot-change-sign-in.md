---
type: Decision
title: "Support sessions cannot change how a person signs in"
date: 2026-12-22
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse every sign-in change"
  - "Refuse only adding a way in"
  - "Keep the rule as written"
recommended: "Refuse every sign-in change"
answer: "Refuse every sign-in change"
decides: goals/better-auth-plugins#12
---

# Support sessions cannot change how a person signs in

**Question.** An operator may sign in as a person for up to an hour of support. What should that session be refused?

**Answer.** I chose “Refuse every sign-in change”. The agent recommended the same. While acting as someone else, an operator cannot add, rename or remove a passkey, link or unlink a provider, change the email address or username, set or change a password, or change two-factor authentication or its backup codes. The person makes these changes in their own session.

**Rationale.** An hour of support must not leave the operator with a way back into the account or take away the person's way in. This adds to [my December 5 decision](2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md). The membership restriction and the separate recovery actions operators take under their own names still apply.

**Reversal.** I can allow a specific change in a later decision that says how the person approves it.
