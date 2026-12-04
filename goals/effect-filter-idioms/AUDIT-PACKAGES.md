---
type: Research
title: Effect filter audit of the remaining packages
description: Candidate inventory and verification for the package audit outside catalog and tooling.
---

# Scope and method

The baseline is `63467f26d5b78d612fc5a41a309ff8fc7c27078a`. The Git index lists 1,653 paths across 33 package manifests under `packages/` after removing `packages/catalog/` and `packages/tooling/`. There are 1,116 TypeScript or JavaScript files before exclusions. The owned code denominator is 920 files, comprising 592 source and support files, 293 files under `test/`, and 35 config files outside `test/`. The non-code inventory includes 126 remaining JSON or JSONC configuration and data files, 304 ledgers, 14 third-party patch payloads, three generated Turtle projections, and 62 other files. Authored package and test settings were searched for selector policies. Ledgers, lock data, declarative fixtures and patch payloads carry inputs or records rather than local runtime implementations.

The three complete vendor exclusions are `foundation/modeling/schema`, `foundation/modeling/utils` and `foundation/primitive/types`, each marked by its own `vendor.json`. The UI package's `src/components` and `src/hooks` are the registry kit per its `.oxlintrc.kit.json` and the public-surface standard. These vendor exclusions total 224 tracked paths, 196 of them TypeScript. The ontology's `generated/` contains the three committed projections. Its authored `src/Generated.data.ts` constructs their contents and was inspected despite the Traits server exclusion. The repo-owned identity, browser, CSV, XLSX, vocabulary, locale, CLI help, observability, form and UI wrappers stayed in scope. The patches package's authored tests and fixtures stayed in scope.

The census used the scoped Git index for paths, then compared `git grep` results at the baseline and in the worktree. Collection searches covered direct Filter consumers, Option and Result compaction, indexed maps, zero-or-one flat maps, and predicate-plus-extraction patterns. Dispatch searches followed ordered Option and Result branches, regex captures and schema decoders through their handlers and fallbacks. Path searches followed filesystem reads and globs, path-related prefix and suffix checks, and include/exclude config into their consumers. The dispositions below come from reading those call sites and their contracts. The installed Effect 4.2.0 implementation confirms that `A.filterMap` passes the original input index, `Filter.fromPredicateOption` is unary, and `Match.whenFilter` passes the success payload and keeps matching the original input after a rejection.

## Collection and extraction migrations

Paths in the tables are relative to `packages/`.

| File | Symbol or test | Reason |
| --- | --- | --- |
| `access/domain/src/Session/MemberDirectory.port.ts` | In-memory `testAccounts` | Collect accounts with current memberships in request order. |
| `access/domain/test/Rules.test.ts` | Last-admin property, `after` | Keep other candidates and apply the targeted change or removal in one pass. |
| `access/host/src/MemberDirectory.adapter.ts` | `testAccounts` | Collect grouped accounts in requested order and preserve membership order. |
| `access/host/test/AuthTables.test.ts` | `introspected`, table export assertion | Collect table columns or table names from the same ordered exports. |
| `access/web/test/People/AddPerson.form.test.ts` | Valid contract examples | Use the form's Result directly when counting successful examples. Separate diagnostics assertions still exercise invalid values. |
| `access/web/test/Session/Session.storedKeys.test.ts` | Two stale-page stream reads | Extract each present event in one stream operation before taking the first. End-of-stream, interruption and event order stay with the stream. |
| `client/src/Locks.browser.ts` | `heldLocks` | Collect defined lock names in snapshot order. Missing held locks still default to an empty array. |
| `client/src/SayError.rules.ts` | `legacyRequestPaths` | Collect only decoded issues with usable paths. Pathless problems still take the existing fallback. |
| `drivers/better-auth/src/BetterAuth.service.ts` | Route snapshot in the layer | Collect eligible route metadata in one pass. Endpoint eligibility and server-only exclusion still precede route decoding. |
| `drivers/d1/src/D1.test-layer.ts` | `storedShape` unique columns | Collect named key parts after filtering and ordering by SQLite's sequence number. |
| `drivers/d1/src/internal/sqlText.ts` | `withoutComments`, `checksIn`, `indexPartsIn` | Keep the source index when reading the previous comment character or locating commas at depth zero. Collect CHECK expressions in match order, retaining optional names. |
| `foundation/modeling/vocabulary/src/Rules.rules.ts` | `gistAncestors` | Collect mapped upper-ontology parents from the ordered lineage. |
| `foundation/modeling/xlsx/src/Xlsx.ts` | `fromRecords` | Keep the original header index as the cell column and continue omitting missing or blank cells. |
| `foundation/modeling/xlsx/test/Xlsx.property.test.ts` | Date-format round trip | Collect one matching date cell per row in workbook order. |
| `foundation/modeling/xlsx/test/Xlsx.read.test.ts` | Relocated workbook fixture | Relocate the same three exact archive part names in order. |
| `foundation/modeling/xlsx/test/oracle.property.test.ts` | `workbookCells`, `sheetJsCells` | Extract cell payloads while preserving sparse row and column offsets. |
| `foundation/ui-system/form/src/Form.runtime.ts` | `brokenAcross` | Collect cross-field issues in rule order, preserving every returned message and field path. |
| `ontology/src/Constructs.rules.ts` | `allowedTypes` | Collect concept classes before the existing deduplication. |
| `ontology/src/Graph.schema.ts` | `pointsOf` | Iterate the string by code point as before and extract the same numbers. |
| `ontology/src/Pointers.rules.ts` | `recordFindings` subjects and tenants, `propertiesNamed`, `pointerFindings` | Collect the same marks, local curies and enrolled records in their existing order. The diagnostic branches still receive those arrays. |
| `ontology/src/Write.rules.ts` | `writeTurtle` predicate lines | Collect populated lines in projection order. The IRI renderer updates used prefixes in the same order, and the earlier validation still fails with its original reason. |
| `ontology/test/Generated.test.ts` | Stated identity criteria assertion | Collect the criteria of classes with a stated identity in vocabulary order. |
| `ontology/test/Questions.test.ts` | `ties` sort keys | Extract projected values in query key order. |
| `ontology/test/support/coverage.ts` | `namesIn` | Collect code-span captures directly from the ordered match iterable. |
| `review/src/Draft/Confirm.rules.ts` | `result` changes | Collect applied changes in mark entry order, keeping the row outcome logic. |
| `review/src/Region/RegionTable.runtime.ts` | `stops` | Collect open-row and folded-group stops with the existing owning match and order. |
| `review/src/Region/ReviewRegion.runtime.ts` | `stillInGroup`, `subjects` in `makeRegion` | Collect live groups and problem columns, keeping stable array identity when membership stays the same. |

