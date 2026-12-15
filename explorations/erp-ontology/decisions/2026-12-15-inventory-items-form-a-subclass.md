---
type: Decision
title: "Inventory items form a subclass (decision 65)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Item subclasses — Put InventoryItemSpecification under ItemSpecification so stock rules apply cleanly to that class, adding only the inventory subclass in Slice 2."
  - "Item kind scheme — Classify items with a code scheme and enforce stock differences through separate conditional rules."
recommended: "Item subclasses — Put InventoryItemSpecification under ItemSpecification so stock rules apply cleanly to that class, adding only the inventory subclass in Slice 2."
answer: "Item subclasses — Put InventoryItemSpecification under ItemSpecification so stock rules apply cleanly to that class, adding only the inventory subclass in Slice 2."
decides: goals/catalog-and-shacl
---

# Inventory items form a subclass (decision 65)

## Question

(Decision 65) XRR-0266 is a stocked crate with 3911 BX on hand. How should the ontology distinguish inventory items from kinds such as services or aliases that carry no stock of their own?

## Answer

Benjamin chose the recommended option. Place InventoryItemSpecification under ItemSpecification. Only the inventory subclass enters Slice 2.

## Rationale

The crate has a base unit and a quantity on hand in [ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts). The subclass gives stock rules a precise target while leaving services and aliases outside this release. A code scheme would require conditional rules for those structural differences. Decision 92 governs whether another parent is appropriate.

## How to reverse

Specify equivalent conditional stock rules and update the stored shape target and class hierarchy queries together.
