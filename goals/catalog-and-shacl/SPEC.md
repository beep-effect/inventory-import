---
type: Goal
title: "catalog-and-shacl"
description: "Second slice of the ERP vocabulary: catalog terms, enrolled item records, closed SHACL Core shapes projected from schemas, gate 11 over the 155 confirmed messy-import items, and catalog/value competency questions."
status: active
from: explorations/erp-ontology
---

# `catalog-and-shacl`

The third deliverable of [the erp-ontology exploration](../../explorations/erp-ontology/README.md), after [erp-vocabulary](../erp-vocabulary/SPEC.md) (done) and [party-slice](../party-slice/SPEC.md) (done), opened under [the December 14 order decision](../../explorations/erp-ontology/decisions/2026-12-14-catalog-terms-with-shacl-is-the-second-slice.md) and [the next-wave decision](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md) from [report 19](../../explorations/erp-ontology/research/19-catalog-and-shacl.md).

## Objective

Enrol the catalog item records ([StoredItem](../../packages/catalog/contract/src/Item/values/StoredItem.value.ts), [ItemFields](../../packages/catalog/contract/src/Item/values/ItemFields.value.ts), and [Vendor](../../packages/catalog/contract/src/Item/values/Vendor.value.ts)), settle Slice 2's concrete-record term decisions with Benjamin, extend [the vocabulary module](../../packages/kernel/src/Terms.vocab.ts) and [enrolment](../../packages/ontology/enrolment.json), project deterministic closed SHACL Core shapes alongside OWL and SKOS, bring up gate 11 over the 155 items confirmed by the messy import in [Imports.slow.test.ts](../../apps/inventory/test/server/Imports.slow.test.ts), and verify competency questions `CQ-C01`, `CQ-C04`, `CQ-C05`, `CQ-C06`, `CQ-V01`, `CQ-V02`, `CQ-V03`, and `CQ-V04` with must-fail counterexamples and gate 9 DL consistency.

## Non-goals

- Changing application behavior, stored item rows, UI screens, or API wire shapes.
- Mutating confirmed stored import rows during SHACL validation, or confusing write-only uniqueness checks with historical read constraints.
- Building Slice 3 tenant lookup lists, general import provenance terms, warehouse/stock/commitment slices, or SSSOM alignments.
- Treating a synthetic fixture graph as the stored messy-import read for gate 11, or failing to distinguish absent optional groups (such as height/width/length) from partial groups.

## Constraints

- Preserve existing party and membership queries (`CQ-P01` through `CQ-P11`) and the boundary law ([Boundaries.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts)): `@inventory/ontology` must never import `@inventory/app` or reverse package boundaries.
- Bring Slice 2's open decisions from [the brief](../../explorations/erp-ontology/BRIEF.md) and [report 19](../../explorations/erp-ontology/research/19-catalog-and-shacl.md) to Benjamin with concrete stored crate/item rows and obtain one accepting decision before adding or changing terms in [Terms.vocab.ts](../../packages/kernel/src/Terms.vocab.ts).
- TypeScript in `@inventory/kernel` and `@inventory/ontology` remains the only hand-written source; all OWL, SKOS, and SHACL Turtle under `packages/ontology/generated/` is deterministically generated and re-parsed.
- Keep cross-record and arithmetic invariants (such as exact money/cost comparisons or preferred-offer multiplicity) in explicit SPARQL queries when SHACL Core cannot express them directly, without assuming currency defaults (e.g. USD) or inferring party equality from SKU or vendor names.

## Acceptance

- [x] Step 1's stored-record field inventory (`ItemFields`, `StoredItem`, `Vendor`, including `aisleLabel`, `createdAt`, `createdBy`, `revision`) and legal app-to-ontology test boundary are documented, and Slice 2's required open decisions are answered by Benjamin with concrete stored rows.
- [ ] A Slice 2 terms design report and one accepting decision approve every new catalog/value term, gist parent, disjointness pair, and concept scheme before adding them to `packages/kernel/src/Terms.vocab.ts`, enrolling catalog records in `packages/ontology/enrolment.json` (gates 5 and 7 passing), and advancing the ontology version + `packages/ontology/RELEASES.md`.
- [ ] The projector deterministically emits closed SHACL Core shapes from enrolled record schemas (`git diff --exit-code packages/ontology/generated` after a second write), re-parsed without error and verified against the chosen SHACL Core engine.
- [ ] Gate 11 verifies 155 distinct stored item targets and zero SHACL violations on the confirmed `Imports.slow.test.ts` read, fails with expected focus node and path on planted counterexamples (removed required name, unknown predicate), and passes again when restored.
- [ ] Gate 8 verifies `CQ-C01`, `CQ-C04`, `CQ-C05`, `CQ-C06`, `CQ-V01`, `CQ-V02`, `CQ-V03`, and `CQ-V04` with their counterexamples (multi-tenant SKU collision, two preferred offers, active status on discontinued item, two-currency mix, partial dimensions), and Gate 9 ROBOT HermiT DL consistency passes in CI.

## Decisions

- [Accept the catalog and value register in report 20](../../explorations/erp-ontology/decisions/2026-12-15-accept-the-catalog-and-value-register.md)
- [Catalog terms with SHACL is the second ERP ontology slice (decision 124)](../../explorations/erp-ontology/decisions/2026-12-14-catalog-terms-with-shacl-is-the-second-slice.md)
- [Queries walk the class hierarchy](../../explorations/erp-ontology/decisions/2026-11-26-queries-walk-the-class-hierarchy.md)
- [Start app-sandbox and erp-ontology Slice 2 (catalog-and-shacl), holding kit-description for next wave](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md)
