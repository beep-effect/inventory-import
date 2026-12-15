---
type: Decision
title: "Unit code M means metre (decision 63)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Metre — Treat M as a length unit alongside cm and in, matching Aluminum Coil measured in length."
  - "Leave M unresolved — Preserve the code literal and withhold its measurement dimension until another meaning is supplied."
recommended: "Metre — Treat M as a length unit alongside cm and in, matching Aluminum Coil measured in length."
answer: "Metre — Treat M as a length unit alongside cm and in, matching Aluminum Coil measured in length."
decides: goals/catalog-and-shacl
---

# Unit code M means metre (decision 63)

## Question

(Decision 63) Sample line 16 lists CJH-7015 (Aluminum Coil) with 2696 M. What does the stored unit code M mean?

## Answer

Benjamin chose the recommended option. Use Metre as the label for M and length as its measurement dimension.

## Rationale

Line 16 of the [messy sample](../../../apps/inventory/public/samples/items_messy.csv) gives 2696 M for Aluminum Coil. Resolving M lets the typed units from [decision 61](2026-12-15-catalog-unit-codes-name-typed-units.md) classify this quantity alongside other lengths. The field restrictions remain separate. M belongs to the item's base units, while dimensions allow cm and in.

## How to reverse

Identify the replacement meaning, review affected quantities and update the unit label and dimension together.
