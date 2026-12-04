---
type: Research
title: Tooling Effect filter audit
description: The tracked tooling census, migration decisions, and behavioral evidence for the three approved Effect filter traits.
---

# Tooling Effect filter audit

The audit starts at `63467f26d5b78d612fc5a41a309ff8fc7c27078a` on `refactor/effect-filter-idioms`.
Paths in the inventory tables start at `packages/tooling/tool/`. Line numbers in the baseline inventory locate the
original code. The implementation and checks ran in `.claude/worktrees/effect-filter-idioms`.
The three traits and the [goal spec](SPEC.md) set the migration criteria.

## Coverage

`git ls-files packages/tooling` lists 682 tracked files in two packages. OXC parsed all 644 TypeScript files
without a parse error in the baseline and current-tree structural scans.

| Package | Source TypeScript | Test TypeScript | Config TypeScript | Other tracked files | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| `tool/agent-record` | 37 | 14 | 1 | 13 | 65 |
| `tool/cli` | 389 | 201 | 2 | 25 | 617 |

The remaining 38 files are 34 JSON files, two systemd units, and two license files. They include 23 ledgers,
package and TypeScript manifests, the CLI's Turbo and lint config, and three other JSON inputs or fixtures. The
JSON and systemd files express runner, tool, or data contracts. The approved traits govern TypeScript code.

The text census used `git grep -nE` and `git grep -lE` against the baseline with `packages/tooling/*.ts`.
Counts are matching lines and distinct files. Search families overlap.

| Search family | Lines | Files | What was inspected |
| --- | ---: | ---: | --- |
| Collection extraction | 366 | 149 | `getSomes`, `getSuccesses`, `filterMap`, `fromPredicateOption`, `O.toArray`, `A.fromOption` |
| Ordered cases and unwraps | 1812 | 295 | `O.orElse`, `O.orElseSome`, `O.firstSomeOf`, `O.isSome`, `O.isNone`, `O.match`, `Result.orElse`, `whenFilter` |
| Open-input parsing | 260 | 124 | `Str.match`, regex `.exec` and `.matchAll`, Option and Result decoders |
| Filesystem enumeration | 93 | 51 | `repo.files`, `repo.entries`, `repo.tree`, `readDirectory`, `.glob` |
| Path rules | 977 | 235 | Prefixes, suffixes, globs, pathspecs, and explicit `PathFilter` references |

The independent OXC pass walked call expressions, including multiline calls, in source, tests, and configuration.
It counted map-and-compact, `flatMap` over Option-to-array, both orders of map/filter, direct adapters, and the
approved APIs. It also looked at collection pipelines and first-match readers. Manual inspection followed regex
captures and their fallbacks, checked whether filters supplied data or only membership, and traced the path inputs
back to their listing roots. The parent owns `cli/src/commands/Hook/` and `cli/test/HookCommand.test.ts`. The
baseline scan included them. The new `FilterIdioms.rules.ts` and its test examples belong to that same assignment.
Their matches are authoring advice and fixture source, separate from the tooling migrations.

## Collection extraction

Of 101 baseline `A.getSomes(A.map(...))` calls, 98 migrated and three stayed. Of 34 `A.flatMap` calls whose
callback converted an Option to an array, 31 migrated and three stayed. The audit also found repeated path extraction
in `internalFolders` and two record map-and-compact calls in `BlockFiles.check.ts`. The 169 baseline
filter-then-map and 30 map-then-filter calls were screened for repeated extraction. Most use a plain membership
check and a separate projection, for example `SessionTrace.turns`, `Docs/DocBlock.categories`, and
`VersionSync.asked`.

### Map and compact migrated to a single filter

Each site below uses `A.filterMap` with `Filter.fromPredicateOption` for a unary reader, except the indexed
`sectionAfterTag` case, which returns its Result directly and preserves the original section offset.
The callbacks retain the same input order and precisely the values the Option pass kept. The tests use the same
idiom when a fixture helper is itself collecting an optional value.

