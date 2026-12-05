---
type: Research
title: Tooling and foundation schema operations
description: Tracked source census of schema-operation placement and evidence for a mechanical check and edit hook.
---

# Tooling and foundation schema operations

The baseline census starts at `96a00c8d0`. The site tables retain baseline line numbers. The migration and focused checks ran in `.claude/worktrees/schema-owned-operations`.

## Coverage

The corpus is 1,228 tracked TypeScript files across `packages/foundation` and `packages/tooling`. It contains 848 source files, 360 tests and test support files, and 20 other TypeScript files. Commands read tracked files with `git grep` and traced representative bindings, their definition and their callers. Passes covered bound Effect Schema operation names including all decode and encode variants, equivalence, formatter and guards, union `.match`, `.isAnyOf` and guards, named factories, renderers, equality, defaults and initial values. These are syntax-led searches across the corpus. The concrete rows below record adjudicated examples and migration crossovers. Counts of lexical matches are counts of suspects pending design, with multiline and indirect operations depending on the tell.

| Package (relative to `packages/`) | Source | Test and support | Other TS |
| --- | ---: | ---: | ---: |
| foundation/browser/browser | 7 | 7 | 1 |
| foundation/modeling/agent-record-model | 26 | 6 | 1 |
| foundation/modeling/csv | 16 | 5 | 1 |
| foundation/modeling/identity | 1 | 4 | 1 |
| foundation/modeling/schema | 21 | 10 | 1 |
| foundation/modeling/utils | 29 | 15 | 1 |
| foundation/modeling/vocabulary | 7 | 5 | 1 |
| foundation/modeling/xlsx | 20 | 7 | 1 |
| foundation/primitive/cli-help | 6 | 3 | 1 |
| foundation/primitive/locale | 16 | 13 | 1 |
| foundation/primitive/observability | 6 | 5 | 1 |
| foundation/primitive/redaction | 2 | 1 | 1 |
| foundation/primitive/types | 5 | 1 | 1 |
| foundation/testing/test-throw | 1 | 0 | 1 |
| foundation/typing/unsafe-assert | 1 | 0 | 0 |
| foundation/ui-system/form | 13 | 3 | 1 |
| foundation/ui-system/ui | 163 | 24 | 1 |
| tooling/tool/agent-record | 55 | 20 | 1 |
| tooling/tool/app-map | 11 | 3 | 1 |
| tooling/tool/cli | 442 | 228 | 2 |

An anchored search for a named binding initialized directly to `S.is`, `S.decode{Unknown}{Effect,Option,Result,Sync}`, `S.encode{Unknown}{Effect,Option,Result,Sync}`, `S.toEquivalence` or `S.toFormatter` returned 200 matches. Of these, 144 were outside tests and `.schema.*`, 15 in `.schema.*`, and 41 in tests. Some use private or anonymous schemas, upstream primitives, projections, or boundary-specific options. This search intentionally leaves out nested callbacks and thin wrappers such as `(text) => S.decodeOption(X)(text)`. A separate search for same-line named matcher/guard initializers found 207 lines, including colocated matchers, tests and third-party or in-memory dispatch. The path suffix cannot determine the owner.

## Foundation inventory

Paths in this table are relative to `packages/foundation/`. Tooling consumers appear where they constrain migration.

