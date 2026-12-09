---
type: Decision
title: "No billing plans are named yet"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave plans empty for now"
  - "Name one test plan now"
  - "Remove checkout until then"
recommended: "Leave plans empty for now"
answer: "Leave plans empty for now"
decides: goals/better-auth-plugins#18
---

# No billing plans are named yet

**Question.** Stripe runs in test mode with the organization as the customer, but checkout has no plan to sell. What plans exist now?

**Answer.** I chose Leave plans empty for now. The agent recommended the same.

**Rationale.** Billing stays wired: an admin-only checkout, signed webhooks and the subscription row. Nothing is offered until a later decision names the plans and what each buys, so this step does not choose what is billed.

**Reversal.** A later decision names the plans and their test prices.
