---
type: Research
title: Stored catalog records and proposed Slice 2 terms
description: Field inventory, a gate 11 process boundary and the proposed vocabulary for the first confirmed item read.
---

# Stored catalog records and proposed Slice 2 terms

All 17 applicable choices for [catalog-and-shacl](../../../goals/catalog-and-shacl/SPEC.md) are recorded below.
**Register awaiting acceptance.** This proposal covers 12 local classes, 39 new properties, three local
disjoint pairs, nine schemes with 26 concepts, and two fixed individuals. It reuses name and inTenant.
[Report 19](19-catalog-and-shacl.md) sets the proof. Implementation waits for one explicit decision accepting
this register, including its labels, definitions, parent chains, codes and field mappings.

## Two rows at the first confirmation

[Imports.slow.test.ts](../../../apps/inventory/test/server/Imports.slow.test.ts) reads 155 items for
`org_prairie` after accepting row 55's decimal comma and reverting row 18's unit. These are excerpts from
the test's stored assertions, with extra input context from [the same sample](../../../apps/inventory/public/samples/items_messy.csv)
identified separately. No fresh database capture was made.

| Record | Evidence |
| --- | --- |
| Crate as ItemFields | `StoredItem.fieldsOf(crate)` keeps XRR-0266, Fiberglass Crate, false for lot tracking, [fragile], stocking {kind: Discontinued, on: "2025-02-26"} on encoding, and dimensions {length: 97.4, width: 6.9, height: 4.4, unit: cm}. Vendor index 1 encodes Tidewater Fasteners, null vendor SKU, "3.87", 43 days, false. |
| Same crate as StoredItem | All of those fields plus `crate.id`, null aisleLabel on import, `crate.createdAt`, `crate.createdBy`, revision 1. Read the generated values at runtime. Neither record carries tenant or batch. |
| Row 55 as StoredItem | The test finds the Created outcome's SKU in the stored read and checks "35.82". Sample line 55 identifies CWB-5404, Steel Hex Bolt M8, 3865 EA, no dimensions, active, and preferred Tidewater SKU TI-43656. |
| Additional crate input | Line 2 gives packaging, 3911 BX, item cost "4.58", first received 2024-01-03, no reorder point and a second supplier in addition to Tidewater (Acme Industrial, AC-71876, 3.35). These input details are proposed checks on the read. |

## Gate 11 without an import across the boundary

[The law](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts) refuses ontology as a
dependency even in an app's devDependencies and rejects cross-package relative imports. Its stack exception
names infrastructure only. Ontology may depend on a context contract. Keep both rows unchanged.

1. In the first slow case immediately after the length assertion, use the existing
   [storedItems](../../../apps/inventory/test/server/support/stored.ts) result from ImportStore.items. Capture
   the sole Confirmed event in [confirmed.history](../../../packages/catalog/contract/src/Import/Import.read.ts).
   Fail on missing or ambiguous confirmation. Pass organizationId, staged.id, the event's batchId and at,
   and the output of StoredItem.Collection.encodeEffect(stored). Derive the expected tenant/id set in the app
   before encoding. Do this once before the second import, edit or take-back.
2. Run a proposed ontology CLI subcommand through Bun from the workspace root, with one JSON envelope on
   stdin and a machine-readable result on stdout. Await exit, fail on timeout, nonzero exit, malformed result
   or missing controls. No disk handoff, app module load, shared test state, manifest exception or package export.
   Ontology declares the catalog contract and decodes the envelope and rows against it. Use the read schema.
   Add ontology source, generated shapes, enrolment, package and transitive projector inputs to the slow task's
   cache inputs in [Turbo](../../../turbo.json) since the app has no dependency edge to track them.
3. Require the intended stored shape and target class, then compare the actual target IRIs to the independent
   set in both directions, 155 distinct in each. Require zero violations with shacl-engine. On separate graph
   copies remove the crate's name and add an unknown predicate. Require that crate and the respective path in
   each failure, restore and rerun. No writes to the store. Include the expected ids and control results in
   the app's comparison. A replacement with the same SKU from another tenant must fail.