| Site | Operation and ownership question |
| --- | --- |
| `modeling/agent-record-model/src/LocalEnrollment.schema.ts:96` | `toEnrollment` is a pure projection of `LocalEnrollment` to the public `Enrollment` using imports already in the owner's file. The package exports it, and `tooling/tool/agent-record/src/LocalEnrollment.schema.ts:14` re-exports it for Capture, Transfer and tests. A static can retain a direct-export compatibility alias if desired. |
| `modeling/agent-record-model/src/Briefing.schema.ts:238` | `sameSubject = S.toEquivalence(BriefingSubject)` is repeated in the tooling witnesses and evidence command. The whole `buildBriefing` at line 245 reads several collections and inputs. |
| `modeling/agent-record-model/src/LoopProposal.schema.ts:62`, `:72`, `ReplayCandidate.schema.ts:174` | `measureWords`, `changeWords`, `uncutWords` are pure literal folds already in the declaring file. They distinguish the old SF-8 reading from a requirement for statics. |
| `modeling/agent-record-model/src/CandidateStore.ts:71` | `CandidateJson` and the adjacent `encodeCandidate` / `decodeCandidate` bind the store's serialized representation. The wrappers encode/decode JSON text, so moving them to `ReplayCandidate` directly would obscure the separate codec. |
| `modeling/csv/src/Csv.ts:78–80`, `:158–159`, `internal/machine.ts:325` | Case selectors from `CsvDelimiterChoice`, `CsvEncodingChoice` and `CsvDiagnostic`. `isFatal` is bound twice. Existing case guards may suffice. `Csv.ts:450` `fromString(options)` is a configured codec factory that closes over parsing and writing algorithms. |
| `modeling/csv/src/internal/header.ts:23`, `:28–42` | `decodeHeading` binds the private `Heading` codec. `emptyHeaderCell = CsvWrittenCell.make({}).text` derives a canonical default from an adjacent private schema and feeds both reader and `Csv.ts:538`. Preserve the empty string and the privacy of the constructor. |
| `modeling/csv/src/CsvOptions.schema.ts:53`, `CsvDiagnostic.schema.ts:250`, `CsvPosition.schema.ts:151–163` | `delimiterName`, `textLimitName`, `recordEndText` and `recordEndName` are colocated literal folds. `CsvReadOptions.default`, `CsvWriteOptions.default`, `CsvCodecOptions.default` and `internal/machine.ts:224` `MachineState.initial` are already schema-owned. |
| `modeling/xlsx/src/Xlsx.ts:109`, `:208`, `:260`, `:357` | `isReadOptions`, `decodeRead`, `isWorkbook`, `isText` operate on `S.toType(X)` views. Untyped caller input is checked against decoded shapes and mapped to XLSX errors. Preserve the type-side view, error mapping and absence of re-decoding. Test binding at `test/unreadable.test.ts:48` verifies workbook invariants with the same view. |
| `modeling/xlsx/src/internal/formula.ts:15–16`, `internal/workbookPart.ts:66–67` | `isColumn` and `isRow` wrap imported checked schemas. `sheetNameKey` and `sheetState` bind imported wire readers. Formula recognition and Workbook OOXML iteration still belong in their current algorithms. |
| `modeling/xlsx/src/internal/sheet.ts:86–103`, `:136–137` | `emptyLayout` is an adjacent `SheetLayout.make({})` singleton imported by `Xlsx.ts:47`. `decodeNumber` and `decodeBoolean` target private XML wire codecs. `XlsxOptions.schema.ts:150–265` shows established checked static defaults on option classes. |
| `modeling/xlsx/src/XlsxDiagnostic.schema.ts:69`, `:247`, `:373`, `:686` | Three colocated domain folds (`containerName`, `limitName`, `unreadableName`) and a bound literal guard (`isFatalKind`). The literal guard and display wording have distinct migration criteria. |
| `modeling/vocabulary/src/Rules.rules.ts:53–54`, `:205`, `:236–245`, `:491` | Equivalences on `Definition` and `XsdDatatype`, a projection guard on `Ratification.fields.decision`, case selector and projections of `ClassTerm.parent` via `ParentLink`, and `KindTag` words. Keep vocabulary-wide coherence, cycle and graph algorithms in the rules module. |
| `modeling/vocabulary/src/Pointer.ts:355`, `Model.schema.ts:97`, `:766–767` | Local refinement guards already next to their private definitions. The HTTPS filter legitimately applies `S.URLFromString`, an upstream codec, to an open input. |
| `primitive/observability/src/Logging.ts:212`, `Span.rules.ts:122` | `isTraceId` and `isLogKey`; CLI `LoggingPrivacy.check.ts:24` also binds `S.is(LogKey)`. These are useful exact-binding fixtures. Cross-package ownership of `TraceId` must be established before a move. |
| `primitive/cli-help/src/HelpTree.schema.ts:249`, `primitive/locale/src/Issue.schema.ts:108–141` | `gapSentence` is a colocated fold. `encodeIssue` estimates JSON byte budget on a distinct wire codec inside `locatedIssues`, which processes multiple issues and uses UTF-8 size and caps. |
| `ui-system/form/src/Form.rules.ts:77–99`, `:171–178`; `Form.runtime.ts:191–203` | Local unknown-error readers and generic codec operations. `filled` constructs an encoded draft with checks disabled on the encoded side per SF-11. Runtime parse options `errors: "all"` must survive. |
| `ui-system/ui/src/TableSkeleton.rules.ts:17–39` | `readColumn` and `writeColumn` are direct bindings to imported `SkeletonColumn`; `frameColumnOf` is an encoded projection, and `loadingColumns` / `someColumns` create collections from a count. |
| `ui-system/ui/src/ListSearch.rules.ts:24–38`, `TableSearch.runtime.ts:28–92`, `ContentWidth.browser.ts:24–27`, `Theme.atoms.ts:41–53` | Search key and token readers, literal key and typed-input readers, boxed-state folds, cookie reader and stored-theme reader. The actual browser read and atom persistence own their own effects. Check whether stored wire schemas belong to the codec or the decoded preference before moving. |
| `ui-system/ui/src/AgentRun.component.tsx:32` and `components/data-table/data-table-utils.ts:410` | `RunStatus.match` selecting an icon belongs to the rendering layer when adding UI imports to its model would invert the dependency. An inline `S.is` over an anonymous filter item shape has no separate named owner. |
| `modeling/schema/src/SchemaUtils/`, `modeling/utils/src/{Stream,Struct}.ts` | Vendored implementation of codecs, schema combinators and generic schema consumers. Follow vendor ownership, and distinguish generic schema parameters from concrete local schema bindings. |

