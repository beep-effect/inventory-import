---
type: Decision
title: "Stripe's proof uses Benjamin's account in test mode"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Your account, a test-mode key"
  - "A new sandbox account I create"
  - "Decide at the Stripe step"
recommended: "Your account, a test-mode key"
answer: "Your account, a test-mode key"
decides: goals/better-auth-plugins#18
---

# Stripe's proof uses Benjamin's account in test mode

**Question.** The Stripe proof runs in test mode only, and no Stripe credential was in the agent vaults. Which account does it use?

**Answer.** Benjamin chose Your account, a test-mode key, as recommended.

**Rationale.** The account is Benjamin's. The agent mints a restricted test-mode key and keeps only its 1Password reference. Test mode moves no money and needs no payment method. If the account's sign-in is in no vault the agent reads, the agent asks for that one item.

**Reversal.** Revoke the restricted key.
