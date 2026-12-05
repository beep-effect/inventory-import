---
type: Decision
title: "Builds share the cache Worker under a repository team"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Use the cache Worker from the start"
  - "Use the Actions cache first and the Worker later"
  - "Use the Actions cache only"
recommended: "Use the Actions cache first and the Worker later"
answer: "Use the cache Worker from the start"
governs:
  - packages/infra/src/TurboCache.rules.ts
---

The repository has its own team on the shared cache Worker. Pull requests can replay results, and a push to main can publish them.

CI speed: the split, the seeds, the cache and the run counts, answer 3. [Original answers](../DECISIONS.md)
