---
type: Decision
title: "The organization subscribes and no feature is gated"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Organization pays, nothing gated"
  - "Organization pays, a plan gates usage"
  - "Move Stripe out of this goal"
recommended: "Organization pays, nothing gated"
answer: "Organization pays, nothing gated"
decides: goals/better-auth-plugins#18
---

# The organization subscribes and no feature is gated

**Question.** Stripe runs in test mode only in this goal. Who subscribes, and what does a subscription change in Inventory?

**Answer.** I chose Organization pays, nothing gated. The agent recommended the same.

**Rationale.** The organization is the Stripe customer. Only its admins open checkout and the billing portal, and a Billing page shows the plan and its state from Stripe's webhooks. No feature is limited by plan yet. No live charge and no paid plan is part of this.

**Reversal.** A later decision names the plans and what each buys, or removes billing.