4. Generate closed shapes including permitted rdf:type and context edges. Check nested offers even when
   reached in reverse. Check absent versus complete dimension groups and lifecycle branches with Core alternatives.
   Gate 8 uses separate named fixtures for the eight questions in report 19, including exact money, currency
   grouping and preferred counts per item. Multiple preferred offers fail the write rule and C05 counterexample,
   never historical decoding. Keep party queries and gate 9 in CI.

## Every encoded field

[ItemFields](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) and
[StoredItem](../../../packages/catalog/contract/src/Item/values/StoredItem.value.ts) both take
`aboutClass(inv:InventoryItemSpecification)`. Decision 48 requires the stored-form marker on StoredItem alone and rejects duplicate markers.
[Vendor](../../../packages/catalog/contract/src/Item/values/Vendor.value.ts) takes `aboutClass(inv:VendorItem)`
as a nested record. Below, bare predicates are proposed `aboutProperty` pointers, chains are `aboutPath`,
^ reverses a step and scheme names denote `aboutScheme` on the corresponding literals. Null omits an edge,
zero and false survive. Reuse `name` and `inTenant`. The context supplies the latter.

| ItemFields and all 14 inherited StoredItem fields | Pointer or lift |
| --- | --- |
| sku | identifiedBy → ItemIdentifier → identifierText, required three capitals, hyphen, four digits. Fix identifierKind to sku and issuedBy to tenant. Compute identifierKey with skuKey. |
| name | name, required, 1–120 characters including a non-space |
| description | description, optional string |
| category | itemCategory → ItemCategoryScheme |
| uom | baseUnit → UnitOfMeasureCodeScheme, only EA, BX, KG, M, L |
| unitCost | ^costOf → CostObservation → costAmount → MoneyAmount → minorUnits. Set minorUnitScale 4, currency USD under 88, costBasis stated and costPerUnit from uom. |
| quantityOnHand | ^forItem → StockPosition → hasMeasure → InventoryMeasure → hasQuantity → QuantityValue → numericValue with unit from uom. Decisions 74 and 76 fix this path and its reporting scope. |
| reorderPoint | reorderPoint → QuantityValue → numericValue with unit from uom, optional |
| stocking | kind → lifecycleState via ItemLifecycleScheme. Only Discontinued requires on → discontinuedOn, absent on other branches. |
| lotTracked | trackingMethod → TrackingMethodScheme, true maps to lot and false to untracked |
| tags | taggedWith → gist:Tag per normalized word, retain its text with name. Empty list allowed. |
| firstReceivedOn | firstReceivedOn, optional day |
| dimensions | Optional group. length, width, height each → QuantityValue → numericValue, finite and positive. Copy dimensions.unit to all three unit edges, cm or in only. |
| vendors | ^offeredItem → VendorItem per array occurrence, zero to three. Key children by parent and index within this read, never by name. |

| StoredItem additions | Pointer or exclusion |
| --- | --- |
| id | aboutClass(inv:InventoryItemSpecification) on the subject key. Scope the local id by organizationId. |
| aisleLabel | noTerm("Deferred", "warehouse"). An editable floor label supplies no location identity. No location validation here. |
| createdAt | noTerm("Bookkeeping"). Record creation instant, distinct in meaning from the confirmation time. |
| createdBy | noTerm("Bookkeeping"). Display name of the confirmer supplies no person id. |
| revision | noTerm("Bookkeeping"). Positive edit counter starting at 1, never an item specification revision. |

| Vendor fields | Pointer or lift |
| --- | --- |
| vendorName | vendorName, required nonempty text, no party join |
| vendorSku | identifiedBy → ItemIdentifier → identifierText if present, kind vendorSku, scoped to this offer without an issuer assertion |
| unitCost | unitPrice → MoneyAmount → minorUnits with scale 4 and the same explicit currency rule as item cost |
| leadTimeDays | leadTime → QuantityValue → numericValue if present, unit fixed to day |
| isPreferred | isPreferred, required boolean |