| Path | Baseline locations |
| --- | --- |
| `agent-record/src/Capture.task.ts` | `entries` L268 |
| `agent-record/src/Claims.rules.ts` | `observed` L165 |
| `agent-record/src/MergeLinks.rules.ts` | `branchCounts` L83, `found` L94 |
| `agent-record/src/Rebuild.task.ts` | `t3ReceiptNotices` L121 |
| `agent-record/src/T3CodeReader.service.ts` | `ids` L134 |
| `cli/src/GitAnswer.schema.ts` | `recordsOf` L29 |
| `cli/src/commands/Ci/Ci.task.ts` | `ledgerNames` L80 |
| `cli/src/commands/ConfigSync/ConfigSync.task.ts` | `names` L925 |
| `cli/src/commands/Decisions/Decisions.task.ts` | `entries` L357 |
| `cli/src/commands/Deps/Deps.task.ts` | `comparable` L607 |
| `cli/src/commands/Docs/CommandsPage.rules.ts` | `commandAt` L42, `lawsSection` L223, `lawsSection` L232 |
| `cli/src/commands/Docs/DocBlock.rules.ts` | `sectionAfterTag` L862 |
| `cli/src/commands/Docs/DocFacets.rules.ts` | `classified` L475, `annotationsIn` L684 |
| `cli/src/commands/Docs/DocLinks.rules.ts` | `writtenLinks` L62 |
| `cli/src/commands/Docs/DocModel.task.ts` | `unresolved` L160 |
| `cli/src/commands/Docs/DocSource.rules.ts` | `membersOf` L528, `readSource` L1202, `matches` L1228 |
| `cli/src/commands/Docs/DocumentTypes.check.ts` | `held` L512 |
| `cli/src/commands/Docs/Examples.rules.ts` | `fencesAmong` L150 |
| `cli/src/commands/Docs/Graph.task.ts` | `types` L177, `unparsed` L189 |
| `cli/src/commands/Docs/Map.check.ts` | `copies` L110 |
| `cli/src/commands/Docs/Map.rules.ts` | `closings` L99 |
| `cli/src/commands/Docs/Rework.rules.ts` | `steps` L23 |
| `cli/src/commands/Docs/Units.rules.ts` | `graph` L82 |
| `cli/src/commands/EffectIdioms/EffectIdioms.task.ts` | `onEmpty` L101, `onEmpty` L102 |
| `cli/src/commands/EffectIdioms/EffectIdiomsExtract.task.ts` | `patternTarget` L123 |
| `cli/src/commands/IdiomHook/IdiomHook.task.ts` | `renderFresh` L228 |
| `cli/src/commands/Infra/PlanCheck.check.ts` | `resources` L181 |
| `cli/src/commands/Laws/AtomBuilds.check.ts` | `homes` L294 |
| `cli/src/commands/Laws/Boundaries.check.ts` | `fromRootFiles` L1200, `fromRootManifest` L1219, `drizzleFindings` L1336, `fromManifest` L1448 |
| `cli/src/commands/Laws/Comments.check.ts` | `decisionPointersSpec` L171, `onSuccess` L206, `ledger` L454 |
| `cli/src/commands/Laws/DocOverloads.check.ts` | `classified` L345 |
| `cli/src/commands/Laws/ModelInputs.check.ts` | `imported` L512 |
| `cli/src/commands/Laws/ModuleFolders.check.ts` | `packages` L328 |
| `cli/src/commands/Laws/internal/atomNamesCode.ts` | `declarations` L357 |
| `cli/src/commands/Laws/internal/commentsCode.ts` | `commentLines` L116, `provenanceOffsets` L235, `pathOffsets` L297, `bodiesOf` L314, `hazardOffsets` L340, `pointersIn` L357, `inlinePointerOffsets` L364, `declared` L382 |
| `cli/src/commands/Laws/internal/componentNamesCode.ts` | `exportedNames` L194, `componentFaults` L257 |
| `cli/src/commands/Laws/internal/identityFix.ts` | `oldImportNames` L242, `aliases` L263, `onSome` L1161, `listed` L1164, `aliasIds` L1256 |
| `cli/src/commands/Laws/internal/identityPackage.ts` | `pendingNames` L107 |
| `cli/src/commands/Laws/internal/identitySyntax.ts` | `keepSome` L46 |
| `cli/src/commands/Laws/internal/idiomsCode.ts` | `comments` L304 |
| `cli/src/commands/Laws/internal/internalsCode.ts` | `fits` L182, `candidates` L215, `needed` L548, `fileNamed` L574 |
| `cli/src/commands/Laws/internal/literalCaseCode.ts` | `onSome` L195 |
| `cli/src/commands/Laws/internal/ontologyTermsCode.ts` | `handKeysOf` L339, `declared` L384 |
| `cli/src/commands/Laws/internal/promiseCode.ts` | `importedNames` L134 |
| `cli/src/commands/Laws/internal/propsTypesCode.ts` | `typesDeclaredIn` L111 |
| `cli/src/commands/Laws/internal/tryCode.ts` | `readStatements` L628 |
| `cli/src/commands/Laws/internal/uiComponentsCode.ts` | `declarationsOf` L487, `topStarts` L534 |
| `cli/src/commands/Laws/internal/uiPackages.ts` | `found` L197 |
| `cli/src/commands/Laws/internal/wordsCode.ts` | `places` L288 |
| `cli/src/commands/Mutants/Mutants.task.ts` | `names` L732, `first` L752, `chosen` L971 |
| `cli/src/commands/Patches/PatchesRead.task.ts` | `headers` L107 |
| `cli/src/commands/Pr/PrHook.rules.ts` | `refusalFor` L230 |
| `cli/src/commands/Pr/Provenance.rules.ts` | `markerLines` L201, `packetsOf` L282 |
| `cli/src/commands/SchemaIdioms/SchemaIdiomHints.rules.ts` | `rewritten` L579, `hints` L592 |
| `cli/src/commands/Scratch/Scratch.task.ts` | `includedBy` L693 |
| `cli/test/Corpus.test.ts` | `L773` |
| `cli/test/DocsCheck.test.ts` | `copies` L69 |
| `cli/test/EffectIdiomsIndex.test.ts` | `names` L265 |
| `cli/test/Kinds.test.ts` | `said` L252 |
| `cli/test/Map.test.ts` | `L202` |
| `cli/test/PushHook.test.ts` | `refusalOn` L28 |
| `cli/test/Switch.test.ts` | `findings` L51 |
| `cli/test/Sync.test.ts` | `valid` L231 |
| `cli/test/TurboCache.test.ts` | `models` L96 |

