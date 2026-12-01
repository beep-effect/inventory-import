---
type: Decision
title: "The Field registry holds each field's label, word and whether it is required"
date: 2026-12-01
state: answered
---

Schema-and-unions step 5, order 4, adds "the `Field` registry" (cluster C21) to `@inventory/catalog-contract`.
`Field.value.ts` holds the `Field` kit and three separate lookups (`fieldLabels`, `fieldWords`, `requiredFields`).
Each field's column type and filter variant live elsewhere (`itemFilterVariants`, `CatalogColumn`), and their census
lines are kept for lanes j and k as shape changes. Asked by dialog on 2026-12-01. Benjamin delegated this decision to
the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

The registry is one `FieldInfo` for each field: its label, its word in a sentence, and whether an item must have it,
read through `Field.match`. `fieldLabels`, `fieldWords` and `requiredFields` stay as exports derived from it, so no
caller changes. The column type stays with lanes j and k.

The other choice was to add each field's column type to the registry now.
