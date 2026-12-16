---
type: Decision
title: "The owner controls admission to production"
date: 2026-11-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Close public sign-up and admit named accounts"
  - "Leave sign-up open"
  - "Require Cloudflare Access for sign-up"
recommended: "Close public sign-up and admit named accounts"
answer: "Close public sign-up and admit named accounts"
governs:
  - packages/infra/src/StagePlan.rules.ts
---

Public sign-up is closed by default. The production invitation list governs who may create an account. Staging can admit a separately configured list of invited users.

[Original answers](../DECISIONS.md)
