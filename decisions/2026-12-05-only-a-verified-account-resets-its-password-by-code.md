---
type: Decision
title: "Only a verified account resets its password by code"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Verified accounts only"
  - "Any existing account"
  - "Any account, stays unverified"
recommended: "Verified accounts only"
answer: "Verified accounts only"
decides: goals/better-auth-plugins#7
---

# Only a verified account resets its password by code

**Question.** May an account whose address is not verified reset its password with an email code?

**Answer.** I chose Verified accounts only. The agent recommended the same.

**Rationale.** An unverified account is sent no reset code and keeps its password, as with sign-in codes. Whoever holds an inbox the account never proved cannot take the account through a reset. The request still answers the same way, so it does not reveal which addresses have accounts. This extends [email codes serve verified accounts only](2026-12-04-email-codes-serve-verified-accounts-only.md) to password reset.

**Reversal.** A later decision can let any existing account reset by code.
