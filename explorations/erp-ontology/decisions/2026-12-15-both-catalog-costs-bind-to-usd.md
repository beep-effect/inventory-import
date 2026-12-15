---
type: Decision
title: "Both catalog costs bind to USD (decision 88)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Explicit USD rule for both costs — Record an explicit typed currency binding to USD in the record lift (not an undocumented guess), enabling exact-digit money checks and CQ-V01/CQ-V02 now."
  - "Withhold both amounts — Omit item and vendor cost amounts from Slice 2 until stored item/tenant records carry an explicit currency field, deferring CQ-V01/CQ-V02."
recommended: "Explicit USD rule for both costs — Record an explicit typed currency binding to USD in the record lift (not an undocumented guess), enabling exact-digit money checks and CQ-V01/CQ-V02 now."
answer: "Explicit USD rule for both costs — Record an explicit typed currency binding to USD in the record lift (not an undocumented guess), enabling exact-digit money checks and CQ-V01/CQ-V02 now."
decides: goals/catalog-and-shacl
---

# Both catalog costs bind to USD (decision 88)

## Question

(Decision 88) Neither row 55's item cost ("35.82") nor Tidewater Fasteners' vendor cost ("3.87") carries a currency field in StoredItem. What should the ontology assert?

## Answer

Benjamin chose the recommended option. Bind both item and vendor unit costs explicitly to USD in the typed record lift.

## Rationale

[ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) and [Vendor](../../../packages/catalog/contract/src/Item/values/Vendor.value.ts) describe US dollar costs. The binding gives the projector a machine-readable rule independent of description text and sample formatting. Withholding the amounts would defer CQ-V01 and CQ-V02. The representation of exact amounts remains open under decision 59.

## How to reverse

Replace the fixed binding with an explicit currency source and specify how to interpret existing rows before changing the lift.
