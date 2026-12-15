---
type: Decision
title: "Recoding preserves item identity (decision 55)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Same item after recoding — Treat the SKU as a changeable identifier in the ontology so tenant/id continuity survives recoding, while keeping the current app's immutable SKU rule."
  - "Immutable SKU throughout — Treat a recoded SKU as incompatible with continuity of the same item even in the wider ontology."
recommended: "Same item after recoding — Treat the SKU as a changeable identifier in the ontology so tenant/id continuity survives recoding, while keeping the current app's immutable SKU rule."
answer: "Same item after recoding — Treat the SKU as a changeable identifier in the ontology so tenant/id continuity survives recoding, while keeping the current app's immutable SKU rule."
decides: goals/catalog-and-shacl
---

# Recoding preserves item identity (decision 55)

## Question

(Decision 55) If a wider catalog later recodes Fiberglass Crate from XRR-0266 to another SKU while keeping the same tenant and stored id, does the ontology still describe the same item?

## Answer

Benjamin chose the recommended option. Preserve identity across a change of SKU in the wider ontology when the tenant and stored id stay the same. Retain the app's immutable SKU rule.

## Rationale

The [stored item](../../../packages/catalog/contract/src/Item/values/StoredItem.value.ts) has a local id. The tenant scopes that id. Making XRR-0266 essential to identity would turn a change of code into a new item even when both identifiers of the record stay fixed. [Decision 54](2026-12-15-reimports-match-by-scoped-sku-then-source.md) governs matching.

## How to reverse

Specify how to distinguish a recode from a replacement and how to preserve references to earlier records.