## Tooling inventory

Paths in this table are relative to `packages/tooling/tool/`.

| Site | Operation and ownership question |
| --- | --- |
| `agent-record/src/CodexBriefingReads.task.ts:61–65`, `cli/src/commands/Docs/BriefingEvidence.task.ts:25` | Direct `BriefingSubject` decoder/equivalence plus JSON variants on `Briefing`, `RolloutEntry` and `BriefingSubject`; compare foundation `Briefing.schema.ts:238`. JSON variants need an identified wire codec owner. |
| `agent-record/src/{CodexReader.service,T3CodeReader.service}.ts:43–44`, `WitnessText.task.ts:13`, `Parquet.task.ts:124` | Generic unknown JSON readers and the witness-row text codec. Preserve the wire schema and boundary refusal semantics. |
| `agent-record/src/Erase.rules.ts:71`, `LoopProposal.task.ts:73` | A nested `S.toEquivalence(EvidenceSender)` versus a purpose-specific comparison of two segment collections. FP control for a regex limited to top-level assignments. |
| `app-map/src/Graphql.rules.ts:51`, `RequestGuard.rules.ts:22`, `Scrub.task.ts:26–30,72` | Protocol envelope decode, JSON text decode, JSON object/array guards, small name/value pair guard, and `json` encode/decode pair. A facade rule should identify bindings and preserve scrub behavior on generic input. |
| `cli/src/Groups.command.ts:458`, `commands/Alchemy/{AlchemyInstall.task.ts:113,AlchemyPin.rules.ts:97,RefusingProxy.service.ts:95}` | Direct `Group` guard, `ProxyAsked` equivalence, exported `PinnedSpec` guard, `RegistryHost` guard. The `AlchemyTar.rules.ts:109` inline literal-byte schema is a control. |
| `cli/src/commands/Conflicts/PlanMerge.rules.ts:23`, `Docs/PlanStatus.check.ts:124` | Duplicate `cellsOf = S.decodeOption(MarkdownTableRow)`; useful cross-module direct-binding fixture. The accompanying `sameRow` equivalence at `PlanMerge.rules.ts:147` compares optional text via a generic combinator. |
| `cli/src/commands/Docs/DocLoopReview.rules.ts:49–50`, `DocLoopReview.task.ts:131–133`, `FieldLinks.rules.ts:27` | Strict `DocLensReport` and `DocVerdictReport` decoders have explicit options; subscription and envelope adapters bind JSON wire variants; `DocumentIdentifier` has a direct decoder. |
| `cli/src/commands/Pr/Session.task.ts:68–70,214`, `Pr.task.ts:42,124` | `Title`, `NamedSlug`, `SessionKey` and `NamedPlace` aliases, then standalone `CodexSource` and `PrOutcome` folds. `Provenance.schema.ts:370,409,445` already colocates its `Harness` and `Role` word folds. |
| `cli/src/commands/Pr/Provenance.rules.ts:62–67,181,288` | `FooterTwin` has comment-safe wire transforms and bound read/write, `Session` has exact schema equivalence, packet dedupe directly uses schema equivalence, and effectful `renderFooter` is service-backed assembly. Preserve the comment-safe encoder. |
| `cli/src/commands/Infra/InfraSetup.schema.ts:551–586`, `InfraSetup.task.ts:1108` | `initialFound` wraps `Found.make` so caller supplies only preview. The case is private. Moving it may require preserving the export as an alias or using a case accessor, plus verifying construction defaults. |
| `cli/src/commands/Ci/Ci.rules.ts:82,93,268,280,345,425`; `Ci/Runner.service.ts:51,57` | Detached folds over `LedgerBase`, `StagingTurn`, `ReferenceMove`, `ReleaseHead` and `RunnerLine`. Scalar projections make good domain candidates. Formatting protocol lines can need runner imports and preserve different renderings. |
| `cli/src/commands/CreatePackage/CreatePackage.rules.ts:149,186,215,284,297,312,452`, `CreatePackage.schema.ts:267–291` | Several `PackageTarget.match` folds spanning package metadata, naming, path, tasks, CLI words and reporting. Existing colocated `isDomain` is a control. Ensure imports for rules and generated config stay acyclic. |
| `cli/src/commands/Check/CheckAffects.schema.ts:128,135`, `CheckBaseline.schema.ts:271`, `CheckProfile.schema.ts:148,333`, `HostBudget.schema.ts:631,642,1068,1262` | Colocated verdict, timing, path, change, width and floor derivations. Catching only off-file code would miss these if the decision requires statics. |
| `cli/src/commands/Laws/{DeprecatedApis.check,FastRefresh.check,ModelInputs.check,Sweep.check}.ts:49,47,409,258` | Several direct `S.is(CodeFile)` aliases. Law-specific definitions of a test file are intentional and cannot be consolidated just because two guard names match. |
| `cli/src/commands/Laws/{Assertions.check.ts:181,214,BlockFiles.check.ts:440,RefCallbacks.check.ts:158,WorkflowFingerprints.check.ts:34}` | Private scanner-schema guards, often already beside their owner in a non-schema-suffixed file. Additional local examples are `internal/{atomBuildsCode,eventPropsCode,idiomsCode,moduleFoldersCode,tryCode,uiComponentsCode,uiHoldsCode}.ts`. |
| `cli/src/commands/Laws/{Tags.check.ts:167,185,Try.check.ts:151,157,168,Unchecked.check.ts:123,Unions.check.ts:113,128,Words.check.ts:151}` | Thin one-subject matcher bindings for law findings and names, many colocated in checker modules. Moving wrappers can be trivial; moving report formatting may introduce a dependency on the report module. |
| `cli/src/commands/SchemaIdioms/SchemaIdiomHints.rules.ts:147,351`, `SchemaIdiomHints.schema.ts:80`, `SchemaIdiomsRender.rules.ts:59,89` | Own scanner has direct wrapped imported `HintablePath` guard, anonymous const-kind guard, colocated `SchemaIdiomKind` key fold and separate `WireType` / `SchemaIndexEntry` render or rank folds. The hint's current kind key is part of persisted deduplication. |
| `cli/src/commands/Release/ReleaseVersion.rules.ts:85,99,132,148`, `Release.task.ts:1133–1137` | Three one-line readers over local codecs and a commit type fold. The two inline Git diff guards intentionally recognise the permitted cases from an open-ended Git alphabet. Turning them into a closed decode would lose the existing per-file report. |
| `cli/src/commands/Scratch/Scratch.task.ts:545`, `ScratchTools.task.ts:69`, `ScratchTemplates.data.ts:33,42` | Local `EndedLogLine` reader, local absolute-path guard, and colocated `TemplateKit` decision folds. Quoted template code on later lines belongs to a generated consumer and needs its own scanner treatment. |

