---
type: Research
title: PathFilter review sites
description: Baseline seed and write locations assigned to the PathFilter module reviewer.
---

# PathFilter review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/Build/BundleReport.rules.ts` |  | 148 MutableHashMap set; 149 MutableHashMap set |
| `apps/inventory/src/web/Gallery/JobsReview.component.tsx` |  | 177 A append |
| `apps/inventory/test/server/AddressLimit.test.ts` | 202 lines → 206 push | 53 MutableHashMap set |
| `packages/access/domain/src/People/People.handler.ts` |  | 102 store add |
| `packages/access/web/test/SignIn/SignIn.form.test.ts` | 366 asked → 377 push, 382 push, 388 push; 393 signedIn → 398 +=; 418 focused → 424 push; 1108 spans → 1115 push; 1204 spans → 1234 push; 1205 exported → 1210 push | 345 registry set; 349 registry set; 565 opened.registry set; 1301 registry set; 1326 registry set |
| `packages/catalog/domain/test/ConfirmPress.api.test.ts` |  | 123 A append; 134 HashMap set |
| `packages/catalog/domain/test/FailedWrites.test.ts` |  | 77 MutableRef set; 78 MutableRef set; 394 A append |
| `packages/catalog/domain/test/ImportStatus.api.test.ts` |  | 176 HashSet add |
| `packages/catalog/web/src/Review/ImportReview.rules.ts` | 555 seen → 558 push |  |
| `packages/catalog/web/test/support/draftWorldParts.ts` | 212 notApplied → 242 push; 213 decidedSince → 235 push | 71 R set; 85 R set; 88 R set; 90 R set; 93 R set; 187 R set; 246 R set; 295 R set; 297 R set; 325 R set; 573 R set; 602 R set; 620 R set; 683 R set; 746 R set; 776 R set; 787 R set |
| `packages/client/test/ApiWrites.atoms.test.ts` | 58 attempts → 61 push, 76 =, 88 =; 106 attempts → 111 push; 107 times → 112 push; 152 attempts → 155 push | 66 Context add; 117 Context add |
| `packages/client/test/Predicted.atoms.test.ts` |  | 238 registry set; 269 registry set; 274 registry set; 295 registry set; 301 registry set; 305 registry set; 333 registry set; 399 registry set; 400 registry set; 467 registry set |
| `packages/client/test/Press.atoms.test.ts` | 39 logs → 41 push, 86 =; 50 seen → 55 push, 60 push; 127 seen → 134 push |  |
| `packages/client/test/SignedIn.atoms.test.ts` | 77 got → 81 push; 226 left → 227 push | 104 t.registry set; 105 t.registry set; 108 t.registry set; 118 t.registry set; 119 t.registry set; 122 t.registry set; 123 t.registry set; 137 t.registry set; 151 registry set; 153 registry set; 155 registry set; 157 registry set; 158 registry set; 169 registry set; 171 registry set; 172 registry set; 174 registry set; 189 registry set; 196 registry set |
| `packages/drivers/d1/src/DrizzleCheck.rules.ts` |  | 159 MutableHashSet add |
| `packages/drivers/d1/test/DrizzleCheck.slow.test.ts` |  | 118 A append; 122 A append |
| `packages/ontology/test/Commands.test.ts` |  | 110 A append |
| `packages/tooling/tool/agent-record/test/EraseWorker.test.ts` | 123 entries → 128 push |  |
| `packages/tooling/tool/cli/src/commands/Decisions/Freeze.check.ts` | 346 added → 356 =; 347 missing → 369 =; 348 findings → 367 =, 390 =; 349 compared → 364 ++ | 179 R set; 356 R set; 369 R set; 390 A append |
| `packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts` |  | 915 MutableHashMap set; 919 MutableHashMap set; 951 A append |
| `packages/tooling/tool/cli/src/commands/Docs/DocLinks.rules.ts` |  | 146 MutableHashMap set; 149 A append; 180 MutableHashMap set; 181 MutableHashMap set; 183 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/DocModel.schema.ts` |  | 1301 MutableHashSet add; 1310 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Laws/ConflictMarkers.check.ts` | 54 found → 66 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts` | 696 fresh → 700 push | 805 A append; 809 A append; 821 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/importPathsCode.ts` | 317 found → 325 =; 530 seen → 533 = | 89 A append; 325 A append; 533 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/stateFilesCode.ts` |  | 209 A append |
| `scratchpad/experiments/data-table/DataTable.test.ts` | 40 registry → 42 set; 56 registry → 58 set |  |
| `scratchpad/experiments/data-table/primitives/GridRegion.runtime.ts` |  | 265 registry set |

## Effect PathFilter at the repository pin

Read `~/YeeBois/references/effect/effect/packages/effect/src/PathFilter.ts` at reference commit
`0b60d24d11` and the installed `node_modules/effect/src/PathFilter.ts` from Effect 4.2.0. Both
files transpile to identical JavaScript. The installed file repeats documentation on overloads
and has different line numbers after `exclude`. The public module is marked unstable.

| API | Reference / installed lines | Fit and behavior |
| --- | --- | --- |
| `PathFilter`, `PathMatcher`, `ExcludeRule`, `IncludeRule`, `Rule`, `Match`, `Input` | 68–218 / 68–218 | A filter holds ordered rules, a default and restrictions. A matcher gets a path relative to its scope and a directory flag. Its optional `matchesBelow` hint must be deterministic and must allow traversal whenever a descendant could match. `Match` reports `None`, `Include` or `Exclude` and carries the deciding rule when one exists. |
| `isPathFilter`, `make`, `empty` | 201–266 / 201–266 | The guard checks the filter marker. `make` consumes the iterable of rules once, preserves rule order and keeps paths the rules leave undecided. `empty` keeps everything. |
| `fromInput`, `select` | 301–350 / 301–350 | `fromInput` passes existing filters through and uses default exclusion only when the input contains a positive string pattern. Rule-only input defaults to inclusion. `select` always defaults to exclusion. A leading `!` excludes and `\!` escapes the prefix. Positive strings skip dot names by default. Negative strings and explicit rule constructors match dot names unless the rule was constructed with `dot: false`. The selection-level `dot` flag applies to positive strings. |
| `exclude`, `include` | 415, 450 / 415, 535 | Both construct scoped rules with optional `directoryOnly`. Exclusions default to `barrier` and inclusions to `self`. A barrier on an ancestor prevents a later inclusion below it. An `inherit` rule propagates a change in the directory's decision to descendants, which later rules can override. String globs are anchored at scope. Absolute patterns, escaped slashes, parent segments, and empty, dot or parent segments inside a nonempty scope are defects. |
| `concat`, `restrict` | 494, 539 / 630, 741 | `concat` appends ordered rules and requires equal defaults and no restrictions on either input. `restrict` evaluates filters separately and keeps a path only if every filter keeps it. Use it to apply ignore rules to a selection without letting an ignore-file re-inclusion widen that selection. |
| `match`, `excludes` | 603, 666 / 861, 1009 | `match` gives the last applicable decision, subject to barriers. A restriction can exclude by default and yield `None` as its reason. `excludes` applies every relevant default to answer the boolean question. Pass a slash-separated path relative to the same root as the rules. Empty and dot segments are skipped. A parent segment throws. Pass `directory: true` for the final component because a trailing slash does not convey directory type. Ancestors are evaluated as directories. |

The reference engine in `src/internal/pathFilter.ts:173–315` compiles scopes and advances each rule's state
along the path. Its weak evaluator cache at lines 316–336 reuses compiled rules by filter identity.
`FileSystem.glob` can use this engine to prune directory traversal and treat links according to entry type.
For already enumerated paths, construct the filter once and apply `!PathFilter.excludes(filter, relativePath)`
as a predicate. None of these 28 files builds a path selection. The two lexical path normalizers must consume
`..` by dropping the previous component, while PathFilter rejects it. The syntax walks select AST node types,
the freeze checks select domain outcomes, and the bundle command filters **chunk names** by a literal substring.

## Dispositions

| Assigned file | Result or retained state |
| --- | --- |
| `BundleReport.rules.ts` | Fold both levels of rendered-size totals with persistent `HashMap`. Record the first encounter of each chunk and each owner so ties in descending-size order still appear in input order, including at the eight-owner cutoff. Keep the size threshold and substring filter. The fold stores totals per chunk and owner, with no retained copy of every module part. |
| `JobsReview.component.tsx` | The append is the user's React state update. Removing a prior occurrence and re-adding the code is a recency operation on existing state. |
| `AddressLimit.test.ts` | The counter map models an address limiter across calls. The log array records logger callbacks during the provided effect. Both are observed across effect boundaries. |
| `People.handler.ts` | `store.add` is a service write for one command. |
| `SignIn.form.test.ts` | Keep request, focus, span and exporter callbacks and the signed-in count. Calls can occur after setup or from a managed runtime. The registry writes dispatch form submissions and test actions. |
| `ConfirmPress.api.test.ts` | Keep the held-delivery queue and release through `Ref.getAndSet`. The compared-map write arranges the fixture's store before dispatch. |
| `FailedWrites.test.ts` | Keep the resettable fault injection reference and logger callback recorder. |
| `ImportStatus.api.test.ts` | Keep the shared set of removed members. Readers observe it after test actions. |
| `ImportReview.rules.ts` | Use lazy `Iterable.scan`, `filterMap` and `take(3)` for distinct, nonblank samples. Retain `A.contains` equality and stop before reading any cell after the third distinct value. |
| `draftWorldParts.ts` | Partition a save traversal's returned rows into applied outcomes and decisions made since the save. A stale accept is reported only on the applied side. World updates still run in row order, and the copied decision snapshot is still published once if it changed. The other record writes maintain the simulated histories and lifecycle across commands. |
| `ApiWrites.atoms.test.ts` | Keep attempt and timestamp recorders. Retry callbacks produce the entries and tests inspect and reset the lists between fiber runs. |
| `Predicted.atoms.test.ts` | Keep registry actions that drive pending, refused and confirmed states observed across tests' effect boundaries. |
| `Press.atoms.test.ts` | Keep logging, completion and call-return recorders. Timing between callbacks, a caller returning and a deferred wakeup is what the tests assert. |
| `SignedIn.atoms.test.ts` | Keep shared save and leave callback recorders. Registry writes change the active account and exercise state lifetime. |
| `DrizzleCheck.rules.ts` | `A.mapAccum` threads a persistent name set. Keep duplicate checks in encounter order and skip dialect rendering for a name already seen, even if its first occurrence was itself invalid. The other reducer tightens an already seeded rule. |
| `DrizzleCheck.slow.test.ts` | The two appends extend already-mapped SQL columns and bindings with the final target pair. The loops in test setup perform sequential writes. |
| `Commands.test.ts` | Keep the intercepted filesystem writes as observations of what the CLI produced. |
| `EraseWorker.test.ts` | Return segment entries from `Effect.forEach` at concurrency 1. Digest and put each segment in input order, then encode and put one manifest. The other loops drive HTTP requests, write fixtures or assert outcomes. |
| `Freeze.check.ts` | Traverse changed files in sorted order with `Effect.forEach` at concurrency 1. A failed `git show` exits before later reads and returns the same Uncompared report. Repository failures propagate as before. Build record projections and the held count from the traversal. Partition move matches, remove unique destinations from fresh decisions, and append removed-file findings after content findings in their original order. The masking helper already folds its cursor map beside the seeded body. |
| `Deps.task.ts` | Keep the rollback journal and first-capture guard. It is populated across primary drift, version-sync drift, and install stages, and the rollback reads it after writes or failure. The appended install finding extends an existing plan. |
| `DocLinks.rules.ts` | Build exact lookup indexes from entry iterables and candidate indexes by grouping. Exact keys keep the last record, with twin ranges mapped to the enclosing API. Grouped candidates keep encounter order and an API whose two names agree appears once. |
| `DocModel.schema.ts` | Count FQNs with `HashMap.modifyAt`. Search for the first repeat with a lazy scan and a persistent set. Preserve the first second-occurrence diagnostic and terminate the scan as soon as it is known. |
| `ConflictMarkers.check.ts` | Scan indexed lines, carrying fence and conflict state, then keep the optional line numbers. The scan consumes one pass and keeps only the current state and emitted positions. |
| `Defaults.check.ts` | Count held code occurrences, then consume one count per matching current occurrence. Report excess occurrences in input order. This removes the repeated search and splice of the old list. The other appends add findings to existing results. |
| `importPathsCode.ts` | Consume the shared preorder syntax iterator with lazy `filterMap` for specifiers and React references, preserving parents and order. The path normalization fold keeps a reversed persistent stack and reverses once at the end, with no per-component array copy. |
| `stateFilesCode.ts` | Use the same reversed-stack fold for this lexical normalizer. Empty and dot components are skipped and leading parent segments clamp at the root. |
| `DataTable.test.ts` | Keep atom registry writes and disposal. They test selection and query lifecycle. |
| `GridRegion.runtime.ts` | Keep registry updates and DOM tab-index writes. They drive the grid's live focus state. |

`Effect.forEach` at installed `src/Effect.ts:1165` collects effects' successes in input order. Set
concurrency to 1 when the next operation must wait for the previous one. `Array.partition` at
`src/Array.ts:8530` consumes `Result` values and returns successes before failures. `Iterable.scan`
at `src/Iterable.ts:699` emits the initial state and has no index parameter. Use entries when the index
matters. Its `take` at line 947 caps pulls on the source. `Iterable.filterMap` at line 3483 also
expects `Result`, so adapt an Option reader with `Filter.fromPredicateOption`. The already-owned
arrays are built at the boundary with `A.fromIterable`.

## Focused proof

- The repository CLI selection passed 253 tests across `ConflictMarkers`, `Defaults`, `ImportPaths`,
  `BlockFiles`, `DocBlock`, `DocLaws`, `DocModel`, `DocModel.property` and `DecisionsFrozen`.
  The four doc suites also passed all 69 tests after the final lazy index and duplicate-search edits.
- `DrizzleCheck.test.ts` passed 43 tests. The D1 source project also type-checked.
- `ReviewRules`, `MatchStep`, `ModelColumnMatch` and `DraftModel` passed all 31 tests on the latest
  focused rerun. The 14 selected `Draft.state` regression cases passed. The full draft state run ended
  without a verdict, and the one-person fold rerun was stopped when the workstation became compute
  constrained. An earlier catalog run had stopped at a CSV reader error in the shared worktree.
- `EraseWorker.test.ts` passed on its latest run. Earlier runs with both the original and migrated
  fixture reached the same final fingerprint-erasure assertion and failed there. The agent-record
  test project later type-checked.
- Direct checks against the installed PathFilter covered dot paths, restrictions, the default when
  `match` reports `None`, an inherited exclusion versus a barrier, and rejection of parent segments
  and mismatched concat defaults. A bundle report check exercised tied chunk and owner totals,
  zero-rendered parts and filtering. A review-column check exercised blank and duplicate samples,
  order, empty inputs and a throwing getter immediately after the third distinct sample.
- Targeted `tsrs` runs for the repository CLI, app CLI and catalog-web test projects reported zero
  diagnostics in the assigned files and nonzero exits for diagnostics elsewhere in the shared
  worktree. Formatting and the whitespace diff check passed on the assigned edits.
