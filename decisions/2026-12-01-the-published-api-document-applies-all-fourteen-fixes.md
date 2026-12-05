---
type: Decision
title: "The published API document applies all 14 fixes, and page numbers are digits only"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/test/CatalogOpenApi.test.ts
  - packages/catalog/contract/src/Catalog.contract.ts#DigitsNumber
  - packages/foundation/modeling/schema/src/Wire.schema.ts#absentAsNone
---

**Decision:** 14 findings in the published API document (OpenAPI), none changing what the app itself sends, for example SessionState.read.ts:111. Session, people and import fields show no description, because the annotation sits after a default (MappingChoice.value.ts:21) or is dropped by a wrapper (Wire.schema.ts:65). The decisions example shows the decoded shape, not the wire's (DecisionDelta.value.ts:39). 'default: []' is advertised on fields that stay required. List caps of 5 and 50 are described but not set. page and perPage accept '0x10' and '1e2', though they are described as digits (Catalog.contract.ts:273). Apply? Held by the package quality loop; shortlist round 5 ([shortlist](../goals/package-quality-loop/shortlist.md), "API document").

**Answer:** Apply all 14. Descriptions restored, examples in the wire shape, caps set, and page and perPage digits only, with a 400 otherwise. The app's own links always write digits. I chose; the agent recommended the same.

**Why:** Outside callers read a complete, true document: every field described, examples in the wire shape, caps set; the app's own links already write digits. Rejected: Descriptions only (Skip the three that refuse input (caps, page digits)); Leave as is (The published document stays incomplete).

**Where:** `packages/access/contract/src/Session/SessionState.read.ts:111 (features at 60`, `packages/access/contract/src/Session/SessionState.read.ts:60`, `packages/access/contract/src/Session/values/Membership.value.ts:29`, `packages/access/contract/src/People/values/AddPersonProblem.value.ts:49`, `packages/access/contract/src/People/People.payload.ts:29 and :47`, `packages/access/contract/src/People/People.payload.ts:64`, `packages/catalog/contract/src/Import/values/MappingChoice.value.ts:21`, `packages/catalog/contract/src/Catalog.contract.ts:196`, `packages/catalog/contract/src/Import/values/RowDecision.value.ts:63 (flags 63-90)`, `packages/catalog/contract/src/Import/values/DecisionDelta.value.ts:39`, `packages/catalog/contract/src/Import/Import.read.ts:67 (suggestions`, `packages/catalog/contract/src/Import/Import.read.ts:186 (views) and :212 (imports)`, `packages/catalog/contract/src/Catalog.contract.ts:273 (page)`, `packages/kernel/src/Wire.schema.ts:62-72`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
