---
type: Decision
title: "Keep merge queue deployment deferred"
date: 2026-12-03
state: superseded
chose: benjamin
asked: dialog
options:
  - "Keep deployment deferred (Recommended)"
  - "Prepare for my deployment"
  - "Authorize deployment now"
recommended: "Keep deployment deferred (Recommended)"
answer: "Keep deployment deferred (Recommended)"
superseded_by:
  - "goals/reference-grade/decisions/2026-12-03-deploy-the-merge-queue-after-local-proof"
---

I chose **Keep deployment deferred (Recommended)**. The timing I chose on
[2026-11-30](../../../explorations/ideal-architecture/decisions/2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md)
still applies. The repository has moved and the stack declares the queue. I will decide when to deploy it and change
the live ruleset. The agents can continue the independent work in [reference grade](../PLAN.md).
