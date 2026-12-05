---
type: Decision
title: "Compute the SKU key without changing staged or stored rows"
date: 2026-11-23
state: answered
chose: benjamin
asked: dialog
options:
  - "Compute the key in its own synchronous rule"
  - "Decode a SKU key at input boundaries"
recommended: "Compute the key in its own synchronous rule"
answer: "Compute the key in its own synchronous rule"
governs:
  - packages/catalog/contract/src/Item/SkuKey.rules.ts
---

Both file checks and database comparisons need the canonical key synchronously. The original spelling remains available for display.

[Original answer](../DECISIONS.md#2026-11-23--the-defaults-sweeps-pilot-cell-readers-cell-rules-and-the-sku-key)
