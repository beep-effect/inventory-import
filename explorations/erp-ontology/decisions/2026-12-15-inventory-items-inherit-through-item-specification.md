---
type: Decision
title: "Inventory items inherit through ItemSpecification (decision 92)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "ItemSpecification alone — Preserve a single identity-bearing parent and inherit the gist:CatalogItem hierarchy through it."
  - "Add the matching gist parent — Allow a second direct parent such as gist:ProductSpecification and revise the one-parent guard for item kinds."
recommended: "ItemSpecification alone — Preserve a single identity-bearing parent and inherit the gist:CatalogItem hierarchy through it."
answer: "ItemSpecification alone — Preserve a single identity-bearing parent and inherit the gist:CatalogItem hierarchy through it."
decides: goals/catalog-and-shacl
---

# Inventory items inherit through ItemSpecification (decision 92)

## Question

(Decision 92) Decision 65 places InventoryItemSpecification under ItemSpecification (which inherits from gist:CatalogItem). Should InventoryItemSpecification also inherit directly from gist:ProductSpecification?

## Answer

Benjamin chose the recommended option. Use ItemSpecification as the sole identity-bearing parent of InventoryItemSpecification. Inherit gist:CatalogItem through it.

## Rationale

[Decision 65](2026-12-15-inventory-items-form-a-subclass.md) places the stocked crate in the inventory subclass. The hierarchy already lets catalog queries reach it. Adding gist:ProductSpecification directly would introduce another identity-bearing parent and require a change to the one-parent guard.

## How to reverse

Revisit the guard and demonstrate compatible identity criteria and hierarchy queries before adding another parent.