`GitAnswer.recordsOf` retains the same nonempty-line reader for all five codecs. Grep hits, pull merges, merges
with two parents, commit subjects, and remote refs retain the existing per-line reader, order, and treatment of
blank and malformed lines.

### Option-to-array collection migrated to a filter

The former callback produced zero or one values. These sites now select and extract that value together.
`PatchesCheck.shared` retains the index used to search earlier names and `Reverts.historyOf` retains the index
used to select the earlier blob. Those two callbacks return a Result at the original arity.

| Path | Baseline locations |
| --- | --- |
| `cli/src/Turbo.schema.ts` | `shared` L293, `lawsOf` L297 |
| `cli/src/commands/Check/CheckChange.task.ts` | `workspacePackages` L42 |
| `cli/src/commands/ConfigSync/ConfigSync.task.ts` | `pinned` L476, `pairs` L551, `rootTasks` L967 |
| `cli/src/commands/Deps/DepsLockfile.task.ts` | `fileTargets` L158 |
| `cli/src/commands/Infra/InfraSetup.rules.ts` | `providersIn` L392, `profilesOf` L398 |
| `cli/src/commands/Laws/BlockFiles.check.ts` | `webPackages` L1457 |
| `cli/src/commands/Laws/Boundaries.check.ts` | `resolveExport` L990, `byName` L1084 |
| `cli/src/commands/Laws/FallowProjects.check.ts` | `ignoredFolders` L169 |
| `cli/src/commands/Laws/Internals.check.ts` | `offered` L196 |
| `cli/src/commands/Laws/ModelInputs.check.ts` | `read` L359, `relatives` L503 |
| `cli/src/commands/Laws/OntologyTerms.check.ts` | `bases` L576 |
| `cli/src/commands/Laws/PatternKeys.check.ts` | `cleared` L366 |
| `cli/src/commands/Laws/internal/blocksCode.ts` | `onSome` L430, `onNone` L435 |
| `cli/src/commands/Laws/internal/refCallbacksCode.ts` | `onSome` L570 |
| `cli/src/commands/Laws/internal/stateFilesCode.ts` | `handed` L172, `readModuleImports` L192 |
| `cli/src/commands/Patches/Patches.schema.ts` | `touched` L204 |
| `cli/src/commands/Patches/PatchesCarry.task.ts` | `moving` L196 |
| `cli/src/commands/Patches/PatchesCheck.check.ts` | `naming` L593, `shared` L599 |
| `cli/src/commands/Pr/Reverts.task.ts` | `historyOf` L64 |
| `cli/src/commands/Scratch/Scratch.task.ts` | `learned` L977 |
| `cli/src/commands/Vendor/VendorSync.task.ts` | `found` L439 |
| `cli/test/DeployWorkflow.test.ts` | `stages` L329 |

