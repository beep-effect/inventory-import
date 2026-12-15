---
type: Decision
title: "Imported item costs have a stated basis (decision 60)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Stated cost — Record costBasis as stated, showing the amount was supplied while leaving the costing method unknown."
  - "No cost basis — Omit the classification and require queries to interpret its absence as unknown."
  - "Actual cost — Treat the figure as incurred cost even though the row supplies no purchase evidence."
  - "Standard cost — Treat the figure as a planned standard even though the row names no standard."
recommended: "Stated cost — Record costBasis as stated, showing the amount was supplied while leaving the costing method unknown."
answer: "Stated cost — Record costBasis as stated, showing the amount was supplied while leaving the costing method unknown."
decides: goals/catalog-and-shacl
---

# Imported item costs have a stated basis (decision 60)

## Question

(Decision 60) The Fiberglass Crate sample gives USD 4.58 per BX without saying how that cost was calculated. What basis should the item cost observation carry?

## Answer

Benjamin chose the recommended option. Set costBasis to stated for the imported item cost observation. The costing method remains unknown.

## Rationale

The [crate sample](../../../apps/inventory/public/samples/items_messy.csv) supplies 4.58 per BX. [ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) carries no purchase evidence or planned standard. A stated basis records what the importer supplied and lets queries distinguish that evidence from a missing classification. The vendor’s asking price stays on its own offer.

## How to reverse

Introduce evidence for the costing method and specify which observations it classifies before changing their basis.
