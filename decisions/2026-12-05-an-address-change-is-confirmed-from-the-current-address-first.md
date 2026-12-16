---
type: Decision
title: "An address change is confirmed from the current address first"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Confirm the current address first"
  - "New address only"
recommended: "Confirm the current address first"
answer: "Confirm the current address first"
decides: goals/better-auth-plugins#7
---

# An address change is confirmed from the current address first

**Question.** When a signed-in member changes their email address, must they first confirm a code sent to their current address?

**Answer.** I chose Confirm the current address first. The agent recommended the same.

**Rationale.** A code goes to the current address, then a code to the new one, and the address changes only after both. A stolen session alone cannot move the account to another inbox.

**Reversal.** A later decision can accept one code to the new address.