`Laws/internal/internalsCode.internalFolders` now extracts the first literal `/internal/` under `src/` once.
The same offset backs its boolean predicate and selects the same folder when an internal folder is nested inside
another. `BlockFiles.check.blocks` and `folders` use `R.filterMap` to preserve the original record keys and
drop absent entries in one pass.

### Collection sites kept

| Location | Reason |
| --- | --- |
| `agent-record/src/T3Witness.task.ts` `parseT3.pages` | Each rejected page appends a `WitnessUnread` row with the segment and reason. The callback also preserves the relative page order used for the latest-page decision. |
| `cli/src/commands/Docs/DocSource.rules.ts` `blockOf.read`, `blockOf.see` | Link reading adds diagnostics. The `@see` pass records consumed node positions to associate later links in order. |
| `cli/test/CheckProfile.test.ts` `asked`, `parts`, `profiles` | Each helper starts from one Option for a regex match on one fixture line and returns at most one capture. The existing Option-to-array conversion expresses the fixture assertion. |
| `cli/src/commands/Laws/internal/ledger.ts` `packageFolders` | Two fixed prefixes and a suffix select a path and the same callback trims the suffix. The predicate is short and the final sort is explicit. |
| `cli/src/commands/Laws/internal/ledger.ts` `carriedOf` and `Defaults.check.ts` `carried` | Existing `R.filterMap`; the inline Result is already the selected record value. |
| `cli/src/commands/Laws/internal/literalCaseCode.ts` `marks`, `internal/unionsCode.ts` `declaredBy`, and `cli/test/Okf.test.ts` `refusedAt` | Already one `A.filterMap` pass with a Result reader. The OKF fixture uses its input line as the failure. |
| `cli/src/commands/Alchemy/AlchemyCeiling.rules.ts` `patterns`, `named`, `gapsIn`; `AlchemyCeiling.task.ts` `packagesOf`, `files` | All five baseline `Filter.fromPredicateOption` sites already pair the reader with `A.filterMap`. |
| `cli/src/commands/Docs/Corpus.check.ts` `found`, `held`; `cli/src/commands/Docs/DocSource.rules.ts` API reader; `cli/src/Text.schema.ts` frontmatter line reader | Existing `A.filterMap` callbacks use Results. Indexed callbacks retain the input index. |
| `cli/src/commands/Docs/Corpus.service.ts` `read`, `Docs/Examples.rules.ts` `assertions`, `Docs/RuleChecks.rules.ts` `unknown` and `held`, `agent-record/src/Capture.task.ts` `captured` | The Results are already present after effectful work. Failures are read separately where the caller reports them. |
| `cli/src/GitAnswer.schema.ts` `renamesOf` and `RawChanges` | The rename reader walks offset-dependent records. The raw-change reader keeps per-record decode outcomes until it has checked which ones failed. |
| `cli/src/commands/Laws/internal/effectImportsCode.ts` `Barrel`; `agent-record/src/OutcomeRates.task.ts` `judged`; `cli/src/commands/Vendor/VendorSync.task.ts` `queue` and `reached` | The input is already a collection of Options. The barrel code verifies all members before collecting, and the other sites keep Options from preceding reads. |
| `cli/src/commands/Laws/internal/atomBuildsCode.ts` `defaultsIn` and `readChildren`; `cli/src/commands/Pr/Provenance.rules.ts` `parts`; `cli/src/commands/Infra/InfraSetupSteps.rules.ts` `marks` | Small literal tuples combine independent optional fields. |

The baseline had 64 direct `A.filterMap` calls in 38 files. These are the remaining pre-existing Option-list
compactions in the structural census. Each receives options produced by an effect, loop, or literal collection,
or by a separate phase that inspects the options before compacting. Their decision is to keep.

