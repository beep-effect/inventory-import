---
type: Research
title: Schema operations in product packages
description: A census of schema operations in the product packages, drivers, infrastructure, ontology, and patch tests.
---

# Schema operations in product packages

The census reads the tracked `packages/` tree at `96a00c8d0`, outside `packages/foundation` and `packages/tooling`. It covers 2,138 files, including 1,651 TypeScript and TSX files. The table counts matched lines, so two operations on the same line count once. Matches include owned operations, generic or upstream operations, and uses in schema definitions. The results count syntax matches, including uses already in their owning module. The appendix records every production match by file and line. The inventory also read derived-codec composition and aliases, `Match` dispatch, handwritten equality and guard helpers, and default or preset construction. These latter forms need review because they have no single syntactic signature.

[SF-8](../../docs/standards/schema-first.md#sf-8-call-pure-data-operations-on-the-owning-schema) at the audit base permitted a static or a same-file export. The [review trait](../../.agents/traits/behaviour-sits-on-its-schema.md) asks for a static if a pure helper has one schema subject and needs only existing imports, and exempts tests and static re-exports. [Pattern 6](../../docs/standards/schema-first-development-prompt.md#pattern-6-schema-owned-operations-and-values) at the audit base instructed callers to use Effect free functions for codecs, allows hoisting those functions, and keeps a parse-options binding in a named free function beside its schema. This explains why the existing code contains each shape. The [goal](SPEC.md) links the decisions that govern the migration.

## Coverage

| Package | TypeScript and TSX (source / tests) | Effect factory lines (source / tests) |
| --- | ---: | ---: |
| `access/contract` | 20 / 3 | 4 / 24 |
| `access/domain` | 28 / 9 | 4 / 31 |
| `access/host` | 42 / 20 | 17 / 26 |
| `access/web` | 50 / 9 | 18 / 37 |
| `agent-briefings/host` | 5 / 1 | 4 / 0 |
| `catalog/contract` | 114 / 28 | 17 / 149 |
| `catalog/domain` | 292 / 86 | 93 / 198 |
| `catalog/host` | 75 / 27 | 20 / 62 |
| `catalog/web` | 220 / 98 | 124 / 108 |
| `client` | 39 / 28 | 42 / 18 |
| `drivers/agent-record-ingest` | 13 / 2 | 28 / 2 |
| `drivers/better-auth` | 12 / 17 | 10 / 29 |
| `drivers/d1` | 17 / 15 | 9 / 47 |
| `drivers/duckdb` | 5 / 3 | 1 / 4 |
| `drivers/openrouter` | 10 / 2 | 5 / 26 |
| `infra` | 19 / 13 | 18 / 11 |
| `kernel` | 19 / 8 | 7 / 57 |
| `ontology` | 27 / 18 | 29 / 90 |
| `patches` | 1 / 39 | 0 / 48 |
| `review` | 155 / 26 | 24 / 69 |
| `usage/contract` | 6 / 2 | 0 / 4 |
| `usage/domain` | 15 / 13 | 0 / 17 |
| **Total** | **1,184 / 467** | **474 / 1,057** |

Tests are paths in `test/` or with `.test.` in the filename. The source column includes package configuration and files in `src/` used only by test layers. For example, `access/host/src/AccessTest.test-layer.ts:59` reads the test's acting header. `patches/test/` includes upstream-behavior fixtures as well as assertions. `patches/alchemy-domain/03-a-schemas-own-guards.patch` and its aggregate `patches/alchemy-domain.patch` carry the same vendored changes, including upstream `S.is` calls that install schema-level guards. Evaluating those patch implementations as product call sites would double-count their code and misread the fixture's purpose. The three tracked `ontology/generated/` files are Turtle outputs. `test/Encoded.types.test.ts` is a Git-ignored generated check. The tracked tree also contains ledger, fixture and configuration data. The product appendix includes only TS/TSX, so none of the generated Turtle or duplicate patch text enters its totals.

Three additional search families sit outside the table's count. `access/web/src/Session/Session.atoms.ts:210` calls `S.asserts(Some, present)` on an already locally constructed `Option` through a private refinement. Its throwing assertion and generic type narrowing are part of the operation. `catalog/domain/test/ImportResultCounts.test.ts:362` calls `S.decodeExit(ResultCounts)` to prove that mismatched counts are refused. The formatter factory search found no `S.toFormatter` matches. `Arbitrary.schema` matched 178 lines, all in tests.

## Shared operations and their owners

Paths below start at `packages/`. A move into a contract, kernel, or foundation owner needs to preserve its dependency direction. A consumer remains responsible for translating parse failures to the UI, host adapter or command's error type.

| Operation and consumers | Owner and migration considerations |
| --- | --- |
| `access/web/src/Session/SessionDecode.rules.ts:19` binds `S.decodeEffect(S.fromJsonString(SessionState))` and exposes `decodeSession` for session reads. `Session.runtime.ts:163-164` reads a supported language and upstream time zone from response headers. | `access/contract/src/Session/SessionState.read.ts:160` owns the session. `SessionDecode.rules.ts` chooses JSON text and carries the current lazy-loading boundary. `Shipped` belongs to the locale package. A time-zone header is a separate upstream codec call. |
| `access/web/src/SignIn/SignIn.atoms.ts:67` binds `OrganizationNameField`. `SignIn/OrganizationSlug.browser.ts:44-45` reaches `OrganizationSlugStem` via the `organizationSlugCodecs.stem` object. `People/PeopleTable.component.tsx:87` guards literal-kit `Role` with a direct `S.is`. | `OrganizationNameField` is in `SignIn.form.ts:92`. The stem is defined in the same browser file as its indirection. `Role` can use its own literal-kit membership when the input and narrowing agree. Access host also calls `SignUpEmail` at `AuthOptions.config.ts:490`, across the domain/host boundary. |
| `catalog/domain/src/Draft/DecisionHistory.rules.ts:41-43`, `Draft/DraftRows.projection.ts:176-179`, and `catalog/web/src/Draft/ReviewPressAct.rules.ts:73-102`, `Draft/ReviewHistoryAct.rules.ts:53-57,161`, and `Review/LiveReview.atoms.ts:168-176,226,585` independently bind or invoke `GroupRows`, `GroupPatches`, `FlagsText`, and the action-notice codec. | `catalog/domain/src/Review/values/{GroupRows,GroupPatches,ActionNotice}.value.ts` and `catalog/domain/src/values/FlagsText.value.ts` own the wire codecs. `packages/review` has same-named `GroupRows`, `GroupPatches`, and `Patch` schemas for the reusable review UI. `ReviewPressAct.rules.ts:25-29` aliases the domain `Patch` as `ModelPatch` and imports the review `Patch` under its original name. Resolve actual declarations before consolidating. |
| `catalog/domain/src/Draft/{DraftReview.rules.ts:30,DraftRows.projection.ts:176}`, `Import/Rematch.rules.ts:849`, `catalog/domain/src/internal/memoryDrafts.ts:197`, and `catalog/host/src/internal/importColumns.ts:64` read the matching data. `catalog/domain/src/Draft/ImportActivity.rules.ts:136` derives `FieldColumn` equivalence. | `catalog/domain/src/Import/values/FieldColumns.value.ts:129,178` owns `FieldColumn` and `ColumnsText`. `ChoicesJson` has a different shape and two existing bindings in `catalog/domain/src/internal/memoryState.ts:45` and `catalog/host/src/internal/importKit.ts:58`. The `sameColumn` exported by `Import/Rematch.rules.ts:113` compares optional column positions, while `ImportActivity.rules.ts` compares the full tagged `FieldColumn`. |
| `catalog/domain/src/Import/Rematch.rules.ts:1372` and `catalog/web/src/Draft/ReviewPressAct.rules.ts:144` derive `RowDecision` equality. `RetryQueuedReviewAct.rules.ts:182` derives equality via `FlagsText`, with `stripped` and `nothingDecided` already on the decoded side. `catalog/web/src/Draft/Draft.rules.ts:89,96` privately reconstructs the contract's `nothingDecided` and normalizes `None` and empty decisions before comparing. | `catalog/contract/src/Import/values/RowDecision.value.ts:264,293` owns the decision and already exports its empty preset. `FlagsText` is the domain storage projection. Check decoded equality and the web helper's absence rule separately. |
| `catalog/domain/src/Import/Rematch.rules.ts:598,1246,1471` derives equivalence for `StoredDifference`, `StaleAccept`, and `ColumnsAsked`, and `Review/Review.rules.ts:707` derives it for `RowReason`. `catalog/domain/src/Catalog.memory.ts:378` derives it for `DownloadFact`. | `StoredDifference` is defined in `Review.rules.ts:297`. `ColumnsAsked` is private in `Rematch.rules.ts:1451`. `StaleAccept` and `RowReason` belong to contract `Import/values`. `DownloadFact` is in `kernel/src/Activity.catalog.ts:218`. |
| `catalog/domain/src/Assistant/Assistant.handler.ts:113,116` aliases JSON encoding of its own `PromptCatalog` and validation of `ModelQuestion.fields.prompt`. `Assistant/TableView.rules.ts:48` derives the `SearchChange.fields.text` guard. `catalog/web/src/Assistant/TableView.rules.ts:23-27` derives three independent `ViewState.fields` equivalences and calls `S.is(ViewFilter)` at 74. | Prompt-catalog digest JSON is local to the handler. `ModelQuestion` lives in domain `Answer/values`. `SearchChange` in contract `Assistant/values/ViewChange.value.ts`. `ViewState` in web `Assistant/values`. Field projections and whole schema bindings have different owners and likely need different naming. |
| `catalog/domain/src/Review/CellReading.rules.ts:91,115,189,264-265,356-358` binds imported `UnitCost`, `IsoDate`, `Uom` and local cell representations. `Review/CellRules.rules.ts:43,45`, `Review/Review.rules.ts:206`, and `Review/internal/faults.ts:62` bind the same `ItemFields.fields.sku` and `name` guards. `Review/CellRules.rules.ts:288-300` validates subsets of `Field`. | `ItemFields`, `Field`, `UnitCost`, `IsoDate`, and the value schemas belong to contract. Spreadsheet row reading and legacy JSON compatibility add business interpretation. A literal-kit subset or a field check is a reusable candidate when the selected subset has its own meaning. The schema's constructor or JSON format should not acquire spreadsheet interpretation by accident. |
| `catalog/domain/src/Import/Imports.handler.ts:1025` decodes `StagedHeadJson`. `internal/memoryUploads.ts:91` and `catalog/host/src/internal/importUploads.ts:269,338` encode staged heads and rows. Browser worker `catalog/web/src/Reading/Reader.main.ts:100,106,168` encodes stage messages and decodes `ReadRequest`. `Upload/Upload.atoms.ts:222-318` decodes the typed payload and failure messages. | The head and rows belong to catalog staging contract, `StagedHeadJson` is the named storage codec, and worker-only `Reader*` messages belong to web's `Reading/values/`. Keep the worker transfer and database JSON representations distinct. |
| `catalog/web/src/Reading/Reader.browser.ts:28-31,61` derives the reply decoder, an empty tagged progress guard, outgoing request encoding, and refusal encoders. `catalog/domain/src/Staging/Staging.rules.ts:61` and `catalog/web/src/Reading/Reader.main.ts:122` use `Match.valueTags(table.format, ...)`. | `ReaderReply` is an `S.Union` in web `Reading/values/ReaderReply.value.ts:30`. Inspect the `ReaderReply` case payloads before replacing the current progress guard, whose empty struct only checks the tag. The spreadsheet format cases belong to domain `Reading/values`. Their consumers compute different answers, so a single matcher should expose the cases while callers keep their branch bodies. |
| `catalog/web/src/Draft/ReviewActFailure.rules.ts:301` checks `Rejection` then uses `Match.valueTags`. `Draft/SendQueuedReviewAct.rules.ts:39-42` guards generated command rejection arrays with `S.Union(...rejects)`. `client/src/SayError.runtime.ts:91-93` derives a guard from `rejections` then calls `Match.valueTags`. `SayError.rules.ts` combines domain, transport, and upstream Effect errors. | A compiler can resolve a locally declared rejection union. Alchemy-generated command rejections and a helper accepting the rejection family are distinct. Renderer messages, trace extraction, and retry policy stay in client code. `NotSignedIn` comes from kernel and repeats across the client and web packages (`Member.runtime.ts:51,138,185`, `Model.runtime.ts:519`, `Upload.atoms.ts:565,589`). |
| `catalog/web/src/Draft/Draft.runtime.ts:57` derives `MemberRef` equality. `review/src/Draft/{Act.rules.ts:520,Lines.rules.ts:29}` derive `Patch` and `Fix` equality. `review/src/Grid/ColumnPlan.rules.ts:38,52` defines the schema, then exports the dual `sameColumnPlan`. | These are owned in web `Draft/values/MemberRef.value.ts`, review `Draft/values/Patch.value.ts`, review `Region/values/Fix.value.ts`, and the Grid rules file itself. `kernel/src/Member.schema.ts:88` already places the optional `MemberKey` equivalence directly in the owner file. Preserve dual forms for callers such as grid tests. |
| `drivers/agent-record-ingest/src/internal/{bucket.ts:34,82,93,witness.ts:66,169,erase.ts:43-45,138,162,235,239,248,287,327,loop.ts:34,90,125,rebuild.ts:123,182}` bind JSON schema variants or compute equivalence from imported evidence types. | `@beep/agent-record-model` under `foundation/modeling/agent-record-model` owns `WriterGrant`, `ReplayCandidate`, `Segment`, `Manifest`, `Tombstone`, `Merge`, and `Briefing`. `candidateJson` and `CandidateJson` bind the same JSON shape in two driver files. Local `keyListJson` and `receiptsJson` encode collections for storage. `erase.ts:239,248` should coordinate with the foundation owner if equivalence moves. |
| `drivers/better-auth/src/BetterAuth.service.ts:122,147,238,244,251,260` reads URLs, `RoutePath`, options and the endpoint. `BetterAuthClient.service.ts:24` binds `ClientAnswer`. `OpenRouter` provider information is read in `drivers/openrouter/src/internal/plan.ts:69,173-179`. DuckDB binds `WitnessRow` JSON in `drivers/duckdb/src/WitnessTables.service.ts:40`. | DuckDB imports `WitnessRow` from `/agent-record-model/Witness` and locally chooses JSON text. Auth's co-located `authSessionOf` in `BetterAuth.schema.ts:209` and `readLastLoginMethod` in `BetterAuthClient.schema.ts:283-284` already house the operation beside the schema, though the latter also parses cookie headers. Those operations need different placement decisions. |
| `agent-briefings/host/src/WitnessRead.adapter.ts:80,99-100` decodes a `WitnessPartition` and distinguishes external `HttpApiError` cases. `infra/src/internal/deployment.ts:40,66,114,126` validates `NonBlankSecret` from `internal/secret.ts`. `ontology/src/Pointers.rules.ts:342,433` derives `MarkReading` equality and decodes `ConceptLocal`. | `WitnessPartition` crosses into the record-model lane, while HttpApi error constructors belong to Effect. The infrastructure filters have config and redaction semantics. `MarkReading` is under `foundation/modeling/vocabulary/src/Pointer.ts:639`. `Phrases`, term parsers, Turtle format and Java/ROBOT probing have different owners. `Pointers.rules.ts` should consume a foundation operation if one is added. |

## Defaults, presets and handwritten behavior

| Seen in the tree | Distinction to preserve |
| --- | --- |
| `review/src/Draft/DraftStart.rules.ts:20` gives `ReviewState` an empty decisions map. `catalog/domain/src/Draft/DraftStore.memory.ts:129` exports `emptyDrafts`. `catalog/web/src/Items/ItemEditor.state.ts:155` and `Upload/Upload.state.ts:625` choose Closed and Idle as initial cases. | An empty value of a schema and the chosen opening case in a UI reducer have different meanings. `ReviewState` is in `Draft/values/ReviewState.value.ts`. The reducers define the state unions and initial values in the same file. `DraftStore.memory.ts` defines `DraftRowsState` locally. |
| `catalog/web/src/Assistant/values/Conversation.value.ts:33`, `Review/values/VendorDraft.value.ts:50`, `catalog/contract/src/Import/values/RowDecision.value.ts:293`, and `catalog/domain/src/Reading/SheetLayout.rules.ts:97` provide empty or undecided values. `access/host/src/TestAccounts.config.ts:153,190` decodes and re-encodes a list of authored test accounts. | The conversation, vendor and decision presets already live with their owner. The sheet cell's `type: "Empty", text: ""` names one case of `Cell`. Resolve the imported cell owner's format before moving it. The seed account list is test data with identities and cannot become a constructor default. |
| `review/src/Region/ReviewWords.data.ts:16` exports `defaultReviewWords`. `review/src/Grid/Density.atoms.ts:28` uses `Compact` when no preference was saved. `SavedProgress/SavedProgress.atoms.ts:32` and `catalog/web/src/Draft/Draft.atoms.ts:24,35` use `None` when storage gives no value. | A vocabulary, a selected product preference and a missing storage key are independent concerns. Move only validated data defaults, leaving atom storage behavior and reader-facing wording in their current roles. `access/contract/src/Session/values/SignInFeatures.value.ts:38` and `drivers/better-auth/src/BetterAuth.schema.ts:326-327` already bind field defaults at schema definition. |
| `catalog/domain/src/Item/StoredItemEdit.rules.ts:14,21` compares editable fields with `revision` removed. `catalog/web/src/Notices/Notices.rules.ts:40` compares identity and outcome and ignores notice payload. `catalog/domain/src/Review/CellRules.rules.ts:494` treats surrounding whitespace as immaterial when deciding whether rows are copies. | These are business relations over projections and are potentially schema-local named operations. Replacing any with whole-schema equivalence changes meaning. The same caution applies to the optional decision equality above and to an imported row's `skuKey` normalization in `catalog/contract/src/Item/SkuKey.rules.ts`. |
| `review/src/Region/Moves.rules.ts:20` assigns `Stop.$is("Row")` to `isStopRow`. `RegionTable.runtime.ts:509` imports and uses the alias. `catalog/domain/src/Group/Group.state.ts`, `Import/Import.state.ts`, `Item/Item.state.ts` and `Row/Row.state.ts` export `isAnyOf` from their own state definitions. | `Data.TaggedEnum` and union-provided methods already give cases a source of truth. An alias of an owned operation is different from deriving an operation a second time. The role of historical exports matters to migration. |
| `catalog/web/src/Assistant/Conversation.browser.ts:27-29,96` reads raw JSON to distinguish v1 from current Conversation and encodes current JSON. `review/src/Kept/Kept.browser.ts:21-36` normalizes old storage text. `catalog/domain/src/internal/pascalReviewText.ts:15-16` reads and writes raw JSON for review vocabulary migration. | These helpers own protocol compatibility around a schema. Preserve version selection and the stored text. `catalog/web/test/Assistant/StoredConversation.test.ts:127-177`, `review/test/SavedProgress/StoredKeys.test.ts:354,541`, and Catalog's legacy-format tests exercise the compatible formats. |

## Enforcement evidence

- Resolving the origin of a free `S` or `SchemaParser` factory and the value of its first argument provides a deterministic start. The repository imports Effect Schema as `S`. The one `SchemaParser` import in this lane is in `catalog/contract/src/Import/values/RowDecision.value.ts:238`, where a locally built `parts` schema is decoded inside the union transformation. The factory alias search found no bare alias or destructured assignment to those Effect namespace functions in tracked lane code. An owner-aware check must still resolve local sinks such as `organizationSlugCodecs.stem`, `itemText = S.fromJsonString(ItemFields.toWrite)` in `catalog/domain/src/Item/CreateItems.saga.ts:45,144`, and `CandidateJson` / `candidateJson` in the ingest driver. `ReviewLocal.value.ts:19` supplies `S.is` as a `pipe` stage, so scanning only call syntax misses it.
- Resolve the declaration that owns the schema. `ColumnPlan.rules.ts`, `Activity.catalog.ts`, `SignIn.form.ts`, `SameOrigin.middleware.ts`, private classes in handlers and inline codecs in adapters all contain schemas. A rule should recognize imported names, renamed imports, property and field access, static and schema-provided APIs, `S.Array` or `S.fromJsonString` compositions, named bindings, and the actual declaration behind a wildcard or re-export. Once the rule chooses a scope, the location of each generic factory applied to a resolved owned schema is deterministic.
- Two common false positives have the same syntax as ordinary product calls. `catalog/domain/src/Answer/Answerer.port.ts:216`, `catalog/host/src/internal/storage.ts:39`, `drivers/d1/src/D1.service.ts:196-198`, and `drivers/d1/src/Drizzle.service.ts:205-209` use a schema parameter or options-supplied request/result. They are generic adapters. `S.is(HttpApiError.Conflict)`, `S.decodeOption(S.URLFromString)`, `S.encodeEffect(S.Uint8ArrayFromHex)` and `S.decodeEffect(S.DateTimeUtcFromMillis)` are applications to Effect-owned values. The same distinction applies to dynamically built ontology schemas such as `Lift.rules.ts:605` and `Thread.rules.ts:77`.
- Schema composition itself uses the same functions. `catalog/host/src/internal/catalogRows.ts:328,395` and `internal/itemRow.ts:46` use `S.is` inside `S.declare` for generated rows. `review/src/Draft/values/Counts.value.ts:72` and `Row/values/EditText.value.ts:53` use it in declarations. Constructing a guard for an inline type, codec transformation or projected field is different from a consumer deriving an operation of a named owner. `AccessForms.runtime.ts:34` composes an owned guard with `O.exists`, so a check limited to `S.is(X)(input)` misses the callback form.
- A generic matcher identifier or handwriting alone cannot determine ownership. `Match.valueTags` on an identifiable local `Rejection` or `table.format` typed as a known union can be compared with the existing schema cases. `Match.tagsExhaustive` on a dynamically chosen command union and `Match.typeTags<ReasonRefusal, string>()` in `ontology/src/Reason.service.ts:900` require type or owner context. The `Stop.$is` re-export, identical membership via `LiteralKit.is`, and `State.match` are existing owner operations. Predicates such as `sameNotice`, `sameValues`, `isSettled`, and tariff or import policies carry semantics a constructor cannot infer. Choose these by review.
- Test intent is separate from symbol provenance. `packages/patches/test/alchemy-domain/03-a-schemas-own-guards/SchemaGuards.test.ts` validates upstream schema behavior, and `review/test/SavedProgress/StoredKeys.test.ts:354` passes `S.fromJsonString(SavedProgress)` to `TestSchema.Asserts`. Catalog/access/kernel `*.property.test.ts` files call Effect codecs and `Arbitrary.schema` to verify laws against schema output. Fixture construction and reused test-support helpers need their own disposition. A rule can deterministically recognize `.test.` or `test/`, `effect/testing/TestSchema`, and patch test paths. Selecting which uses to migrate is a policy choice. The existing trait exempts tests.
- A codec with fixed parse options has extra semantics and may need an operation name specific to the boundary. `ontology/src/Thread.rules.ts:40,77` passes `strict` and `BrowserIndex.rules.ts:124-125` passes `parseOptions`. Keep the explicit options in any replacement. Preserve the `Unknown` versus typed input family, Option/Result/Effect result, effect requirements, failure mapping and currying. Candidate production migrations are complete only when these concerns and the user-facing behavior remain equivalent.

## Migration verification

Consumers now get their concrete codecs and guards from the owning schema. Named views preserve the existing representation. `SessionState.FromJson` stays behind the session's lazy loader. `ItemFields.WriteFromJson` retains the more restrictive write check. `StagedRow.Collection.FromJson` and `MappingChoice.Collection.FromJson` preserve order, duplicates and the empty collection. `PlaceKept.isEncoded` and `PlaceLeftOut.isEncoded` retain the wire-side checks used to write the persisted `kept` flag.

Row decisions use `RowDecision.fromParts`, `.fromFlags`, `.toFlags`, and `.empty`. The conversion still uses the original checked parts constructor and field ordering. Conversation, vendor form, review state, draft state and spreadsheet cells use presets owned by their schemas. UI state-machine modules still publish the required `initial` entry point. Reader reply fallback still treats malformed progress messages differently from an invalid reply of any other kind.

One operation needs a form the symbolic interpreter can translate. The `ConfirmImport` event and `AuthorizeConfirmPlanExpiry` command use `isUnrecordedPlanHistory`, derived by membership in the same tuple of spellings as `UnrecordedPlanText`. The runtime schema exposes its normal `.is`. The Import proof passed with its original path counts across all ten commands. Generic adapters, unsupported external schema owners, and tests of Effect itself retain the respective Effect factories. This includes dynamically supplied D1 and Drizzle schemas, Effect's HTTP and URL primitives, generated ontology schemas and Alchemy's patch controls.

The product-scoped schema operations law passed after the decision method migration. All 20 package TypeScript test configurations passed in the product check. After the cross-package rename, the Catalog contract, domain and web packages, Access web and the Inventory app passed their own `check` commands with regenerated documentation examples. All eight Catalog domain proof files passed together. Focused runs also passed 76 kernel, 25 Catalog domain, 188 Review and two infrastructure tests. The final Catalog web selection passed 35 tests, including its draft model, queued review and stored-notice paths. The full branch checks run separately.

The merge of Catalog's reader extractions kept the new search, field, detail and row-projection helpers. They use the same owning search-text and item-field guards and the row-reason equivalence. The merged Catalog domain passed its type check and 75 focused tests. The newly merged Better Auth request-body codecs, trial origin and rematch queue passed their package checks and focused tests. Regenerated documentation findings produced no product discrepancies in the seven ledger families. Five documentation counts and 36 historical test-assertion counts fell.

## Trait and error translation follow-up

The product review compared the flagged chunks with the branch diff. The notice schema owns the partial encoded timestamp check, and its storage codec owns the legacy reader that salvages readable entries. The edit form now reads raw text through `EditText.codec.read` and checks length through `EditText.shape.tooLong`. `RowView` owns its five single-row projections. `RowOutcome.Collection.countOutcomes` counts rows by outcome, and the completed-import wire schema uses that count when checking its totals. The wire guards used by the upload and import declarations are called directly.

The error sweep reviewed production `mapError` uses and constructor callbacks in `try` and `tryPromise`. Better Auth, browser chunks and files, reference-file reads, DuckDB queries and row checks, the OpenRouter driver, the Catalog's model-facing contract, and ontology configuration, reads, writes and parsing now use error-owner translations. `LockRefused`, `TableUnreadable` and `TurtleRefused` name their operation-specific translations. `ReferenceFileUnreadable.mapError(file)` uses the shared Effect builder directly in the pipe. The infrastructure tests cover a readable file, missing files, and an unreadable file whose tagged error retains the platform cause.

Workflow controls stay where the decision is made. The member runtime checks the registry before substituting a refusal. The queued-review retry code chooses how to handle each command and rejection. OpenRouter still selects deadline and timeout failures in its execution plan and uses the error owner for provider classification. The Witness host chooses which private failures to collapse into a safe message, and ingest handlers construct the framework's own HTTP errors. The proposed-mark and first-column projections use both a row and a column. The graph parsing and browser-selection findings elsewhere in the scan concern existing representations outside this migration. The Import symbolic proof uses the existing predicate that the interpreter can translate.

The final product checks passed schema types, scoped schema operations, and test assertions. The error translation suite passed 137 tests, and the final row-view and reasoner selection passed 134 tests. Eleven affected packages regenerated their documentation models and law findings. The workspace ledger comparison found no discrepancies after eleven obsolete category allowances and two example-tag allowances were removed.

## Production factory matches at the audited revision

The appendix is a snapshot of line locations for raw Effect factory spellings, grouped by file. It supplements the semantic examples above and includes local constructors, upstream calls, generics and schema composition. It excludes JSDoc continuation lines and excludes test paths. It counts free `S` and `SchemaParser` decoding and encoding variants (`Effect`, `Option`, `Result`, `Sync`, `Promise`), `is` and `toEquivalence`. Aliases that only name an operation, default values, matchers and hand-written equivalents do not themselves contain these spellings and are covered in the preceding sections.

| File under `packages/` | Lines |
| --- | --- |
| `access/contract/src/Session/values/ReaderSettings.value.ts` | 92, 129, 130, 139 |
| `access/domain/src/Access.memory.ts` | 60 |
| `access/domain/src/AccessState.memory.ts` | 56 |
| `access/domain/src/Session/values/SignUpSetting.value.ts` | 59, 63 |
| `access/host/src/AccessTest.test-layer.ts` | 59 |
| `access/host/src/AuditTrailStore.adapter.ts` | 94 |
| `access/host/src/Auth.config.ts` | 77 |
| `access/host/src/AuthOptions.config.ts` | 180, 182, 216, 238, 242, 422, 490, 644, 688 |
| `access/host/src/SessionLookup.adapter.ts` | 59 |
| `access/host/src/SignIn.route.ts` | 143 |
| `access/host/src/TestAccounts.config.ts` | 153, 190 |
| `access/host/src/internal/signedIn.ts` | 55 |
| `access/web/src/Access/AccessForms.runtime.ts` | 34 |
| `access/web/src/People/AddPerson.form.ts` | 59 |
| `access/web/src/People/PeopleTable.component.tsx` | 87 |
| `access/web/src/Session/Session.browser.ts` | 51, 52, 117, 118, 150 |
| `access/web/src/Session/Session.runtime.ts` | 163, 164 |
| `access/web/src/Session/SessionDecode.rules.ts` | 19 |
| `access/web/src/SignIn/OrganizationSlug.browser.ts` | 45 |
| `access/web/src/SignIn/SignIn.atoms.ts` | 67 |
| `access/web/src/SignIn/SignIn.form.ts` | 71, 254 |
| `access/web/src/SignIn/SignIn.rules.ts` | 35, 40, 50 |
| `agent-briefings/host/src/WitnessRead.adapter.ts` | 80, 99, 100 |
| `agent-briefings/host/src/bin.main.ts` | 45 |
| `catalog/contract/src/Import/values/Change.value.ts` | 219 |
| `catalog/contract/src/Import/values/ImportResult.value.ts` | 85 |
| `catalog/contract/src/Import/values/ProposalGroup.value.ts` | 80 |
| `catalog/contract/src/Import/values/RowDecision.value.ts` | 51, 238 |
| `catalog/contract/src/Import/values/RowPlace.value.ts` | 77, 78 |
| `catalog/contract/src/Item/ItemQuery.payload.ts` | 149 |
| `catalog/contract/src/Item/values/IsoDate.value.ts` | 24, 92 |
| `catalog/contract/src/Item/values/UnitCost.value.ts` | 19 |
| `catalog/contract/src/Staging/Upload.payload.ts` | 107 |
| `catalog/contract/src/Staging/values/UploadHead.value.ts` | 29 |
| `catalog/contract/src/Suggestion/values/Suggestion.value.ts` | 239, 269, 271, 273 |
| `catalog/domain/src/Answer/Answerer.port.ts` | 216 |
| `catalog/domain/src/Assistant/Assistant.handler.ts` | 113, 116 |
| `catalog/domain/src/Assistant/TableView.rules.ts` | 48 |
| `catalog/domain/src/Catalog.memory.ts` | 222, 378 |
| `catalog/domain/src/Confirm/Confirm.rules.ts` | 85 |
| `catalog/domain/src/Confirm/ConfirmDigest.rules.ts` | 129, 130, 152 |
| `catalog/domain/src/Confirm/ConfirmPlanStore.memory.ts` | 52, 53 |
| `catalog/domain/src/Draft/DecisionHistory.rules.ts` | 41, 42, 43 |
| `catalog/domain/src/Draft/DraftReview.rules.ts` | 30 |
| `catalog/domain/src/Draft/DraftRows.projection.ts` | 176, 177, 178, 179, 478 |
| `catalog/domain/src/Draft/ImportActivity.rules.ts` | 136, 152 |
| `catalog/domain/src/Draft/ImportResult.rules.ts` | 61 |
| `catalog/domain/src/Draft/ImportReview.query.ts` | 301 |
| `catalog/domain/src/Draft/MySteps.query.ts` | 51 |
| `catalog/domain/src/Draft/values/BatchWritten.value.ts` | 121 |
| `catalog/domain/src/Import/Imports.handler.ts` | 244, 250, 359, 1025, 1167, 1415 |
| `catalog/domain/src/Import/Rematch.rules.ts` | 598, 849, 906, 1246, 1372, 1471, 1658 |
| `catalog/domain/src/Import/commands/AuthorizeConfirmPlanExpiry.command.ts` | 197 |
| `catalog/domain/src/Import/values/ConfirmPlanHistory.value.ts` | 66 |
| `catalog/domain/src/Import/values/ConfirmWrite.value.ts` | 67 |
| `catalog/domain/src/Item/CreateItems.saga.ts` | 138, 144, 240 |
| `catalog/domain/src/Item/HeldItems.memory.ts` | 112 |
| `catalog/domain/src/Item/StoredItemEdit.rules.ts` | 14 |
| `catalog/domain/src/Item/TakeBackItems.saga.ts` | 148, 157, 185 |
| `catalog/domain/src/Item/WriteOnConfirm.policy.ts` | 51 |
| `catalog/domain/src/Reading/SheetLayout.rules.ts` | 196, 197 |
| `catalog/domain/src/Reading/values/WorkbookFormat.value.ts` | 33 |
| `catalog/domain/src/Review/CellReading.rules.ts` | 91, 115, 116, 189, 264, 265, 269, 356, 357, 358, 610 |
| `catalog/domain/src/Review/CellRules.rules.ts` | 43, 45, 288, 294, 300 |
| `catalog/domain/src/Review/Review.rules.ts` | 206, 707 |
| `catalog/domain/src/Review/ReviewReply.rules.ts` | 42, 52 |
| `catalog/domain/src/Review/ValueText.rules.ts` | 23 |
| `catalog/domain/src/Review/internal/faults.ts` | 62 |
| `catalog/domain/src/Review/internal/proposals.ts` | 217 |
| `catalog/domain/src/Staging/Staging.rules.ts` | 178, 179 |
| `catalog/domain/src/Suggestion/Suggest.rules.ts` | 306, 403, 458 |
| `catalog/domain/src/Suggestion/Suggestions.handler.ts` | 72 |
| `catalog/domain/src/internal/memberNow.ts` | 18, 19 |
| `catalog/domain/src/internal/memoryConfirms.ts` | 436 |
| `catalog/domain/src/internal/memoryDrafts.ts` | 197 |
| `catalog/domain/src/internal/memoryUploads.ts` | 91 |
| `catalog/domain/src/internal/pascalReviewText.ts` | 15, 16 |
| `catalog/domain/src/values/Below.value.ts` | 41 |
| `catalog/domain/src/values/SplitPart.value.ts` | 65 |
| `catalog/host/src/Answerer.adapter.ts` | 93 |
| `catalog/host/src/ConfirmPlanStore.adapter.ts` | 138 |
| `catalog/host/src/ItemStore.adapter.ts` | 156, 157, 188, 198, 434, 623 |
| `catalog/host/src/internal/catalogRows.ts` | 328, 395 |
| `catalog/host/src/internal/importColumns.ts` | 64 |
| `catalog/host/src/internal/importKit.ts` | 163 |
| `catalog/host/src/internal/importLists.ts` | 444 |
| `catalog/host/src/internal/importRows.ts` | 649 |
| `catalog/host/src/internal/importUploads.ts` | 103, 269, 338 |
| `catalog/host/src/internal/itemRow.ts` | 46 |
| `catalog/host/src/internal/pieces.ts` | 69 |
| `catalog/host/src/internal/storage.ts` | 39 |
| `catalog/web/src/Assistant/Conversation.browser.ts` | 27, 28, 29, 96 |
| `catalog/web/src/Assistant/TableAssistant.component.tsx` | 59 |
| `catalog/web/src/Assistant/TableView.rules.ts` | 23, 25, 27, 74 |
| `catalog/web/src/Draft/Draft.runtime.ts` | 57, 336, 373 |
| `catalog/web/src/Draft/LeftOver.rules.ts` | 57 |
| `catalog/web/src/Draft/RetryQueuedReviewAct.rules.ts` | 49, 50, 147, 148, 151, 155, 163, 171, 182, 183 |
| `catalog/web/src/Draft/ReviewActFailure.rules.ts` | 301 |
| `catalog/web/src/Draft/ReviewActStorage.rules.ts` | 37, 38, 65, 103, 130, 151, 174, 187 |
| `catalog/web/src/Draft/ReviewHistoryAct.rules.ts` | 53, 57, 101, 161 |
| `catalog/web/src/Draft/ReviewPressAct.rules.ts` | 73, 74, 75, 100, 101, 102, 144 |
| `catalog/web/src/Draft/SendQueuedReviewAct.rules.ts` | 39, 40, 41, 42 |
| `catalog/web/src/Draft/StoredWaiting.rules.ts` | 199, 200 |
| `catalog/web/src/Import/ImportAddress.rules.ts` | 19, 30 |
| `catalog/web/src/Import/ImportPage.screen.tsx` | 79, 130 |
| `catalog/web/src/Import/ImportView.atoms.ts` | 51 |
| `catalog/web/src/Import/ImportWords.rules.ts` | 29, 30 |
| `catalog/web/src/Import/Imports.atoms.ts` | 186 |
| `catalog/web/src/Items/ItemColumns.rules.ts` | 126 |
| `catalog/web/src/Items/ItemEdit.form.ts` | 268 |
| `catalog/web/src/Items/ItemEditor.atoms.ts` | 152 |
| `catalog/web/src/Items/ItemEditor.rules.ts` | 35 |
| `catalog/web/src/Items/ItemText.rules.ts` | 82, 132, 156 |
| `catalog/web/src/Items/ItemsPage.screen.tsx` | 179 |
| `catalog/web/src/Match/ColumnMatch.hook.ts` | 42 |
| `catalog/web/src/Match/ColumnMatch.rules.ts` | 41, 54, 72 |
| `catalog/web/src/Notices/values/Notice.value.ts` | 24 |
| `catalog/web/src/Notices/values/NoticesKept.value.ts` | 30, 31, 32 |
| `catalog/web/src/Reading/Reader.browser.ts` | 28, 29, 30, 31, 61 |
| `catalog/web/src/Reading/Reader.main.ts` | 46, 100, 106, 148, 155, 164, 168 |
| `catalog/web/src/Reading/SpreadsheetReader.rules.ts` | 119, 126, 132, 227, 263 |
| `catalog/web/src/Review/CellDrafts.rules.ts` | 34, 101, 141 |
| `catalog/web/src/Review/ImportReview.rules.ts` | 161 |
| `catalog/web/src/Review/LiveReview.atoms.ts` | 168, 175, 176, 226, 585, 696, 727 |
| `catalog/web/src/Review/ReviewBody.component.tsx` | 97 |
| `catalog/web/src/Review/ReviewConfirm.atoms.ts` | 56, 133, 238, 248 |
| `catalog/web/src/Review/ReviewDownload.atoms.ts` | 35 |
| `catalog/web/src/Review/ReviewDraft.rules.ts` | 33 |
| `catalog/web/src/Review/values/ReviewLocal.value.ts` | 19 |
| `catalog/web/src/Review/values/StoredAnswer.value.ts` | 34 |
| `catalog/web/src/Upload/Upload.atoms.ts` | 90, 222, 237, 242, 277, 310, 318, 565, 572, 579, 585, 589, 600 |
| `catalog/web/src/Upload/UploadStep.screen.tsx` | 97 |
| `client/src/Member.runtime.ts` | 51, 138, 185 |
| `client/src/Model.rules.ts` | 21 |
| `client/src/Model.runtime.ts` | 371, 519, 676 |
| `client/src/Reader.atoms.ts` | 32 |
| `client/src/RequestIssue.catalog.ts` | 287, 288, 289, 322, 327 |
| `client/src/SayError.rules.ts` | 180, 183, 185, 208, 211, 236, 239, 261, 264, 310, 311, 317, 333, 410, 412, 414, 445, 509, 648, 650, 696, 721, 723, 727, 748, 759 |
| `client/src/SayError.runtime.ts` | 91 |
| `client/src/Tab.atoms.ts` | 36 |
| `client/src/Toast.browser.ts` | 49 |
| `drivers/agent-record-ingest/src/internal/bucket.ts` | 82, 93, 119 |
| `drivers/agent-record-ingest/src/internal/erase.ts` | 77, 111, 138, 162, 168, 235, 239, 248, 253, 287, 327 |
| `drivers/agent-record-ingest/src/internal/loop.ts` | 90, 106, 125 |
| `drivers/agent-record-ingest/src/internal/quietBucket.ts` | 90, 123, 209 |
| `drivers/agent-record-ingest/src/internal/rebuild.ts` | 103, 123, 182 |
| `drivers/agent-record-ingest/src/internal/witness.ts` | 66, 87, 91, 169 |
| `drivers/agent-record-ingest/src/internal/worker.ts` | 88 |
| `drivers/better-auth/src/BetterAuth.hook.ts` | 67 |
| `drivers/better-auth/src/BetterAuth.schema.ts` | 209 |
| `drivers/better-auth/src/BetterAuth.service.ts` | 122, 147, 238, 244, 251, 260 |
| `drivers/better-auth/src/BetterAuthClient.schema.ts` | 284 |
| `drivers/better-auth/src/BetterAuthClient.service.ts` | 24 |
| `drivers/d1/src/D1.service.ts` | 112, 196, 198 |
| `drivers/d1/src/D1.test-layer.ts` | 234, 376 |
| `drivers/d1/src/D1Check.schema.ts` | 109 |
| `drivers/d1/src/Drizzle.service.ts` | 205, 209 |
| `drivers/d1/src/DrizzleShape.rules.ts` | 106 |
| `drivers/duckdb/src/WitnessTables.service.ts` | 40 |
| `drivers/openrouter/src/OpenRouter.config.ts` | 26 |
| `drivers/openrouter/src/internal/plan.ts` | 69, 173, 177, 179 |
| `infra/src/Inventory.stack.ts` | 495 |
| `infra/src/OpReferences.rules.ts` | 141, 147 |
| `infra/src/Stage.schema.ts` | 625, 691, 698 |
| `infra/src/StagePlan.rules.ts` | 86, 453, 562 |
| `infra/src/internal/deployment.ts` | 40, 45, 54, 61, 66, 108, 114, 126 |
| `infra/src/internal/staging.ts` | 122 |
| `kernel/src/Member.schema.ts` | 88 |
| `kernel/src/SameOrigin.middleware.ts` | 46, 133, 134, 136, 152, 153 |
| `ontology/src/BrowserIndex.rules.ts` | 124, 125 |
| `ontology/src/Ending.rules.ts` | 22 |
| `ontology/src/Lift.rules.ts` | 55, 129, 208, 605 |
| `ontology/src/Pointers.rules.ts` | 342, 433 |
| `ontology/src/Reason.service.ts` | 55, 76, 139, 152, 813 |
| `ontology/src/ReasonMachine.service.ts` | 69, 159, 162 |
| `ontology/src/Thread.rules.ts` | 40, 77 |
| `ontology/src/Turtle.rules.ts` | 173 |
| `ontology/src/Write.rules.ts` | 81, 107, 195, 198, 242, 245 |
| `ontology/src/commands/BrowserIndex.command.ts` | 50 |
| `ontology/src/commands/Definitions.command.ts` | 29 |
| `ontology/src/internal/terms.ts` | 140 |
| `review/src/Draft/Act.rules.ts` | 520 |
| `review/src/Draft/DraftWords.rules.ts` | 235, 294 |
| `review/src/Draft/Lines.rules.ts` | 29 |
| `review/src/Draft/ReviewText.rules.ts` | 27, 28, 29, 30 |
| `review/src/Draft/values/Act.value.ts` | 99 |
| `review/src/Draft/values/Counts.value.ts` | 72 |
| `review/src/Draft/values/HistoryStep.value.ts` | 36 |
| `review/src/Grid/ColumnPlan.rules.ts` | 52 |
| `review/src/Kept/Kept.browser.ts` | 21, 26, 36 |
| `review/src/Region/ReviewRegion.component.tsx` | 128, 595, 718 |
| `review/src/Region/values/SaidText.value.ts` | 43 |
| `review/src/Row/values/EditText.value.ts` | 28, 30, 53, 80 |
| `review/src/SavedProgress/SavedFile.browser.ts` | 149 |
