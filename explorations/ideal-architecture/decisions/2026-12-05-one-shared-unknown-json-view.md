---
type: Decision
title: One shared wire view reads arbitrary JSON
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - One shared JSON view
  - Keep generic calls inline
recommended: One shared JSON view
answer: One shared JSON view
decides: goals/schema-owned-operations
---

Unrelated callers reading or writing arbitrary JSON use one shared view with the existing unknown-value contract. A domain-specific JSON format uses its own schema's [named view](2026-12-05-schema-owned-wire-views.md). Parsing arbitrary JSON leaves domain validation with the caller.
