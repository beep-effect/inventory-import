---
type: Research
title: Slice 2 starts with stored catalog items and SHACL
description: Candidate catalog terms, competency answers and a test design for gate 11 against the 155 items stored by the messy import.
---

# Slice 2 starts with stored catalog items and SHACL

Can a reviewer account for every item Confirm wrote, down to a vendor price or a missing dimension, without
inventing a vendor identity or a currency? The [December 14 answer](../decisions/2026-12-14-catalog-terms-with-shacl-is-the-second-slice.md)
selects the catalog and gate 11 from the [brief](../BRIEF.md). Tenant lists and values come third. This order
replaces the competing numbering in [report 17](17-sutton-whole-model-plan.md) and the brief's old placement
of import provenance. The remaining order is outside this proposal.

The [party slice](../../../goals/party-slice/PLAN.md) supplies Tenant and the distinction between a party and its
source record. Its [accepted terms](18-party-slice-terms.md) stand. A vendor name on an item supplies neither a
party identifier nor a trading account. Keep the existing membership and party queries as regression cases.

## What the reviewer should be able to check

These are existing [report 04 questions](04-requirements.md) with proposed examples. The positive examples come
from assertions in the [import test](../../../apps/inventory/test/server/Imports.slow.test.ts) immediately after
the first confirmation. Capture that read before any edits or second import. Use named synthetic graphs for CQ
tests at gate 8 and the actual stored read for gate 11. Never count a fixture as a stored row.

| Question | Expected evidence | Counterexample to plant |
| --- | --- | --- |
| CQ-C01, which items belong to this tenant? | Match the 155 returned ids in both directions, including XRR-0266, Fiberglass Crate. | Replace one id with a second tenant's item carrying the same SKU. The count still matches and the identity comparison fails. Keep the wider no-SKU CQ fixture separate from the required SKU on this record. |
| CQ-C04 and C05, who offers the crate and which offers are preferred? | Tidewater Fasteners appears by name, no vendor SKU, cost digits 3.87, lead time 43 days, preferred false. | Two preferred offers on one item give one C05 violation. One preferred on each of two items gives none. A name-only offer must survive a query without a party join. |
| CQ-C06, when was the crate discontinued? | Discontinued on 2025-02-26. | Add active status to the same discontinued item. Expect that item alone in the violation rows. |
| CQ-V01 and V02, what is the cost and how is value grouped? | Row 55's item cost reads 35.82. Compare exact digits. Currency and stock totals depend on decisions 88 and 76. | A floating approximation fails the exact amount check. A two-currency fixture must never return a single combined total. |
| CQ-V03 and V04, what is the unit? | The crate measures 97.4 by 6.9 by 4.4 cm. | Remove height from that group. Distinguish an absent optional group from a partial one. Compare 12.5 EA with 12.5 KG in the quantity query. |

## Candidate vocabulary and record boundary

Start with [report 07](07-catalog-and-value-terms.md) and [report 10](10-taxonomies.md). Each row below
is a proposal for review. The catalog contract owns record constraints. The vocabulary owns meanings.

| Record evidence | Candidate interpretation | Dependency |
| --- | --- | --- |
| [StoredItem](../../../packages/catalog/contract/src/Item/values/StoredItem.value.ts) extends [ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) | ItemSpecification under gist:CatalogItem describes a kind of good. Scope the stored id by the tenant of the read. The encoded row has no tenant field. Link the specification through identifiedBy to ItemIdentifier for the SKU. | Separate matching from identity (54, 55). Keep punctuation per 90. Item kinds and their parents await 65 and 92. |
| [Vendor](../../../packages/catalog/contract/src/Item/values/Vendor.value.ts) in the vendors array | VendorItem under gist:Offer represents one offer. Link offeredItem to the specification and retain vendorName as text. Use distinct child nodes for separate offers. | 64 and, before attaching a trading account, report 17 P7. |
| Item cost and vendor cost | CostObservation points to the item via costOf and to MoneyAmount via costAmount. The offer's unitPrice points to its own amount. | 59, 60, 62 and 88. Do not fill in USD from a sample spelling. |
| Dimensions, unit and quantityOnHand | QuantityValue carries a value with a unit. A reported stock position is one proposed reading of the on-hand figure. | 50, 61, 63, 74 and 76. If deferred, list the missing coverage explicitly. Leave general tenant lookup lists to Slice 3. |

## First steps for a catalog goal

1. Resolve the target and test placement first. Show the same crate as ItemFields and StoredItem for
   [decisions 48 and 49](../DECISIONS.md). Inventory every field including aisleLabel, createdAt, createdBy and
   revision. Record a typed pointer, path or justified noTerm for each. Show the encoded day for 51. Sketch how
   the app test can supply the read to a validator without an app import in the ontology package or an illegal
   reverse dependency. Check this against the [boundary law](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts).
2. Bring each needed open choice with a concrete row. Keep alternate bills (66) outside the first proof unless
   a record requires them. Specify the term approval process before enrollment. Decision 176 covers only Slice 1.
   Review the proposed term text, gist ancestors, disjoint pairs and scheme codes before changing
   [the vocabulary](../../../packages/kernel/src/Terms.vocab.ts). Never infer equality from a SKU or vendor name.
3. Extend [enrollment](../../../packages/ontology/enrolment.json) for gates 5 and 7. Derive closed shapes from
   record schemas through the [projector design](12-projection-and-checks.md). Generate Turtle and reparse it.
   Check the chosen SHACL Core engine against each emitted constraint. Keep cross-record or arithmetic checks
   in explicit queries when Core cannot express them.
4. At gate 11 require 155 distinct item targets and zero violations on the confirmed read. Compare target ids
   before validation so empty shapes or a missing type cannot pass silently. On separate copies remove a required
   name and add an unknown predicate. Require the expected focus node and path for each failure, then restore
   the graph and require conformance. Never mutate stored data. Distinguish a write-only check such as preferred
   vendor uniqueness from a historical read constraint.

This is a research seed. Slice 2 shapes, lifted rows and executable questions are unbuilt. No ontology generation,
reasoning, query suite or stored-row validation ran for this report. The existing audit scope remains the thin thread.
