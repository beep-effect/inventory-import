---
type: Decision
title: "Deploy the merge queue after local proof"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "You deploy after local proof (Recommended)"
  - "Keep deployment deferred"
recommended: "You deploy after local proof (Recommended)"
answer: "You deploy after local proof (Recommended)"
supersedes:
  - "goals/reference-grade/decisions/2026-12-03-keep-merge-queue-deployment-deferred"
---

I chose to keep the live queue criteria. They still require a live merge queue, a conflicting pair the queue
refuses, and twenty consecutive green queue merges. I will deploy the GitHub stack after the local proof.