Counts are integers from 0 through 999999999999. The proposed paths describe semantics. The current
[helpers](../../../packages/kernel/src/Terms.rules.ts) need a warehouse deferral key and support for stored-form
selection, repeated nodes, branching, sibling/context values and fixed individuals where the current path
language cannot express them. Keep the annotations typed. Compare encoded schemas before and after any change.

### Identity, matching and values

Use the tenant and stored id for the item IRI. A wider catalog may recode an item without changing that IRI.
The current contract keeps its SKU immutable. A re-import matches within the tenant by skuKey, preserving
punctuation. Only a missing SKU in a wider fixture permits a scoped source id fallback. With neither identifier,
leave the match for review. Never merge items or parties based on equal codes or names.

A VendorItem represents one offer occurrence. Its optional vendorSku follows identifiedBy to an ItemIdentifier
of kind vendorSku. The literal sits on identifierText. No separate vendorSku predicate or party link is implied.
Price and lead time remain on that offer even when another offer has the same supplier name.

Use xsd:decimal for numericValue with integer digits for counts and shortest round-trip decimals expanded
without exponents for measurements. Standalone floats use xsd:double. Match the property datatype in SHACL.
Project both IsoDate paths as xsd:date, preserving the encoded string. Review the format metadata change.
For money use exact integer minorUnits at minorUnitScale 4 and USD. Group totals by currency. For example,
the crate’s stated 4.58 per BX gives 45800, while Tidewater’s asking price 3.87 gives 38700 on its own offer.

## Class register

The proposed subset follows [07](07-catalog-and-value-terms.md), [08](08-warehouse-and-stock-terms.md)
and [11](11-gist-projection-and-alignments.md). Parent names without a prefix are local.

| Key | Label | Parent | Definition |
| --- | --- | --- | --- |
| ItemSpecification | Item | gist:CatalogItem | A description of a kind of good or service precise enough to check a delivery against it. |
| InventoryItemSpecification | Inventory item | ItemSpecification | An item whose goods are held as stock and counted in a base unit. |
| ItemIdentifier | Item identifier | gist:ID | A code assigned to find an item within an issuer's system. |
| VendorItem | Vendor item | gist:Offer | One offer to supply an item to the tenant on stated terms. |
| UnitOfMeasure | Unit of measure | gist:UnitOfMeasure | A standard amount used to count or measure a quantity. |
| PackagingUnit | Packaging unit | UnitOfMeasure | A pack unit whose contents depend on the item. |
| Currency | Currency | gist:UnitOfMeasure | A monetary unit identified by its ISO 4217 entry. |
| QuantityValue | Quantity | gist:Magnitude | A decimal value together with its nonmonetary unit. |
| MoneyAmount | Money amount | gist:Magnitude | A whole count at a stated decimal scale in one currency. |
| CostObservation | Cost observation | gist:Content | A statement of the supplied cost per unit of an item. |
| StockPosition | Stock position | gist:Content | A statement of stock for one item, scope, instant and basis. |
| InventoryMeasure | Inventory measure | gist:Content | A statement within a position giving one kind of quantity. |

Local disjoint pairs are UnitOfMeasure / Currency, QuantityValue / MoneyAmount and ItemIdentifier /
CostObservation. No service, alias, bill, physical stock or party classes are added. Include report 11's
ancestor chains CatalogItem → Specification → Intention, Offer → ContingentObligation → Commitment → Intention,
ID → Content and Tag → Category, plus Magnitude, UnitOfMeasure and Aspect. Apply decisions 14 and 15 to
the selected gist subset. Preserve the existing party parents and the deferral of gist property parent triples.

## Properties and schemes

Each property label is its key split at capitals in lower case, except `costPerUnit` (“per unit”).
Each clause below defines the named predicate. The tables above give its subject and value paths.

