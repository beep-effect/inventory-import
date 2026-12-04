---
type: Research
title: Effect filter audit of apps and catalog
description: Scope, candidate dispositions and behavioral checks for the application and catalog packages.
---

# Effect filter audit of apps and catalog

## Provenance and denominator

- Worktree branch `refactor/effect-filter-idioms`, base `63467f26d5b78d612fc5a41a309ff8fc7c27078a`. The lane was clean at intake. Other contributors owned changes outside the lane in the same worktree.
- `git ls-files -- apps packages/catalog` returned 1,518 tracked regular files. The table counts all files, including tests, fixtures, binaries, generated snapshots and ledgers.
- Parsed all 1,283 JavaScript and TypeScript files with the installed Oxc parser. There were 410 script files under test directories. Ran tracked-text searches across the full scope and checked tool-owned config patterns separately. The 235 other files include 93 ledger files, config, migrations, documentation and fixture data. Fixture contents, vendored code outside the lane and generated records carry no candidate changes.
- Tested API contracts against the installed Effect 4.2.0 implementation. The filter adapter consumes one item, while `A.filterMap` also supplies an index. A failed `Match.whenFilter` leaves the original input for the next case. `PathFilter.select` takes paths relative to its root and has explicit dot and directory semantics.

| Directory | Tracked files |
| --- | ---: |
| apps/inventory | 323 |
| apps/model | 68 |
| apps/taxonomy | 25 |
| packages/catalog/contract | 161 |
| packages/catalog/domain | 407 |
| packages/catalog/host | 116 |
| packages/catalog/web | 418 |
| Total | 1,518 |

## Search families and reconciliation

The structural scan counted overlapping candidate signals. Parser signals include regex execution, string match and schema decode calls. Branch signals include Option and Result branching. Path signals include directory listings, globs, stat, relative paths and related pathname calls. Text searches for imports, path separators and suffixes also covered configuration and comments. Call counts alone do not imply a violation.

| Signal | Base calls | Final calls | Base files |
| --- | ---: | ---: | ---: |
| Direct `A.getSomes(A.map(...))` | 67 | 7 | 45 |
| Other `A.getSomes` calls | 24 | 24 | 17 |
| `A.getSuccesses` | 2 | 2 | 2 |
| `A.filterMap` | 19 | 87 | 9 |
| Array or unclassified `flatMap` calls | 188 | 180 | 103 |
| Filter inside map or map inside filter | 123 | 114 | 78 |
| Branch extraction signals | 1,661 | 1,652 | 376 |
| Parser signals | 169 | 167 | 94 |
| Matching cases named `Match.when*` | 0 | 9 | 0 |
| File and path calls | 42 | 42 | 18 |
| Prefix, suffix and membership calls | 200 | 200 | 85 |
| Loop-local pushes | 45 | 45 | 18 |

The direct-call census resolves 59 sites to `A.filterMap`, one first-capture site to `A.findFirst`, and seven retained sites. The eight singleton-array removals and the piped initials extractor account for the remaining nine added array filters.

## Direct collection candidates at the base revision

