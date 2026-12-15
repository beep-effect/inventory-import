---
type: Decision
title: "Re-imports match by scoped SKU with a source fallback (decision 54)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "SKU key with source fallback — Match by tenant-scoped skuKey preserving punctuation; if SKU is absent in wider fixtures, fall back to scoped source record id, and with neither leave for human review."
  - "SKU key only — Keep matching by skuKey and leave every no-SKU fixture row unresolved."
  - "Source record id only — Require a source record id even when XRR-0266 already matches the tenant's existing SKU."
recommended: "SKU key with source fallback — Match by tenant-scoped skuKey preserving punctuation; if SKU is absent in wider fixtures, fall back to scoped source record id, and with neither leave for human review."
answer: "SKU key with source fallback — Match by tenant-scoped skuKey preserving punctuation; if SKU is absent in wider fixtures, fall back to scoped source record id, and with neither leave for human review."
decides: goals/catalog-and-shacl
---

# Re-imports match by scoped SKU with a source fallback (decision 54)

## Question

(Decision 54) A second import includes XRR-0266 in org_prairie. The current contract requires a SKU, while broader catalog fixtures can lack one. How should re-imports match items within a tenant?

## Answer

Benjamin chose the recommended option. Match within a tenant by skuKey, preserving punctuation under [decision 90](../DECISIONS.md#90-the-sku-match-key-keeps-punctuation-2026-11-29). Only when a wider fixture lacks a SKU may it fall back to a scoped source record id. Leave a row with neither key for human review.

## Rationale

The [second import](../../../apps/inventory/test/server/Imports.slow.test.ts) matches the existing crate in org_prairie. Requiring a source id would discard that match. SKU alone leaves no way to match a wider fixture that has only source evidence. [ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) still requires a SKU. A supplied but unmatched SKU does not trigger fallback.

## How to reverse

Specify a new matching order and check repeat imports, identical SKUs across tenants and missing identifiers before adopting it.