| Subject | Property definitions |
| --- | --- |
| Item or offer | identifiedBy links to an assigned item code. |
| ItemIdentifier | identifierText preserves the exact code. identifierKind names its issuing system. issuedBy names the assigning organization when known. identifierKey gives the normalized match text. |
| Item | description gives free text. itemCategory groups by stock purpose. baseUnit gives the counting unit. reorderPoint gives the replenishment threshold. lifecycleState gives current use status. discontinuedOn gives the day stocking stopped. trackingMethod gives how stock is distinguished. taggedWith links to a filing word. firstReceivedOn gives the earliest recorded receipt day. length, width and height give the respective linear extents. |
| VendorItem | offeredItem names the item supplied. vendorName preserves the supplier's text name. unitPrice gives the asking amount for one unit. leadTime gives the order-to-delivery interval. isPreferred states whether this is the usual source. |
| CostObservation | costOf names the item costed. costAmount gives the monetary value. costPerUnit names the denominator unit. costBasis classifies how the figure was obtained. |
| MoneyAmount | minorUnits counts units of size ten to the negative scale. minorUnitScale gives decimal places. currency names the monetary unit. |
| QuantityValue and UnitOfMeasure | numericValue gives the decimal magnitude. unit names what it counts. hasDimension relates a unit to the aspect measured. |
| StockPosition | forItem names the item counted. positionBasis classifies the source of the position. asOf gives the reporting instant from the confirmation. reportedIn links to the confirmation IRI with no declared range. hasMeasure names a constituent measurement statement. |
| InventoryMeasure | measureKind says what was counted. hasQuantity links to the measured value with unit. |

Use [10](10-taxonomies.md) sections 4.3–4.7 and the named scheme rows for concept labels and
definitions restricted to the codes below. For onHand use the definition below, which allows the
tenant-wide reporting scope of decision 76 without asserting a physical count. Scheme labels are their keys split at capitals without “Scheme”.
No broader concepts. No additional tenant lists.

| Scheme | Meaning and selected notations |
| --- | --- |
| ItemCategoryScheme | Stock purpose — raw-materials, components, finished-goods, packaging, supplies |
| ItemLifecycleScheme | Use status — active, inactive, discontinued, mapped explicitly from Active, Inactive, Discontinued |
| TrackingMethodScheme | How stock is distinguished — lot, untracked |
| IdentifierKindScheme | Issuing system — sku, vendorSku |
| UnitOfMeasureCodeScheme | Units on the wire — EA, BX, KG, M, L, cm, in. BX is a PackagingUnit, the others UnitOfMeasure. |
| MeasurementDimensionScheme | Aspect measured — count (EA, BX), mass (KG), length (M, cm, in), volume (L). Each also a gist:Aspect. |
| CostBasisScheme | Origin of a cost — stated, supplied without a known costing method |
| PositionBasisScheme | How stock was obtained — reported, supplied by the confirmation |
| InventoryMeasureKindScheme | Meaning of a stock quantity — onHand (On hand), the quantity reported present within the position’s scope |

The two fixed individuals are day (Day, a UnitOfMeasure for a lead time of
one day, outside the seven wire codes) and USD (US dollar, the Currency of one US dollar). No unit conversion
or pack size is implied. Keep definitions and fixed values in the typed source after acceptance.

## Recorded choices

[The brief](../BRIEF.md) corrects the original count to 18 after [decision 90](../DECISIONS.md) settled
punctuation. XRR-0266 and XRR0266 remain distinct match keys. Decision 66 waits for a bill of materials,
absent here. Round 1 settled 49, 88 and 76. Round 2 settled 48, 74 and 59. Round 3 settled 60, 61 and 62.
Round 4 settled 65, 63, 50 and 51. Round 5 settled 54, 55, 64 and 92.
The proposed vocabulary still requires explicit acceptance.

