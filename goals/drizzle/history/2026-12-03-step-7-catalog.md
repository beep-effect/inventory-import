---
type: History
title: "Step 7: catalog's tables as stored"
description: "The catalog declarations against migrations 0001 through 0014, their owners, SQLite-only details, and the local D1 checks."
from: goals/drizzle
---

# Catalog after migration 0014

The fourteen migrations leave 35 ordinary application tables. Catalog owns 25, access owns nine and usage owns one. SQLite also creates five shadow tables for the catalog's FTS5 virtual table.

| Context | Stored tables |
| --- | --- |
| Access | `user`, `session`, `account`, `verification`, `invitation`, `rateLimit`, `organization`, `member`, `activity` |
| Usage | `modelCall` (unused, scheduled for removal in Alchemy uptake move 7) |
| Catalog, SQL only | `itemSearch` (FTS5), `itemSearch_data`, `itemSearch_idx`, `itemSearch_content`, `itemSearch_docsize`, `itemSearch_config` |
| Catalog, declared in catalog-host | `confirmPlan`, `confirmPlanPiece`, `importBatch`, `importBatchRow`, `importChange`, `importChangeRow`, `importChunk`, `importDecision`, `importDecisionHistory`, `importDraft`, `importDraftFact`, `importDraftTakenBack`, `importFileRow`, `importLineRow`, `importOutcome`, `importOutcomeRow`, `importReplaced`, `importSuggestion`, `importUpload`, `importUploadChunk`, `importWriteList`, `item`, `itemRow`, `itemRowCopy`, `projectionMarker` |

Each catalog table has one exact package entry. Across the 25 declarations there are 276 columns, 31 literal defaults, 49 foreign keys, 19 named indexes, three composite unique constraints and 48 stored checks. Migration 0008 replaced both `item` and `importReplaced`. Neither temporary name survives. The columns added by later migrations remain in their stored positions.

## Alchemy domain uptake

