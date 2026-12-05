---
type: Decision
title: "The auth test stage is the agent's to settle, at no new cost"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Agent settles, no new cost"
  - "Agent proposes, I confirm"
  - "Keep the hold as written"
recommended: "Agent settles, no new cost"
answer: "Agent settles, no new cost"
decides: goals/auth-provider-foundations#6
---

Step 6 of [auth-provider-foundations](../../../goals/auth-provider-foundations/PLAN.md) waited for Benjamin and the
deployment operator to confirm the dedicated test stage's hostname, accounts, permitted cost, controlled mailbox,
operator and teardown scope.

I chose; the agent recommended the same. The implementing agent settles them when the goal reaches the step: it
picks the hostname, uses the Cloudflare and provider accounts that exist, keeps the mailbox's login in an agent
vault, acts as the operator and tears the stage down when the goal closes. It spends nothing beyond the plans
already paid for. Anything that needs a paid plan or a payment method stops and is asked of me
([the hard stops](2026-12-04-the-hard-stops-are-money-deletion-people-and-dns.md)).