## Standing instructions and integration

SF-8 at `docs/standards/schema-first.md:308` allows statics or colocated exports and gives a short grep smell check. The `behaviour-sits-on-its-schema` trait requires a static for an eligible pure single subject even in the schema's file, names decoders and guards explicitly, excludes tests and permits direct re-exports. The skill and the development prompt give an independent rule: `.agents/skills/schema-first-development/SKILL.md:174`, `.agents/skills/effect-first-development/SKILL.md:107` and `docs/standards/schema-first-development-prompt.md:653–699` teach free Effect codecs, including hoisted bindings and parse-options bindings. A ruling needs to distinguish domain operations, intrinsic schema API, and codecs before turning the trait into a mechanical check. The trait is advisory at the per-change MCP check in `docs/standards/traits.md:68–73`. No dedicated blocking SF-8 law registration was found.

The active Claude Code advisory is `.claude/settings.json:125` under `PostToolUse` for `Edit|Write`; it invokes `hook schema-idiom` with a five-second timeout. `commands/Hook/Hook.command.ts:130,148` registers it, `Hook/EditHook.task.ts:371–404` finds the edited checkout and relays the hook, and `SchemaIdioms/SchemaIdiomsHook.task.ts:47–57` registers the field-name scanner with `IdiomHook/IdiomHook.task.ts`. That scanner calls the OXC-based pure source pass at `SchemaIdiomHints.rules.ts:502,522`; its hint identity is field plus hint kind. The CLI `schema-idioms hint` uses the same hints and is registered in `Root.command.ts:87`, with grouped dispatch at `Groups.command.ts:399`. Current behavior is advisory with a state file and a bounded hint count. The separately registered `hook idioms` reuses the edit/checkout machinery, can issue law refusals, then adds temporal/filter advice. Existing parser and hook fixtures are in the CLI test tree.

