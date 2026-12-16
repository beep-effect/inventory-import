---
type: Decision
title: "Previews use a separate account and its Worker addresses"
date: 2026-11-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Use a separate account on workers.dev"
  - "Use the same account on workers.dev"
  - "Use the same account with named preview hosts"
  - "Run no previews"
recommended: "Use a separate account on workers.dev"
answer: "Use a separate account on workers.dev"
governs:
  - packages/infra/src/StagePlan.rules.ts
---

Preview deployments use the preview account and Worker addresses. They are isolated from the production account.

[Original answers](../DECISIONS.md)
