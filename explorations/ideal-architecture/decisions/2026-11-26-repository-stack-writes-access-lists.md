---
type: Decision
title: "The repository stack writes the preview and production email lists"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Write both lists through the repository stack"
  - "Continue setting the secrets by hand"
recommended: "Write both lists through the repository stack"
answer: "Write both lists through the repository stack"
governs:
  - packages/infra/src/GitHub.stack.ts
  - packages/infra/src/Stage.schema.ts#previewAccessVariable
  - packages/infra/src/Stage.schema.ts#signUpVariable
---

The repository stack reads both lists from 1Password. It writes the preview access list to the preview environment
and the production sign-up list to the production environment as secrets. Missing settings or a malformed preview
list stop the stack. Staging keeps its own independently managed sign-up secret.

[Original decision](../DECISIONS.md#2026-11-26--the-lists-of-emails-are-written-by-the-repositorys-stack)