A new advisory can reuse the shared scanner/checkout/hook code and key each hint by the operation declaration and category. Keep existing field-suggestion keys and state semantics. If a deterministic blocking law is ratified, `commands/Laws/IdiomRules.check.ts` and `Laws/internal/listed.ts` model the standard source-reader and ledger path. The old schema-and-unions census is historical and current `unions:check` covers tag comparisons and unclosed unions independently.

## Deterministic tells and controls

- Resolve a call of an `effect/Schema` namespace import, including aliases, to the named operation and binding. A bare `S` spelling is insufficient. A declaration returned by a function, an expression applied at a boundary, and a reusable facade are different tells.
- Start with reusable bindings whose first argument resolves to a named schema. Cover top-level and nested assignments and thin invocation wrappers. Track module-local declaration, explicit source imports and supported export mappings before claiming an owner. `S.toType(X)`, `X.fields.key`, `S.fromJsonString(X)`, generic `schema` and anonymous expressions each need their own policy. They do not imply the same owner as a bare `X`.
- `const f = Union.match({...})` with a resolved local schema is recognizable. `const f = Union.match` can be a pure alias; `Laws/internal/ontologyTermsCode.ts:122` provides the control. A match with a subject and cases is typically control flow at the caller. Single-case `Union.isAnyOf(["Case"])` can often use an existing case guard. Keep built-in `Option.match`, `Result.match` and in-memory `Data.TaggedEnum` outside a schema owner rule.
- `const emptyX = X.make({})` and direct forwarding `(input) => X.make(input)` are strong hints. A make result may instead be a default for one screen or algorithm, a mutable initial collection, or a fixture. The file alone cannot establish schema-wide semantics.
- A typed function accepting one schema value plus ordinary parameters is only a candidate. Purity, dependency direction, boundary-specific serialization, review wording, algorithms, and multiple inputs require judgment. Retain explicit test controls for `TestSchema`, `Arbitrary.schema`, strict parser options and decoded-side projections.
- Existing tests measure behavior independently by invoking Effect Schema operations on the schema. Examples include `modeling/schema/test/LiteralKit.test.ts`, `modeling/vocabulary/test/Rules.test.ts`, `modeling/xlsx/test/unreadable.test.ts` and `tooling/tool/cli/test/SchemaIdiomsCommand.test.ts`. They should keep exercising the actual contract.

## Actual SchemaUtils API

`packages/foundation/modeling/schema/package.json` explicitly exports both `@beep/schema/SchemaUtils` (barrel re-export in `src/SchemaUtils/index.ts`) and `@beep/schema/SchemaUtils/withStatics` (direct implementation). Both provide the named `withStatics`. It is dual and returns `Schema & Statics`. The piped form is `withStatics((schema) => ({ ... }))`. SchemaUtils has no general decoder/guard attachment facade in this checkout. Its `toEquivalence` subpath exports `alwaysEquivalent`, the constant equivalence thunk for `S.overrideToEquivalence`. The structural derivation comes from `S.toEquivalence`. `withLiteralKitStatics` is a separate adapter for retaining an existing literal kit's prescribed statics when a wrapper loses them.

