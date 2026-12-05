---
type: Decision
title: "The workstation may publish results to the build cache"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Let the workstation write"
  - "Give the workstation read-only access"
  - "Limit cache access to CI"
recommended: "Give the workstation read-only access"
answer: "Let the workstation write"
governs:
  - packages/infra/src/TurboCache.rules.ts
---

The workstation has its own writer so CI can replay local results. Cache configuration must account for generated files and environment-sensitive results.

CI speed: who writes to the cache, where its settings live, main’s runs and the largest save, answer 1. [Original answers](../DECISIONS.md)