| Location at `63467f26d` | Decision |
| --- | --- |
| `apps/inventory/cli/src/commands/Db/Migrate.rules.ts:163` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/cli/test/Migrate.test.ts:395` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/src/api/v1/Document.rules.ts:89` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/src/build/ReachableSources.service.ts:195` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/src/build/ReachableSources.service.ts:289` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/src/build/ReachableSources.service.ts:291` | Use the Option overload of `A.findFirst` for the first defined capture. |
| `apps/inventory/src/server/Models.service.ts:147` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/test/server/Correlation.slow.test.ts:40` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/test/server/Security.test.ts:433` | Use `A.filterMap` with a unary Option reader. |
| `apps/inventory/test/web/Telemetry/modelTrace.test.ts:192` | Use `A.filterMap` with a unary Option reader. |
| `apps/taxonomy/src/Explorer.rules.ts:46` | Use `A.filterMap` with a unary Option reader. |
| `apps/taxonomy/src/Graph.component.ts:261` | Use `A.filterMap` with a unary Option reader. |
| `apps/taxonomy/src/Graph.rules.ts:32` | Use `A.filterMap` with a unary Option reader. |
| `apps/taxonomy/src/Graph.rules.ts:39` | Use `A.filterMap` with a unary Option reader. |
| `apps/taxonomy/src/Graph.rules.ts:46` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Catalog.memory.ts:308` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Catalog.memory.ts:612` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Confirm/ConfirmChanged.rules.ts:89` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Confirm/ConfirmChanged.rules.ts:103` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Draft/DraftRows.projection.ts:380` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Draft/DraftRows.projection.ts:754` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Draft/DraftRows.projection.ts:810` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Imports.handler.ts:504` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Imports.handler.ts:1522` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:697` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:705` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:781` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:973` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:979` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:1684` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Rematch.rules.ts:1720` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Import/Waited.rules.ts:430` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Item/CreateItems.saga.ts:207` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Item/ItemRowStore.memory.ts:285` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:316` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Review/Mapping.rules.ts:61` | The exported dual `keepSome` passes an index and uses native array `map` callback semantics. Its public callback contract stays in place. |
| `packages/catalog/domain/src/Review/Mapping.rules.ts:173` | The exported dual `keepSome` passes an index and uses native array `map` callback semantics. Its public callback contract stays in place. |
| `packages/catalog/domain/src/Review/Review.rules.ts:1137` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Staging/Upload.rules.ts:75` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Suggestion/Suggest.rules.ts:181` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/Suggestion/Suggest.rules.ts:206` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/internal/memoryConfirms.ts:144` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/internal/memoryConfirms.ts:182` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/internal/memoryConfirms.ts:254` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/internal/memoryConfirms.ts:314` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/src/internal/memorySteps.ts:778` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/test/Proving.test.ts:68` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/domain/test/ReviewFold.property.test.ts:222` | The property test builds its expectation with an independent Option-based reference calculation. |
| `packages/catalog/host/src/ItemStore.adapter.ts:599` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/host/src/SuggestionStore.adapter.ts:138` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/host/src/internal/importRows.ts:336` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/host/src/internal/importTakeBack.ts:252` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/host/test/CatalogTables.test.ts:79` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Draft/Draft.runtime.ts:508` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Draft/DraftHolds.rules.ts:199` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Draft/ReviewActStorage.rules.ts:117` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Items/ItemText.rules.ts:146` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Review/LiveReview.atoms.ts:242` | The callback reads reactive wording through the atom getter only after an eligible refusal. |
| `packages/catalog/web/src/Review/ReviewBody.component.tsx:266` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Review/ReviewDraft.atoms.ts:662` | The callback reads reactive wording through the atom getter for each attempted line. |
| `packages/catalog/web/src/Review/ReviewStep.atoms.ts:65` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/src/Review/WhyFlagged.component.tsx:48` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/test/Review/ItemImport.test.ts:327` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/test/Review/ReviewRules.test.ts:84` | Use `A.filterMap` with a unary Option reader. |
| `packages/catalog/web/test/support/reviewModelFold.ts:257` | The reference model remains independent of the implementation's extraction shape. |
| `packages/catalog/web/test/support/reviewModelFold.ts:341` | The reference model remains independent of the implementation's extraction shape. |
| `packages/catalog/web/test/support/reviewModelFold.ts:678` | The reference model remains independent of the implementation's extraction shape. |

## Additional accepted collection shapes

| Location at the base revision | Decision |
| --- | --- |
| `apps/inventory/src/web/Shell/values/Initials.value.ts:29` | Fuse piped `A.map` and `A.getSomes`, keeping truncation, case conversion and whitespace handling in their existing stages. |
| `apps/inventory/src/web/Runtime/Form.rules.ts:32` | Adapt the Option reader without materializing one array per field. |
| `apps/inventory/test/server/ImportBatchStore.slow.test.ts:636` | Use the existing unary `batchLineId` reader on places in their existing order. |
| `packages/catalog/contract/src/Import/values/RowDecision.value.ts:140` | Keep field order while avoiding temporary arrays for individual edits. |
| `packages/catalog/domain/src/Confirm/ConfirmPress.rules.ts:171` | Keep only named replacement targets using the existing eligibility check and tuple reader. |
| `packages/catalog/domain/src/Import/values/StoredDecisions.value.ts:118` | Build saved-editor entries without optional singleton arrays. |
| `packages/catalog/web/src/Draft/DraftPresses.rules.ts:81` | Extract a stray draft's saved decision in the existing record order. |
| `packages/catalog/web/test/Review/reviewHonesty.test.ts:196,410` | Read item Options directly while keeping the assertions intact. |

The 24 other `A.getSomes` calls consume already-produced Options, distinct fixed alternatives, aligned pairs through `zipWith`, or indexed upload chunk reads. `RetryQueuedReviewAct.rules.ts:112` decodes the contiguous prefix before deciding whether the read was complete. The two `A.getSuccesses` calls consume existing Results. In the table assistant those Results also carry the original too-long search diagnostic. Existing Result readers already using `A.filterMap` stay in place. Keep compaction of already-formed records of Options with `R.getSomes`, simple boolean narrowing, true one-to-many flattening and indexed singleton logic whose current shape is clear. The index-sensitive vendor proposal uses the existing `keepSome` in `Review/internal/proposals.ts:491`. The filter by alternating position in `host/src/internal/importRows.ts:338` stays before its unary reader.

## Ordered parser decisions

| Location at the base revision | Decision |
| --- | --- |
| `packages/catalog/domain/src/Review/CellReading.rules.ts:759` | Use three ordered `whenFilter` cases for numeric, day-first written and month-first written forms. Preserve year expansion, equivalent readings collapsed to one, both valid numeric readings, and the invalid-date fallback. |
| `packages/catalog/domain/src/Assistant/TableView.rules.ts:249` | Pass captures to ordered handlers. Preserve clear-first precedence and sort and hide as terminal cases once their syntax matches. A show clause only claims the input if it resolves a column so it can fall through to a row filter. Keep the outer search-length diagnostics and fallback. |
| `apps/inventory/src/api/v1/Document.rules.ts:149` | Keep sequential component-name normalization. The second phase consumes the output of the first phase. |
| `apps/taxonomy/src/Explorer.rules.ts:48` | Keep exact-match provenance explicit through the exact and partial text reads. The extraction pass was migrated independently. |
| `packages/catalog/web/src/Assistant/Conversation.browser.ts:93` | Keep versioned stored data decodes as a concise Option fallback that already consumes the parsed result once. |
| `packages/catalog/web/src/Review/CellDrafts.rules.ts:159` | Keep the Option fallback between quoted and unquoted unit cost captures. Both produce the same value and need no branch handler. |
| `packages/catalog/domain/src/Review/CellReading.rules.ts:588` and `packages/catalog/domain/src/Review/internal/faults.ts:148` | Keep field-specific diagnostic handling and union dispatch. |
| `packages/catalog/web/src/Reading/SpreadsheetReader.rules.ts:140` | Keep the archive and binary signature checks, with distinct refusal messages and the existing owning union matcher. |

## Filesystem selection

No migration qualified. The selected predicates are short or are governed by another matching contract.

| Location at the base revision | Reason |
| --- | --- |
| `apps/inventory/cli/src/commands/Db/Migrations.service.ts:85,170,299` | Keep root-owned filesystem globbing for table discovery, strict migration directory names, and immediate regular SQLite files whose basename is different from `metadata.sqlite`. Studio's exclusion and one suffix plus explicit file type are visible together. |
| `apps/inventory/src/build/ReachableSources.service.ts:195,251,271` | Package export keys implement Node-style wildcard precedence, not a filesystem policy. Dependency traversal uses literal exclusions, skips a fixed group of asset suffixes, and preserves its existing app-root string-prefix and workspace directory-boundary semantics. |
| `apps/inventory/cli/src/commands/Build/Identity.command.ts:76,82` | Build identification checks for a specific child file and collects an immediate directory's JavaScript entries with a simple suffix test. |
| `apps/inventory/cli/src/commands/Auth/AuthSchema.command.ts:60` and `apps/inventory/cli/src/commands/Parity/Record.command.ts:64` | Keep single-directory listing and selection based on the existing direct names. |
| `packages/catalog/host/test/CatalogTables.test.ts:30` | The test lists one directory and keeps a single suffix. |
| `apps/inventory/vite.config.ts:131,198`, `apps/inventory/vitest.slow.config.ts:75` and workspace Vitest and TypeScript configs | The predicates match module identifiers or existing tool-owned include/exclude syntax. Vite statically expands `import.meta.glob` in reader and theme tests. |
| `apps/inventory/test/stack/Stack.slow.test.ts:446`, `apps/inventory/test/server/ItemRowStore.slow.test.ts:306` | A test checks for a reported SQLite artifact by substring/suffix. Organization-prefixed object-store keys are namespaces. Neither defines a root-relative traversal policy. |

The commits, repository-wide changed check and publication gates are coordinated by the owner of the shared worktree.

## Verification

Package type checks passed for inventory, taxonomy, catalog contract, catalog domain, catalog host and catalog web. Formatting, Oxlint and whitespace checks passed for all 53 changed files.

| Suite | Files passed | Tests passed |
| --- | ---: | ---: |
| Inventory fast | 49 | 288 |
| Inventory targeted slow, Correlation and ImportBatchStore | 2 | 6 |
| Taxonomy | 1 | 1 |
| Catalog contract | 28 | 378 |
| Catalog domain fast | 69 | 664 |
| Catalog date and table assistant tests after the final date signature adjustment | 2 | 19 |
| Catalog host | 22 | 211 |
| Catalog host targeted D1 suggestions, including legacy stored bases | 1 | 4 |
| Catalog web fast before the last draft and review edits | 90 | 710 |
| Catalog web focused draft and review suite after those edits | 30 | 335 |

The worktree-local Traits MCP assessed all 53 changed files. It emitted findings on 14 files. Reviewed the five inconclusive collection excerpts against the extraction census and retained their existing noncandidate behavior. Reported violations concerned existing schema ownership, default or union behavior. The final date file recheck repeated the existing default finding in the unchanged vendor-reading excerpt at line 401. No confirmed finding called for another change within the three approved traits.

No lane commit was made while other lanes were editing the shared checkout. The repository-wide changed and publication gates are integration work. No browser or hosted checks were run in this lane.

## Integration follow-up

A second search of record-shaped collections found three direct `R.getSomes(R.map(...))` sites. In the catalog web Draft module, `decisionsIn` uses a unary Option reader with `R.filterMap`. In `mine` and `over`, keyed Result callbacks preserve row identifiers, ordered overlays and a present row whose decision is itself absent. The two ordered-parsing helpers also received their final signatures in integration.