| Decision | Concrete choice and consequence | Alternative |
| --- | --- | --- |
| [49 answered](../decisions/2026-12-15-gate-11-validates-encoded-stored-items.md) | Validate the 155 encoded store reads with tenant and confirmation beside them. | Raw D1 columns would test a different boundary and require changing the proof. |
| [48 answered](../decisions/2026-12-15-stored-item-alone-targets-the-item-class.md) | Only StoredItem targets the crate's class. Refuse ambiguous stored markers. | Target both forms, risking closed-shape rejection of storage fields, or target neither and lose coverage. |
| [88 answered](../decisions/2026-12-15-both-catalog-costs-bind-to-usd.md) | Explicitly bind both cost fields to USD in the typed record lift. The bolt's 35.82 and Tidewater's 3.87 then have known currency. | Omit ungrounded amounts and reopen V01/V02 until currency exists. No tenant setting exists. |
| [76 answered](../decisions/2026-12-15-confirmed-on-hand-is-tenant-wide.md) | Treat 3911 BX as reported across org_prairie at the Confirmed event's at. Scope by tenant, item, whole tenant, instant, reported basis and batch. Use inTenant and a whole-tenant scope in the position key, never atLocation. | Defer quantityOnHand with an explicit coverage gap. Moving data changes the app. |
| [74 answered](../decisions/2026-12-15-inventory-measures-point-to-quantities.md) | Distinguish each position's onHand statement from its value. Two positions can state the same 3911 BX. | A QuantityValue subtype conflates position and value identity. |
| [59 answered](../decisions/2026-12-15-catalog-money-uses-scale-four.md) | Encode 35.82 as 358200 and 3.87 as 38700 at scale 4 using exact digits. 0.0125 survives as 125. | Exact decimal plus currency is viable. Cents alone would round. |
| [60 answered](../decisions/2026-12-15-imported-item-costs-have-a-stated-basis.md) | Mark 4.58 per BX as stated. | Leave basis unknown. Neither actual nor standard is documented. |
| [62 answered](../decisions/2026-12-15-currency-and-stock-units-are-disjoint.md) | Currency and local UnitOfMeasure are disjoint siblings under gist:UnitOfMeasure. USD is a Currency. | Use an unparented currency or a code scheme alone. |
| [61 answered](../decisions/2026-12-15-catalog-unit-codes-name-typed-units.md) | Use codes and typed units together. 3911 BX counts boxes, with no inferred number of pieces. | Class-only or scheme-only loses code checks or typed units. |
| [63 answered](../decisions/2026-12-15-unit-code-m-means-metre.md) | Interpret M as metre, as in sample line 16, CJH-7015, 2696 M. | Leave M unresolved pending another meaning. |
| [50 answered](../decisions/2026-12-15-shared-numeric-values-use-decimal.md) | For mixed numericValue use xsd:decimal with integer digits for counts and shortest round-trip non-exponent decimals for 97.4, 6.9, 4.4. Standalone floats use double. Match shape to property. | All decimals or wait for explicit field datatypes. |
| [51 answered](../decisions/2026-12-15-iso-days-project-as-dates.md) | Type encoded "2025-02-26" as xsd:date with an explicit IsoDate format annotation. Review the intended schema metadata diff separately. | Keep patterned strings and forgo native date comparisons. |
| [54 answered](../decisions/2026-12-15-reimports-match-by-scoped-sku-then-source.md) | Match XRR-0266 by tenant-scoped skuKey. Only if a wider fixture lacks a SKU, try a scoped source record id, then human review. | SKU only leaves no-SKU cases unresolved. Source id only misses current matching. |
| [55 answered](../decisions/2026-12-15-recoding-preserves-item-identity.md) | Preserve the tenant/id if a wider model recodes the crate. Keep the app's immutable SKU rule. | Make SKU immutable throughout the ontology. |
| [64 answered](../decisions/2026-12-15-each-vendor-offer-has-its-own-node.md) | Represent Acme and Tidewater as separate offers, even if two offers later share a name. | Flatten into item fields and lose the association of price and lead time. |
| [65 answered](../decisions/2026-12-15-inventory-items-form-a-subclass.md) | Classify the crate as an instance of InventoryItemSpecification under ItemSpecification. Leave other kinds uninstantiated and outside this release. | A kind scheme alone cannot express different stock structures. |
| [92 answered](../decisions/2026-12-15-inventory-items-inherit-through-item-specification.md) | Give the inventory class just ItemSpecification as identity-bearing parent. | A second gist specification parent requires revisiting the one-parent rule. |

The acceptance decision should identify this revision of the register. Existing terms retain their earlier ratification.