| Path | Baseline locations |
| --- | --- |
| `agent-record/src/OutcomeRates.task.ts` | `judged` L52 |
| `cli/src/GitAnswer.schema.ts` | `renamesOf` L476, `RawChanges` L551 |
| `cli/src/commands/Alchemy/AlchemyInstall.task.ts` | `wrong` L194, `installed` L199 |
| `cli/src/commands/Ci/Ci.task.ts` | `wanted` L372 |
| `cli/src/commands/Conflicts/Conflicts.task.ts` | `replayed` L90 |
| `cli/src/commands/Decisions/Choice.check.ts` | `held` L177 |
| `cli/src/commands/Deps/Deps.task.ts` | `known` L880 |
| `cli/src/commands/Docs/Corpus.service.ts` | `read` L107 |
| `cli/src/commands/Docs/Map.check.ts` | `presentCopies` L116 |
| `cli/src/commands/Docs/Origins.task.ts` | `inheritedOrigins` L122 |
| `cli/src/commands/Docs/PlanChanges.check.ts` | `compared` L440 |
| `cli/src/commands/EffectIdioms/EffectIdiomsExtract.task.ts` | `extractEffectModules` L283 |
| `cli/src/commands/IdiomIndex/IdiomIndex.task.ts` | `diffIdiomIndexDirectory` L104 |
| `cli/src/commands/Infra/InfraSetupSteps.rules.ts` | `marks` L200 |
| `cli/src/commands/Laws/Comments.check.ts` | `governsProblems` L284 |
| `cli/src/commands/Laws/internal/atomBuildsCode.ts` | `defaultsIn` L373, `defaultsIn` L380, `readChildren` L398, `readChildren` L399, `readChildren` L403 |
| `cli/src/commands/Laws/internal/effectImportsCode.ts` | `Barrel` L307 |
| `cli/src/commands/Laws/internal/effectImportsJudge.ts` | `pieces` L319 |
| `cli/src/commands/Laws/internal/identityFix.ts` | `onSome` L1162 |
| `cli/src/commands/Laws/internal/promiseTypes.ts` | `placesOf` L354 |
| `cli/src/commands/Laws/internal/tagsCode.ts` | `placesIn` L988 |
| `cli/src/commands/Mutants/Mutants.task.ts` | `said` L670, `problems` L1047, `strays` L1070 |
| `cli/src/commands/Pr/PrHook.task.ts` | `pushHookOutput` L72 |
| `cli/src/commands/Pr/Provenance.rules.ts` | `parts` L132 |
| `cli/src/commands/Vendor/VendorSync.task.ts` | `queue` L261, `vendorClosure` L292 |
| `cli/test/InfraSetup.test.ts` | `L1667` |
| `cli/test/SchemaIdiomsHints.test.ts` | `L859` |
| `cli/test/UiPackages.test.ts` | `packages` L104 |

## Ordered parsing

| Location | Decision | Reason |
| --- | --- | --- |
| `cli/src/Specifier.schema.ts` `specifierPartsOf` | Migrate | The builtin and package parsers now pass their extracted scheme and captures to their handlers. Relative and alias checks still see the stripped text first. The unsupported-builtin case still reaches the package check and then the absolute fallback. The written specifier is preserved. |
| `cli/src/commands/Infra/InfraSetup.schema.ts` `envLineOf` | Migrate | Assignment is tried first against the raw line. The commented assignment then checks the trimmed input and keeps the original text under `Redacted`. Other lines keep that same original text. |
| `cli/src/Specifier.schema.ts` `specPartsOf` | Keep | Workspace and catalog are prefix cases, the version is one regex extraction, and three local prefixes share a path result. Address and Other are final classifications. |
| `cli/src/commands/Docs/Markdown.rules.ts` `autolinkOf`, `definitionOf` | Keep | `autolinkOf` runs each regex at most once and uses the existing Option chain to fall through when there is no capture. The definition regex already produces both alternative destination groups in one parse. |
| `cli/src/commands/Docs/Examples.rules.ts` `headingTitle` | Keep | The second regex is lazy, and both spellings already share one trim and nonempty check after capture. A first match with an empty trimmed title remains rejected. |
| `cli/src/commands/Docs/RuleChecks.rules.ts` `closingOf`, `closingOfRule` | Keep | Each form parses once. The outer function returns typed findings for missing, several, misplaced, and unreadable closing lines. |
| `cli/src/commands/Mutants/Mutants.task.ts` `whyProof`; `cli/src/GitAnswer.schema.ts` raw/status record parsing | Keep | The grammar depends on the accumulated parent rule or earlier git record. The state carries the line or field position and determines the next action. |
| `cli/src/commands/Check/CheckSummary.task.ts` fix-line locations; `cli/src/Sync.rules.ts` `objectOf`; `cli/src/commands/Laws/ModelInputs.check.ts` `expanded` | Keep | Each reads one regex match and its captures or offsets. Continuation and fallback use the data already read. |
| `agent-record/src/Rebuild.task.ts` `captureDay`; `cli/src/commands/Pr/Session.task.ts` session resolution | Keep | Fallback depends on which source supplied evidence, with the final regex used only for a missing date. Multiple inputs are involved. |
| `cli/src/commands/Alchemy/AlchemyCeiling.rules.ts` `memberPaths` and `cli/src/commands/SchemaIdioms/SchemaIdiomsRender.rules.ts` `sliceOfEntry` | Keep | The former reads known AST node shapes into one shared namespace lookup. The latter dispatches a tagged union through its owning matcher. |
| `cli/src/commands/Hook/EditHook.task.ts` path handling and `FilterIdioms.rules.ts` scanner | Parent | Editing logic and scanner fixtures stay with the parent. Generic `Match.when` and `S.makeFilter` in law scanners and schema checks have separate contracts. |