The move 3 brief retires `importDraft.revision` and `importDecision.savedRevision` once the event-based flow takes over. Both columns still exist at 0014 and both are declared here. Move 3 already introduced the projection tables alongside the legacy tables. The decision for move 4 moves the Items reader to the projection's version and fields. The later Result cutover likewise uses the batch projection's tables. Move 5 keeps upload pieces on D1. Move 8 (catalog-47) plans to retire D1’s `importSuggestion` in favor of one suggestions table per import in a Durable Object. Those cutovers do not change the owner or shape **at 0014**. No future schema or ownership was inferred here. The usage plan explicitly assigns the retirement of `modelCall` to move 7. [Item projection decision](../../../explorations/alchemy-domain/decisions/2026-11-29-move-3-which-tables-item-rows-writes.md), [batch projection decision](../../../explorations/alchemy-domain/decisions/2026-11-30-import-batches-writes-tables-of-its-own.md), [uptake plan](../../alchemy-domain-uptake/PLAN.md), [“What each table becomes”](../../../explorations/alchemy-domain/BRIEF.md#what-each-table-becomes).

## What the declaration and the database spell differently

- All 25 tables use `TEXT` and/or `INTEGER`. The Drizzle builders spell these in lowercase. The shape comparison normalizes type case. Every default here is a number or quoted text literal. No catalog column is generated and no ordinary catalog table has `WITHOUT ROWID`.
- The migrations store every check unnamed. Drizzle requires a name and emits a table constraint even for a stored column check. The test compares all conditions and separately requires every stored name to be absent. Step 12 must preserve those conditions and can put the following names into the database only through its reviewed rebuilds.

| Table | Names in the declaration |
| --- | --- |
| `confirmPlan` | `confirmPlan_stagedAt_count`, `confirmPlan_kept_bit` |
| `confirmPlanPiece` | `confirmPlanPiece_kind_known`, `confirmPlanPiece_position_count` |
| `importBatch` | `importBatch_takeBackId_together` |
| `importBatchRow` | `importBatchRow_created_count`, `importBatchRow_updated_count`, `importBatchRow_already_count`, `importBatchRow_notImported_count`, `importBatchRow_removed_count`, `importBatchRow_restored_count`, `importBatchRow_kept_count`, `importBatchRow_created_together`, `importBatchRow_takeBackId_together`, `importBatchRow_removed_together` |
| `importChange` | `importChange_source_known`, `importChange_decidedBy_known`, `importChange_confidence_known` |
| `importChangeRow` | `importChangeRow_rowNumber_count`, `importChangeRow_part_count` |
| `importDraft` | `importDraft_status_known`, `importDraft_draftStanding_known` |
| `importDraftFact` | `importDraftFact_kind_known` |
| `importOutcome` | `importOutcome_outcome_known`, `importOutcome_decidedBy_known` |
| `importOutcomeRow` | `importOutcomeRow_rowNumber_count`, `importOutcomeRow_part_count`, `importOutcomeRow_outcome_known` |
| `importReplaced` | `importReplaced_unitCost_decimal`, `importReplaced_restored_bit` |
| `importSuggestion` | `importSuggestion_kind_known`, `importSuggestion_madeBy_known`, `importSuggestion_confidence_known` |
| `importWriteList` | `importWriteList_list_known` |
| `item` | `item_sku_format`, `item_skuKey_matches`, `item_category_known`, `item_uom_known`, `item_unitCost_decimal`, `item_quantityOnHand_count`, `item_reorderPoint_count`, `item_isActive_bit`, `item_lotTracked_bit`, `item_revision_count`, `item_discontinuedOn_inactive` |
| `itemRow` | `itemRow_sourceRow_count`, `itemRow_sourcePart_count` |
| `itemRowCopy` | `itemRowCopy_restored_bit` |

- `item`, `importUpload` and `importSuggestion` have unnamed composite UNIQUE constraints. Drizzle supplies names. The comparison uses the ordered columns of each constraint.
- `confirmPlanPiece` references `confirmPlan(organizationId, commandId)` with `ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED`. Drizzle declares the referenced columns and cascade. Only the migration declares deferral. SQLite's FK pragma omits the timing, so the slow test also checks the stored DDL. A rebuild must preserve this clause because staging writes the pieces before the header.
- `confirmPlanExpiry` is a partial index on `confirmPlan` with `WHERE kept = 0`. Its predicate is declared and compared. `confirmPlanGeneration` assigns the generation after an insert and stays in the migration.
- `item_org_sku` uses `sku COLLATE NOCASE` as its middle index part. Drizzle expresses this part as SQL. The comparison reads it as the column and its collation. Descending parts on `importChange`, `importDecisionHistory`, `importDraft` and `importLineRow` are likewise compared as ordered columns. Catalog has no independent expression index.
- The FTS tokenizer, the five SQLite-owned shadow tables and the three `item_search_*` triggers remain under the migration. Step 8 must use the file-based baseline and account for the usage table and SQL-only objects separately. A generated rebuild would lose the FK timing and triggers.

## Verification

`CatalogTables.test.ts` discovers the files, checks their exact public entries and export names, checks every column key against the stored name and runs `misnamedChecks`. `CatalogTables.slow.test.ts` counts the complete migrated table inventory and checks FK deferral in the stored SQL, compares every declared shape on local workerd, and sends one complete fixture per table through a Drizzle insert and select. Every stored column is compared before the reader decodes its projection. `CatalogRows.property.test.ts` exercises the internal row schemas. The shared D1 shape readers already cover the collation, partial predicate and defaults.

Catalog-host passed 97 fast tests in 12 files and 43 slow tests in nine files. The new suites contribute four file and naming tests, 13 schema properties (50 generated cases per schema), and three migrated-D1 tests. Both catalog-host TypeScript profiles passed. Wrangler used a worktree-local configuration directory because its default registry is read-only in this environment. No deployed database, UI flow, drizzle-kit snapshot or later rebuild was exercised.

## Review round one

| Finding | Change and evidence |
| --- | --- |
| A1 / B1 | The orchestrator owns the fresh-database sample import through Confirm and the on-screen count of 155 items. That acceptance run is outstanding. |
| A2 | Both shape readers pass the table's column names when normalizing a CHECK or partial-index predicate. The take-back regression in `StoredTable.test.ts` compares a predicate using quoted column names with its unquoted form, then changes both `IS NULL` tests to `IS "NULL"`. The last comparison used to equate the predicates and now distinguishes them. |
| A3 | `CatalogTables.slow.test.ts` inserts a plan piece first and its header second in one D1 batch, then reads back both complete rows. The test failed with a foreign-key error against a temporary copy of the migrations with immediate enforcement. It passed on the repository migrations. |
| A4 / B3 | `importChangeRow` requires a positive integer row number and a natural part. `CatalogRows.test.ts` rejects row zero and part minus one independently and accepts row one, part zero. |
| A5 | `misnamedChecks` reports duplicate names and requires the named column in the predicate. Two regressions in `DrizzleCheck.test.ts` cover a repeated name and a UOM check that mentions SKU only in a literal and a comment. The catalog suite also checks every actual declaration. |
| B2 | The batch codec enforces all four confirm counts together, the three take-back stamp fields together, and all three take-back counts together only with a stamp. `CatalogRows.test.ts` removes each group member in turn, checks counts without a stamp, accepts open and completed groups, and exercises the two optional actor fields independently. |
| B4 | The stored write-list row dispatches on the six writer list names and uses the same piece codecs as the writer. `CatalogRows.test.ts` decodes and re-encodes a valid stored piece for each list and rejects `[false]` for each, including `keys`. |
| B5 | The change row uses the contract's `Field` and checks that the outer field and method match the decoded JSON. `CatalogRows.test.ts` rejects an unknown field, a different known field, and a different known method independently. |
| B6 | The plan store and row schema share `PieceKind` and the payload codecs. The row union maps every kind to its matching member, checked by TypeScript. `CatalogRows.test.ts` checks key descriptions on both cases. `CatalogRows.property.test.ts` exercises the union, and the migrated D1 suite reads a stored piece. |
| B7 | The projection marker describes its stored `importId` as the item key for ItemRows and the import ID for DraftRows and ImportBatches. `CatalogRows.test.ts` reads that description from the key. |

Before the fixes, the focused driver tests had three failures and the catalog row examples had 24. The foreign-key negative control ran separately against local workerd. The generated batch and change rows now draw values that satisfy the same relationships as the checked fixtures.

## Seen on screen

On a fresh local database (plain Vite on port 5178, `db migrate` applied, signed in as Dana Whitfield), after the review
fixes and with `main` merged in:

- Clicked "Use items_messy.csv". Review read "200 rows read · 20 values fixed for you", Needs a decision 24, Cannot
  import 21, Ready 155, All 200, and the button "Import 155, skip 45".
- Clicked it. The confirmation read "Import 155 items?" with "Download the 45 rows not imported (CSV)".
- Clicked "Import 155 items". Result read "Imported items_messy.csv", Not imported 45, Imported 155, Already there 0,
  All 200, with "Take back this import".
- "View items" read "155 items", the first row Brass Washer M6, AAT-7076, $26.99, 2,455 BX.

Not seen on screen: "Suggest fixes" (no model key in this copy, so the suggestion store's adapter was not driven from
the screen; its statements are compared by the review and run by the package's tests), a take-back, and a second
import. The browser console showed the catalog model's WebSocket reads closing on plain Vite; whether `main` shows the
same there was not compared.