## Ordered extraction

| File | Symbol | Decision and reason |
| --- | --- | --- |
| `client/src/SayError.rules.ts` | `worded` | Migrated four Option readers to `Match.whenFilter`. Priority stays screen refusal, known failure, request problem, installed model refusal, transport, undeclared defect, page failure, then typed reason. The three tag-based handlers retain their owning union matchers. |
| `client/src/SayError.rules.ts` | `problemSaid`, `metOfReason`, `metOf` | Kept. The HTTP shapes are short schema guards and one decoded branch. Transport detection precedes response decoding, while RPC reasons retain their typed matcher. |
| `foundation/ui-system/form/src/Form.rules.ts` | `formSentence` | Kept. The first codec already combines its two input shapes, and one lazy Option fallback supplies the first form-level issue. |
| `ontology/src/Reason.service.ts` | `majorOf` | Kept. Both regexp alternatives share one capture-to-major conversion. Old-style `1.x` wins when its regex matches, including when the captured major then fails validation. |
| `ontology/src/internal/terms.ts`, `foundation/modeling/vocabulary/src/Rules.rules.ts` | `propertyOf`, `designationOf` | Kept. The branches are lazy keyed lookups. The outer Option distinguishes no property from a present property without a designation. |
| `access/contract/src/Session/values/ReaderSettings.value.ts` | `negotiated` | Kept. The header fails as a whole for a malformed range, and original positions break ties. |
| `drivers/openrouter/src/internal/plan.ts` | `warningDetail` | Kept. One body decode and a status fallback share a single detail renderer. |
| `drivers/d1/src/internal/indexPart.ts`, `foundation/modeling/xlsx/src/internal/sheet.ts` | Index order and collation parsing, typed date cell | Kept. The next parser in index-part processing consumes modified text. The date cell has one clock-checked parser and an unreadable-cell diagnostic. |
| `drivers/d1/src/D1Check.schema.ts` | `readAt` | Already extracts with the Option overload of `A.findFirst`. Check the current node first, then recurse in link order under the depth limit. |

## Kept and already idiomatic collection sites

