---
type: Decision
title: "A different named operator approves an operator’s authenticator reset"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "A different named operator"
  - "The same operator or another named operator"
recommended: "A different named operator"
answer: "A different named operator"
decides: goals/better-auth-plugins#6
---

# A different named operator approves an operator’s authenticator reset

**Question.** Who can approve recovery when a named operator has lost their authenticator and all recovery codes but still has a signed-in browser?

**Answer.** I chose “A different named operator.” Another named operator verifies my identity and approves the reset. My account activity names that reviewer and records the time. The agent recommended the same.

**Rationale.** A remaining browser session gives its holder access to the account. Recovering the authenticator requires a second person who can verify the account holder’s identity.

**Reversal.** Changing who may approve a recovery requires a new decision.
