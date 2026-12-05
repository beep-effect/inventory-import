---
type: Decision
title: "Only production receives a model key"
date: 2026-11-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Give production one vendor key"
  - "Start without any key"
  - "Give production and previews keys"
recommended: "Give production one vendor key"
answer: "Give production one vendor key"
governs:
  - packages/infra/src/StagePlan.rules.ts
---

Rehearsals exercise the application without access to the production model credential.

[Original answers](../DECISIONS.md)
