---
type: Decision
title: "Refuse a keep or replace decision after the SKU column changes"
date: 2026-11-20
state: answered
chose: benjamin
asked: dialog
options:
  - "Server refuses, says so"
  - "Keep it as made"
recommended: "Server refuses, says so"
answer: "Server refuses, says so"
governs:
  - packages/catalog/contract/src/Import/values/StaleAccept.value.ts
---

The row may now identify a different stored item. The server leaves it undecided and the screen explains the take-back.

[Original answer](../DECISIONS.md#2026-11-20--atoms-a-replace-or-a-keep-stored-across-a-re-match-of-the-sku-column)