`withStatics` installs descriptors onto the supplied object and reattaches them through its wrapped `.annotate`. Its preservation guarantee covers that method. Put it after schema construction and annotation, avoid its use on a shared upstream schema singleton, and preserve native helpers and type inference. Constructor classes can use ordinary TypeScript statics. The installer and barrel are vendored and checked against a pinned upstream hash.

## Migration reconciliation

The intrinsic pass resolved module-local schemas, explicit workspace imports, package exports, and re-exports before naming an owner. It attached operations to 402 named owners in the first pass and removed 124 local aliases in a separate pass. Later passes covered the six explicit decoded-side XLSX and replay views, named codec factories, and ordinary array forms. The collection pass migrated 17 owners across 27 files, including the ingest driver's `ObjectKey.Collection.decodeEffect`. Parse options stay at the point of use, with any original invocation options applied last.

The matcher pass moved 140 colocated folds and updated direct, namespace, and dynamic import callers. It covered report findings, reader words, and value-local decisions. A follow-up moved off-file folds whose dependencies were already available to the owner, including `KindTag.tagWord`, `SchemaIndexEntry.kindRank`, `PackageTarget` naming rules, and CI reference and release decisions. Runtime dispatch now reads the same static from the module loaded on demand.

| Area | Reconciliation |
| --- | --- |
| Enrollment and briefing | `LocalEnrollment.toEnrollment` and `LocalEnrollment.FromJson` have one owning declaration. Capture and transfer read them from the class. The public enrollment still omits local clone paths. `BriefingSubject` carries its equality and distinct JSON readers. |
| CSV and XLSX | Native union guards replace repeated one-case CSV matcher aliases. `CsvWrittenCell.empty` and `SheetLayout.empty` retain the same defaults. XLSX retains its field codec types, including range and column arrays, when installing constructor defaults. Explicit decoded-side checks use `.Decoded`. Configured `Csv.bind(codec)` and arbitrary-generation projections take a schema at runtime. |
| CLI formats | `PositiveIntegerText` supplies the equivalent reads of positive width and process numbers and plan counts. The signed integer and unsigned fraction formats in `/proc` keep their lexical rules. `LogLineNumber`, `GraphqlEnvelope`, `BrowserDateText`, and `LegacySortingJson` own the readers for their boundaries. Structural JSON uses `JsonValue.FromJson`, which rejects numeric overflow. `UnknownValue.FromJson` leaves value constraints to the next schema. |
| Setup and hook state | `Found.initial` runs the checked constructor with its discovered preview. `Found.update` remakes the value. `IdiomSeenHints.FromJson` keeps the production SHA-256 filter. Hook tests read raw state through their own view where they verify removal of obsolete entries. |
| Rendering and algorithms | `RunStatus`'s icon selection needs React component imports. The runner keeps the file-write unwrapping of its secret values and redacted display in one service. CLI formatters that need local renderers or command dependencies stay in that layer. Examples include `CheckSummary.task.ts`'s diagnostics renderer and `Ci.rules.ts`'s runner output assembly. Coherence checks, table grouping, and schema-configured factories continue to take their whole input. |
| Upstream sources | The pinned Email, CalendarDay and other vendored implementations retain their upstream operations. The approved LiteralKit patch keeps `Kit.is.Case` and makes `Kit.is(input)` follow the current schema's checks. Fixtures cover refinements, annotation and brand derivation, mixed literals, narrowing and reserved function property keys. The vendor sync recipe records exact replacements. |

Focused verification passed for the schema package (93 tests), identity (21 tests with one skipped), CSV (158 tests), XLSX after upstream integration (213 tests), app-map (39 tests), agent-record (39 tests), and nine CLI test files (223 tests). The CLI subset covers the check summary, process table, registry order, infrastructure setup and plan, scratch templates, hook state, and documentation model. Registry order, dependency cycles, source formatting, logging privacy, and vendor verification ran separately. The repository-level gate and publication receipt are tracked in the main plan.
