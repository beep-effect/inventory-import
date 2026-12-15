---
type: Decision
title: "Catalog money uses whole units at scale four (decision 59)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Whole units at scale four — Use the contract's exact digit conversion to store 358200, 38700, and 125 with minorUnitScale 4 and currency USD."
  - "Exact decimal with currency — Store xsd:decimal literals with currency USD and verify decimal arithmetic directly."
  - "Currency minor units only — Store whole cents for USD, which would require rounding or rejecting sub-cent costs like 0.0125."
recommended: "Whole units at scale four — Use the contract's exact digit conversion to store 358200, 38700, and 125 with minorUnitScale 4 and currency USD."
answer: "Whole units at scale four — Use the contract's exact digit conversion to store 358200, 38700, and 125 with minorUnitScale 4 and currency USD."
decides: goals/catalog-and-shacl
---

# Catalog money uses whole units at scale four (decision 59)

## Question

(Decision 59) How should the ontology represent row 55's USD 35.82 and Tidewater's USD 3.87 while preserving sub-cent costs like USD 0.0125?

## Answer

Benjamin chose the recommended option. Use the contract’s exact conversion for minorUnits and set minorUnitScale to 4. Apply [decision 88](2026-12-15-both-catalog-costs-bind-to-usd.md) to both currency bindings.

## Rationale

[UnitCost](../../../packages/catalog/contract/src/Item/values/UnitCost.value.ts) already exposes decimalUnits. At scale four, row 55’s 35.82 becomes 358200, Tidewater’s 3.87 becomes 38700 and 0.0125 becomes 125. Whole cents would lose precision. A decimal literal could preserve the amounts but would require a different arithmetic check. The stored digit strings stay unchanged.

## How to reverse

Specify a replacement representation and demonstrate exact recovery of all three examples and separate currency totals in CQ-V01 and CQ-V02.