## Filesystem selection

| Location | Decision | Reason |
| --- | --- | --- |
| `cli/src/commands/VersionSync/VersionSync.task.ts` `versionSyncPlan.docsDocuments` | Migrate | Match relative to `docs`, keeping Markdown including hidden components and excluding only the top-level `qa` and `session` subtrees. `repo.files` still walks the same directories, and reads keep the original order and error behavior. |
| `cli/src/commands/Laws/EffectImports.check.ts` standing documents | Migrate | Keep the existing Git pathspec preselection. Root Markdown, `docs`, and agent documents use a root-relative policy with dots. The one excluded standard is excluded as a file, so a directory with the same spelling cannot block its descendants. |
| `cli/src/commands/Laws/Assertions.check.ts` code files | Migrate | Keep the original code suffix regex. Root directory exclusions live in one policy and apply before existence checks. |
| `cli/src/commands/Laws/OntologyTerms.check.ts` `present` file selection | Migrate | Keep the original code suffix regex. The self-exclusions still cover the literal `OntologyTerms` prefix in each of its two root-relative locations, including a directory with that prefix. |
| `cli/src/commands/Laws/Defaults.check.ts` `defaultsReads` | Keep | Its repo-relative regex treats line breaks in intermediate package-directory names differently from a globstar. A proposed selector differed on four valid edge paths. Existing vendor ownership checks stay in one place. |
| `cli/src/commands/Alchemy/AlchemyCeiling.task.ts` `codeBlocks`, `installedRelease`; `Patches/PatchesProve.task.ts` `node_modules` exclusion | Keep | Tracked enumeration already supplies the file types and uses a short fixed prefix list. The installed-release and patch-proving predicates use literal substrings, which can match inside a path component. |
| `cli/src/commands/Docs/Map.check.ts` `names`; `cli/src/commands/Docs/RuleChecks.check.ts` `files`; `VersionSync.task.ts` `filesIn`, `agentDocuments`, workflow and tsconfig callers | Keep | Direct-entry directory checks, short suffix tests, and fixed filenames describe the scope. |
| `cli/src/commands/Docs/Corpus.rules.ts` `corpusFolderOf`; `Conflicts/Conflicts.rules.ts` `kindOf`; `Laws/BlockFiles.check.ts` block placements | Keep | Classification returns a folder or case, and priority and exact filename suffixes inform later code. |
| `cli/src/commands/Docs/Examples.task.ts` and `cli/src/commands/Laws/Encoded.check.ts` `sources`; `Docs/DocExtract.service.ts` project selection | Keep | Dynamic package ownership, deepest workspace and tsconfig membership are part of selection. Path prefixes use literal workspace names, including any characters a glob would treat as syntax. |
| `cli/src/commands/Laws/PropsTypes.check.ts` `isPropsTypesFile`; `Laws/internal/listed.ts` owner and vendor pathspecs; `Laws/internal/statementLaw.ts` `isLeftOutBy` | Keep | Callers supply literal prefixes and combine source, test, vendor, or policy ownership independently. Git pathspecs retain their existing Git semantics. |
| `cli/src/commands/Laws/ModelInputs.check.ts` `globFits` and `readingOf`; `Check/CheckAffects.schema.ts` affected paths; `ConfigSync/ConfigSync.task.ts` workspace patterns | Keep | The pattern language belongs to Turbo, CI, or Bun. Readers also report the actual matched or negating pattern. |
| `agent-record/src/ClaudeCodeReader.service.ts` transcript listing; `Rebuild.task.ts` run and segment discovery; `Transfer.task.ts` outbox enumeration | Keep | Immediate subdirectories, enumerated file kinds, and ignored unreadable paths are specific to each filesystem operation and existing typed errors. |
| `cli/src/commands/Hook/EditHook.task.ts` file gate and `cli/test/HookCommand.test.ts` fixture | Parent | Existing edit gate and advisory examples are part of the parent's hook lane. |

