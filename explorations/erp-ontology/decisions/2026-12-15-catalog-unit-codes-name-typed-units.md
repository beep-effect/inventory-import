---
type: Decision
title: "Catalog unit codes name typed units (decision 61)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Codes and typed units — Keep a controlled code scheme and type each concept as a unit with a measurement dimension; treat BX as a PackagingUnit without assuming a pack size."
  - "Typed units alone — Use individual unit resources without a code scheme, forgoing scheme checks on stored literals."
  - "Codes alone — Validate allowed spellings only and leave units without a class for quantity and dimension checks."
  - "Codes and typed units with separate pack levels — Model BX separately from units of measure, requiring a different path for the crate's box count."
recommended: "Codes and typed units — Keep a controlled code scheme and type each concept as a unit with a measurement dimension; treat BX as a PackagingUnit without assuming a pack size."
answer: "Codes and typed units — Keep a controlled code scheme and type each concept as a unit with a measurement dimension; treat BX as a PackagingUnit without assuming a pack size."
decides: goals/catalog-and-shacl
---

# Catalog unit codes name typed units (decision 61)

## Question

(Decision 61) The crate reports 3911 BX and dimensions of 97.4 by 6.9 by 4.4 cm. How should the ontology represent the seven stored unit codes EA, BX, KG, M, L, cm, and in?

## Answer

Benjamin chose the recommended option. Represent each of the seven code concepts as a unit with a measurement dimension. BX is a PackagingUnit. Its pack size remains unknown.

## Rationale

[Uom](../../../packages/catalog/contract/src/Item/values/Uom.value.ts) permits EA, BX, KG, M and L. [Dimensions](../../../packages/catalog/contract/src/Item/values/Dimensions.value.ts) permits cm and in. A shared scheme supports checks on each subset. Unit types distinguish the crate’s count of 3911 boxes from its three lengths. Separating pack levels would require a second quantity path. Decision 63 still determines the meaning of M.

## How to reverse

Specify a replacement for scheme membership and dimension checks and demonstrate how box counts retain their unit without assuming a conversion.
