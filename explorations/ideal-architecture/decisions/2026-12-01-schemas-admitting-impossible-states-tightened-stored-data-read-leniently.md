---
type: Decision
title: "Schemas that admit states the code never builds are tightened, stored data read leniently"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts#offersWhatItsTypeAllows
  - packages/catalog/contract/test/ColumnCatalog.test.ts
  - packages/catalog/domain/src/values/SpreadsheetTable.value.ts#SpreadsheetTable
---

**Decision:** 12 findings where a published or stored schema accepts combinations the code never builds, for example ReviewRegion.schema.ts:509: a Problem can carry a fix and choices at once, which its own description rules out. A ReviewRow can be both stored and blocked. One group act can keep and leave out the same row (:879). A catalog column can list values or operators its type cannot have, or repeat an id (CatalogColumn.value.ts:23, ColumnCatalog.value.ts:12). A table can be kind csv with an xlsx format (SpreadsheetTable.value.ts:36). A stored assistant conversation entry can mix outcomes. Nothing the person does today produces these. Tighten? Held by the package quality loop; shortlist round 5 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Bad states").

**Answer:** Tighten, read stored leniently. Each becomes tagged cases or a check, with the field names kept. Stored data (saved conversations, old rows) keeps reading, with today's precedence made explicit. RowView and FilterChange wait: one is derived and costly, the other is already refused in words. I chose; the agent recommended the same.

**Why:** Each schema says only what the code builds (SF-6: tagged cases, not flags beside data), while saved conversations and old rows keep opening; RowView and FilterChange wait. Rejected: Tighten all now (Includes RowView and FilterChange, which costs more contract churn now); Leave as is (The schemas keep admitting the impossible states).

**Where:** `packages/review/src/ReviewRegion.schema.ts:509-571`, `packages/review/src/ReviewRegion.schema.ts:602-672`, `packages/review/src/ReviewRegion.schema.ts:879-900`, `packages/review/src/ReviewRegion.schema.ts:1418-1471`, `packages/review/src/ReviewRegion.schema.ts:1060-1103`, `packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts:26`, `packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts:23`, `packages/catalog/contract/src/Assistant/values/ColumnCatalog.value.ts:12`, `packages/catalog/contract/src/Assistant/values/ViewChange.value.ts:43`, `packages/catalog/domain/src/values/SpreadsheetTable.value.ts:36`, `packages/catalog/web/src/Conversation.state.ts:51`, `packages/catalog/web/src/internal/protocol.ts:82`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
