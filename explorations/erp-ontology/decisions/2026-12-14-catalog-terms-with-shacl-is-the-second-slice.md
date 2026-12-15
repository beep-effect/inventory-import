---
type: Decision
title: "Catalog terms with SHACL is the second ERP ontology slice (decision 124)"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Catalog terms, SHACL"
  - "Tenant lists and values"
  - "Keep it parked"
recommended: "Catalog terms, SHACL"
answer: "Catalog terms, SHACL"
supersedes:
  - "explorations/erp-ontology/decisions/2026-12-05-the-second-slice-stays-parked-for-now"
---

# Catalog terms with SHACL is the second ERP ontology slice (decision 124)

## Question

With `erp-vocabulary` and `party-slice` complete, [decision 124](./2026-12-05-the-second-slice-stays-parked-for-now.md) left open which ERP ontology slice comes second: "Catalog terms with SHACL" (as in [the brief's Map](../BRIEF.md), enrolling catalog item records and bringing up SHACL gate 11 over the stored messy sample) or "Tenant's lists and values" (as in [report 17 section 3](../research/17-sutton-whole-model-plan.md)). Should Decision 124 be settled now, and which slice comes second?

## Answer

Catalog terms, SHACL. Benjamin chose; the agent recommended the same. Catalog terms with SHACL is settled as the second ERP ontology slice, and tenant's lists and values follow third.

## Rationale

Enrolling catalog item records directly exercises SHACL gate 11 against real stored rows from the messy sample and advances core domain coverage before broader Sutton lookup lists.

- **Rejected — Tenant lists and values:** Defers catalog item enrollment and SHACL gate 11 validation behind lookup enumerations.
- **Rejected — Keep it parked:** Leaves Decision 124 unresolved even though both prerequisite goals (`erp-vocabulary` and `party-slice`) are already done.

## How to reverse

Record a new decision ordering "Tenant's lists and values" ahead of "Catalog terms with SHACL" before the slice-2 goal is specified.
