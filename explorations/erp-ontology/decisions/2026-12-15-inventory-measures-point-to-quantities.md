---
type: Decision
title: "Inventory measures point to quantities (decision 74)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Separate statements pointing to quantities — Each InventoryMeasure belongs to its StockPosition and kind under gist:Content and links via hasQuantity to the value 3911 BX, so equal values stay distinct across reports."
  - "Measures as quantities — Make InventoryMeasure a QuantityValue subclass carrying its own number and unit, requiring a separate mechanism to distinguish positions that report equal values."
recommended: "Separate statements pointing to quantities — Each InventoryMeasure belongs to its StockPosition and kind under gist:Content and links via hasQuantity to the value 3911 BX, so equal values stay distinct across reports."
answer: "Separate statements pointing to quantities — Each InventoryMeasure belongs to its StockPosition and kind under gist:Content and links via hasQuantity to the value 3911 BX, so equal values stay distinct across reports."
decides: goals/catalog-and-shacl
---

# Inventory measures point to quantities (decision 74)

## Question

(Decision 74) If two confirmations each report 3911 BX for the crate, how should the ontology distinguish their on-hand measures?

## Answer

Benjamin chose the recommended option. Model InventoryMeasure under gist:Content. Identify each statement by its StockPosition and measure kind. Link it to a QuantityValue through hasQuantity.

## Rationale

Under [decision 76](2026-12-15-confirmed-on-hand-is-tenant-wide.md), separate confirmations can each report 3911 BX. Their on-hand statements belong to different positions even when the number and unit agree. Making the measure a QuantityValue subclass would give it competing criteria for identity.

## How to reverse

Specify how a magnitude would preserve position and kind, then verify that two confirmations with equal quantities still produce distinct statements.
