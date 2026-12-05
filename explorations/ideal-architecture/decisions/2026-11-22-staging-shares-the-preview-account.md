---
type: Decision
title: "Staging shares the preview account and token"
date: 2026-11-22
state: answered
chose: benjamin
asked: dialog
options:
  - "Share the account and document the access boundary"
  - "Use a third account for staging"
  - "Require a reviewer for previews"
recommended: "Share the account and document the access boundary"
answer: "Share the account and document the access boundary"
governs:
  - packages/infra/src/GitHub.stack.ts
---

A branch that can deploy a preview can also change staging. The staging environment rule restricts workflow runs, while the shared account token determines which resources those runs can reach.

[Original decision](../DECISIONS.md)
