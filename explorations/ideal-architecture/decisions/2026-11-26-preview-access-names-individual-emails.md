---
type: Decision
title: "Preview access is granted to individual email addresses"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow the addresses named in the preview environment secret"
  - "Allow a whole email domain"
  - "Leave previews ungated"
recommended: "Allow the addresses named in the preview environment secret"
answer: "Allow the addresses named in the preview environment secret"
governs:
  - packages/infra/src/Inventory.stack.ts#inventory
---

Cloudflare Access admits the individual addresses configured in the preview environment. The list is a secret because publishing it would disclose personal information.

[Original decision](../DECISIONS.md)
