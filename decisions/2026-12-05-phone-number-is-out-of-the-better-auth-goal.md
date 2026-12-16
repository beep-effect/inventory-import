---
type: Decision
title: "Phone Number is out of the Better Auth goal"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Verified number, sign in with password"
  - "Number signs in by text code"
  - "Move Phone Number out of this goal"
recommended: "Verified number, sign in with password"
answer: "Move Phone Number out of this goal"
decides: goals/better-auth-plugins#10
---

# Phone Number is out of the Better Auth goal

**Question.** The Phone Number plugin needs an SMS provider, and a real text message costs money. What is a phone number in Inventory?

**Answer.** I chose Move Phone Number out of this goal. The agent recommended a verified number that signs in with the password.

**Rationale.** No phone number is built. The capture's Phone Number line is closed by this decision.

**Reversal.** It comes back as its own goal with an SMS provider and a budget.