| File | Symbol or test | Reason |
| --- | --- | --- |
| `foundation/browser/browser/src/Storage.browser.ts`, `review/src/Kept/Kept.runtime.ts` | Storage `keys` | Keep indexed platform reads and `A.makeBy`'s empty-storage probe. The existing compaction follows construction by count. |
| `foundation/primitive/locale/src/Words.ts` | `compiledOf` caller in words lookup | The locale fallback produces a small tuple of Options. `A.findFirst` already extracts the first compilable text. |
| `ontology/src/BrowserIndex.rules.ts`, `ontology/src/Project.rules.ts`, `review/test/Draft/Review.test.ts` | `propertyRelations`, `owlDeprecationsOf`, reason word-count assertion | Keep literal collections of Options, which have no map pass to fuse. |
| `foundation/modeling/vocabulary/src/Pointer.ts` | `readStore` | Keep the annotation key scan and selected-key reread. Capturing the value on the first pass would change when accessor-backed annotations are read and would discard the existing absent-value fallback. |
| `access/contract/src/Session/values/ReaderSettings.value.ts`, `access/host/src/AuthOptions.config.ts`, `infra/src/InventoryLocal.stack.ts`, `infra/src/OpReferences.rules.ts`, and other `R.getSomes` sites | Option fields and setting dictionaries | Record compaction already holds named optional properties. In `referencesIn`, record construction and last-line lookup preserve overwrite and absent-setting behavior. |
| `foundation/modeling/csv/src/CsvTable.schema.ts`, `drivers/d1/test/D1.slow.test.ts` | CSV record decoding, `expectedIds` | Existing indexed Result callbacks preserve source row and step positions. |
| `foundation/modeling/vocabulary/src/Rules.rules.ts`, `infra/src/OpReferences.rules.ts`, `infra/src/TurboCache.rules.ts` | `decisionHeadings`, `referencesIn`, missing-variable extraction | Existing Result readers intentionally omit rejected entries. The env-line callback passes one argument because the codec accepts parse options in its second slot. |
| `infra/test/StackDeclarations.test.ts`, `ontology/test/BrowserIndex.test.ts` | `environmentsOfSecrets`, `environmentsOfVariables`, relation assertion | Existing Result projections select resources and relation targets. |
| `review/src/Draft/DraftStart.rules.ts`, `review/src/Draft/values/Act.value.ts`, `review/test/Draft/Review.test.ts` | Draft decisions, part calculation, offered-answer assertions | Existing Result filters select and extract records in one pass. |
| `foundation/ui-system/form/src/Form.component.tsx`, `client/src/SayError.rules.ts`, `ontology/src/Write.rules.ts` | Field's first sentence, first installed refusal, first Turtle refusal | Existing Option overload of `A.findFirst` stops on the first extracted value. Collecting all replies would change evaluation or lose the first refusal boundary. |
| `drivers/d1/test/Drizzle.test.ts`, `drivers/d1/test/Drizzle.slow.test.ts`, `drivers/d1/test/D1Boundaries.test.ts`, `drivers/d1/test/DrizzleCheck.slow.test.ts` | Cause assertions and projections | Native Cause reason guards keep test intent explicit and project a field directly, with no repeated parser or diagnostics discarded. |

## PathFilter dispositions

The baseline and final in-scope searches found no direct `PathFilter` call. Each filesystem candidate below retains its original path and match behavior, so there is no PathFilter migration in this lane.

| File | Symbol or policy | Reason |
| --- | --- | --- |
| `access/host/test/AuthTables.test.ts` | Table module discovery | A single suffix over directory entries. |
| `drivers/d1/src/D1.test-layer.ts` | `migrationFiles` | Timestamp regex, an effectful existence check, then a fallback to sorted flat SQL names. A selector does not express the availability-dependent fallback or preserve its typed failures. |
| `drivers/duckdb/src/WitnessTables.service.ts` | Parquet glob | DuckDB consumes the partition glob directly in SQL under the request's configured directory. |
| `ontology/src/ReasonMachine.service.ts` | `javas` | All listed entries become candidate paths. The probe and its platform error handling decide availability. Home, PATH and sorted vendor entries keep their original precedence. |
| `foundation/modeling/xlsx/src/internal/workbookPart.ts`, `foundation/modeling/xlsx/test/Xlsx.read.test.ts` | Workbook part census, dropped-part classification, relocation fixture | Operate on archive member names. Rules include a literal bracketed name, substring treatment of worksheet directories, length checks and keep-state. The fixture matches exact names, including case. |
| `drivers/agent-record-ingest/src/internal/quietBucket.ts`, `drivers/agent-record-ingest/src/internal/erase.ts` | Receipt and manifest keys | The storage provider interprets these as object keys, whose literal suffix and prefix behavior is part of the policy. |
| Authored package Vitest, TypeScript, lint and component registry configs | Include, ignore and export patterns | Each declaration is interpreted by its own consumer's pattern grammar. |

## Verification and final census

The final scoped diff adds 34 `A.filterMap` calls, two `Stream.filterMap` calls and four `Match.whenFilter` cases. Of 37 baseline `A.getSomes` sites, 31 moved to single-pass collection and the six kept sites are accounted for above. The 12 pre-existing `A.filterMap` sites remain.

Package-local type checks passed in all 11 affected packages. Focused Vitest finished with 857 passing tests in 28 files. This includes access domain, host and web, client error rendering and stored keys, Better Auth, D1 boundaries and SQL, vocabulary, XLSX and its sparse-cell oracle, form runtime, generated ontology projections and question assertions, and review. The D1 and access-host slow runs also covered local SQLite and the unique-column shape read. The added client regression exercises priority for a screen-specific refusal and fallback to validation of the same request. The 28 changed TypeScript files passed Oxfmt and the scoped diff passed the whitespace check. The repository formatter ignores the audit Markdown.

The Traits MCP returned an empty trait list and empty file list for explicit worktree paths, so it provided no assessment. Full repository gates, publication checks, hosted CI and browser checks are outside this proof.
