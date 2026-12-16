---
type: Decision
title: "The integration stage's site Worker has a pinned name on workers.dev"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Pin the Worker name"
  - "Custom hostname"
recommended: "Pin the Worker name"
answer: "Pin the Worker name"
decides: goals/better-auth-plugins#4
governs:
  - packages/infra/src/Inventory.stack.ts
---

# The integration stage's site Worker has a pinned name on workers.dev

**Question.** How does the integration stage get an origin that stays the same between runs, so its OAuth callbacks
can be registered once?

**Answer.** Benjamin delegated the choice to the orchestrator, which chose "Pin the Worker name". The integration
stage's site Worker is named `inventory-website-auth-integration` on `workers.dev`, so its origin and its OAuth
callbacks are stable. It needs no zone and no DNS. Teardown still removes the Worker.

The implementation is left for a later lane.

**Not chosen.** "Custom hostname" would need a zone and DNS records on the integration stage, and teardown would have
to remove them as well.