## Final census

| Structural call family | Baseline | Final |
| --- | ---: | ---: |
| Array map and compact | 101 | 3 |
| Array flatMap over Option-to-array | 34 | 3 |
| Array filter then map | 169 | 166 |
| Array map then filter | 30 | 30 |
| Array filterMap | 64 | 194 |
| Array getSomes on existing options | 37 | 37 |
| Array getSuccesses on existing results | 5 | 5 |
| Record map and compact | 2 | 0 |
| Record filterMap | 2 | 4 |
| Filter.fromPredicateOption | 5 | 138 |
| Match.whenFilter | 0 | 4 |
| PathFilter.select and corresponding excludes | 0 pairs | 4 pairs |

The final OXC counts cover the same 644 tracked TypeScript paths. The remaining three map-and-compact readers
and three Option-to-array callbacks have explicit keep entries above. The 133 new unary adapters include the
four Match cases and two record filters. The three indexed migrations use direct Results. The four path policies
retain the original file enumeration.

## Behavioral evidence

- VersionSync ran against real temporary filesystem fixtures. It rewrote `.md`, hidden Markdown under a hidden
  directory, a filename with brackets, nested `qa` and `session` directories inside a guide, and `qa.md` and
  `session.md`. It preserved files under the two root evidence subtrees and an uppercase `.MD` file.
- A predicate comparison using installed Effect 4.2.0 covered 160 docs-relative paths for VersionSync, 1,828
  Git-selected document candidates for EffectImports, and 6,720 repository-relative paths each for Assertions
  and OntologyTerms. Those counts include constructed edge inputs. Each migrated selection had zero differences.
  The comparison also found that the previous code suffix regexes accept a trailing newline, so both code
  selectors keep their regex before the new path policy.
- The internal folder comparison matched the first directory and extracted prefix on 8,770 actual and constructed
  paths, including nested internal folders, an internal filename, and hidden and empty path components.
- The git codec suite covered blank text, malformed lines interleaved with accepted records, and the original
  encode formats. Specifier and InfraSetup suites exercised precedence, nonmatches, and redacted output. The
  JSDoc and patch suites covered indexed readers. The targeted pull-request fixture used local temporary Git
  history and verified that the revert guard still reports the correct earlier commit and subject.
- The CLI verification ran four groups. GitAnswer, VersionSync, Specifier, and InfraSetup passed 114 tests. The
  broader changed-area selection passed 1,562 tests across 78 files. The supplementary selection passed 31
  tests across four files. After the record and internal-folder changes, BlockFiles, Internals, and Kinds passed
  95 tests, and the targeted revert case passed separately. These selections overlap.
- Agent-record's focused capture, merge-link, rebuild, and T3 selection passed 12 tests across four files. Its
  supplemental T3, transfer and erase run passed eight tests across four files. These selections also overlap.
- The final source and test TypeScript checks passed in both tooling workspaces. Focused oxlint and oxfmt passed
  on the 88 changed tooling TypeScript files in this lane. The repo formatter excludes Markdown by configuration.
  The audit file passed Git's whitespace check.
- The advisory traits MCP returned an empty file and trait selection for the explicit nested-worktree paths.
  The automated traits review therefore did not run. The audit and targeted verification took place in the
  named worktree.

## Follow-up on optional singleton arrays

A review of Option matches returning an empty array or `A.of` found one more collection reader in `cli/src/commands/Laws/internal/identityCode.ts`. The checker and fixer now collect local identifiers through `identitySyntax.localNamedExports` with `A.filterMap`. Both skip re-exports, whole type-only declarations and missing local names. In mixed export lists, the checker skips individual type-only specifiers and the fixer retains their names. The outer statement loop retains its `A.flatMap` because a named export can contribute several names. The default export arm, the fallback in `commentsCode.declaredBy`, and the spread in the catalog draft test each expand a single existing Option.
