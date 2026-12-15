---
type: Plan
title: "catalog-and-shacl, plan"
description: Stored record boundary analysis, Slice 2 catalog term approvals, SHACL Core projection, and gate 11 validation over the 155 messy-import items.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. [Report 19](../../explorations/erp-ontology/research/19-catalog-and-shacl.md)
and [the December 14 Slice 2 decision](../../explorations/erp-ontology/decisions/2026-12-14-catalog-terms-with-shacl-is-the-second-slice.md)
define the scope and test design.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory every field of `ItemFields`, `StoredItem`, and `Vendor` (including `aisleLabel`, `createdAt`, `createdBy`, `revision`) with proposed typed pointer/path/`noTerm`, resolve how `Imports.slow.test.ts` feeds the 155 stored rows to the SHACL validator legally under `Boundaries.check.ts`, and present Slice 2's open decisions with concrete stored rows to Benjamin. | Boundary & field inventory recorded and all required Slice 2 open decisions answered in `explorations/erp-ontology/decisions/`. | Nothing | done |
| 2 | Draft the Slice 2 catalog/value terms report (labels, definitions, gist parents, disjoint pairs, schemes) for one accepting decision by Benjamin; once accepted, add terms to `Terms.vocab.ts`, enrol catalog schemas in `enrolment.json`, update ontology version + `RELEASES.md`, and pass gates 1–7. | Accepting decision recorded; gates 1–7, `Terms.test.ts`, `Pointers.test.ts`, and `laws ontology-terms` pass with no unintended schema JSON changes. | 1 + Benjamin approval | done |
| 3 | Extend the ontology projector to generate closed SHACL Core shapes from enrolled record schemas alongside OWL/SKOS, verify deterministic Turtle round-trip and re-parsing, wire the SHACL Core engine, and split non-Core cross-record/arithmetic rules into explicit SPARQL queries. | `Generated.test.ts` + projector/SHACL engine tests pass and a second write changes zero bytes under `packages/ontology/generated/`. | 2 | done |
| 4 | Implement gate 11 over the 155 confirmed stored rows from `Imports.slow.test.ts` (distinct-target count guard, zero violations, missing-name & unknown-predicate failure+restore controls) plus gate 8 tests for `CQ-C01`, `CQ-C04`, `CQ-C05`, `CQ-C06`, `CQ-V01`–`CQ-V04` and gate 9 DL consistency; then close the goal in its own pull request. | All ontology gates (1–9, 11) green in CI and `bun run beep goals done catalog-and-shacl` prints `goals/catalog-and-shacl: complete`. | 3 | done [evidence](history/2026-12-15-catalog.md) |

## Closing note

[PR #1818](https://github.com/beep-effect/inventory-import/pull/1818) landed as `8333ec9d01`.
Benjamin approved the [register](../../explorations/erp-ontology/research/20-catalog-stored-records.md)
before the vocabulary changed. The [hosted checks](history/2026-12-15-catalog.md) covered gates 1–9
and 11, including the 155 stored items and both failure controls. No blocker remains.
