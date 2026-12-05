---
type: Research
title: JsonPatch review sites
description: Baseline seed and write locations assigned to the JsonPatch module reviewer.
---

# JsonPatch review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/DraftStore.slow.test.ts` |  | 312 HashMap set |
| `packages/access/web/src/People/People.atoms.ts` |  | 53 HashSet add; 92 registry set |
| `packages/catalog/domain/src/Draft/DecisionHistory.rules.ts` |  | 135 HashMap set; 135 HashMap set; 162 HashMap set; 174 HashMap set; 199 HashMap set; 219 HashMap set |
| `packages/catalog/domain/src/Draft/DraftStore.memory.ts` |  | 194 HashMap set; 199 A append; 206 HashMap set; 209 HashMap set; 211 HashMap set; 213 HashMap set; 214 HashMap set; 243 A append; 332 HashSet add |
| `packages/catalog/domain/src/internal/memoryDrafts.ts` |  | 148 A append; 195 A append |
| `packages/catalog/host/src/DraftStore.adapter.ts` |  | 881 db           .update(importDraft) set |
| `packages/catalog/web/src/Draft/Draft.runtime.ts` | 155 found → 158 push, 159 push | 108 registry set; 120 registry set; 190 registry set; 320 HashSet add; 372 registry set; 375 registry set; 380 HashSet add; 416 registry set; 420 registry set; 429 registry set; 536 HashSet add |
| `packages/catalog/web/src/Draft/DraftNaming.rules.ts` | 32 rows → 37 =; 33 beside → 38 = |  |
| `packages/catalog/web/src/Draft/RetryQueuedReviewAct.rules.ts` |  | 94 HashMap set; 99 A append |
| `packages/catalog/web/test/Draft/DraftModel.test.ts` | 526 writes → 543 push; 568 warnings → 571 push | 544 MutableHashMap set; 575 registry set |
| `packages/catalog/web/test/Draft/KeptRows.test.ts` | 67 kept → 77 =; 68 tab → 99 =; 69 listeners → 103 =, 109 =; 83 at → 86 +=; 91 count → 92 +=; 106 others → 108 push; 246 saves → 279 push; 251 commits → 286 push; 254 asked → 299 += | 118 browser.said push; 122 browser.said push; 300 held.current.registry set; 319 registry set; 325 registry set; 356 t.registry set; 408 t.registry set; 427 t.registry set; 484 t.registry set; 560 t.registry set; 563 t.registry set; 574 t.registry set; 576 t.registry set; 624 t.registry set; 799 t.registry set; 802 t.registry set; 814 t.registry set; 844 t.registry set; 935 t.registry set; 957 t.registry set; 963 t.registry set; 1005 t.registry set; 1047 t.registry set; 1050 t.registry set; 1089 t.registry set; 1131 t.registry set; 1169 t.registry set; 1226 reloaded.registry set; 1362 t.registry set |
| `packages/catalog/web/test/Draft/RefusedStorage.test.ts` | 62 unloads → 79 push, 85 splice; 117 taken → 118 push |  |
| `packages/catalog/web/test/Draft/ReviewActStorage.test.ts` | 75 writes → 79 push; 76 removals → 83 push; 124 read → 131 push; 125 erased → 135 push |  |
| `packages/catalog/web/test/Draft/SessionAsked.test.ts` | 162 server → 184 =; 168 saves → 203 push; 170 commits → 214 push; 226 drew → 235 push; 618 requests → 627 push, 628 push | 287 registry set; 352 t.registry set; 353 t.registry set; 414 t.registry set; 594 registry set; 637 registry set; 638 registry set; 648 registry set |
| `packages/catalog/web/test/Draft/StoredDraft.test.ts` | 45 kept → 56 =; 62 at → 65 +=; 70 count → 71 +=; 159 taken → 160 push | 95 browser.asked push; 202 registry set; 226 registry set |
| `packages/catalog/web/test/Draft/TakenBackWords.test.ts` | 107 saves → 117 push; 108 confirms → 122 push | 67 page.said push; 129 registry set; 133 registry set |
| `packages/catalog/web/test/Draft/UndoStays.test.ts` | 117 registry → 118 set |  |
| `packages/catalog/web/test/support/draftWorldPlay.ts` | 169 turn → 169 +=; 351 commands → 359 push |  |
| `packages/review/src/Draft/Confirm.rules.ts` | 163 ready → 171 push; 164 held → 182 push |  |
| `packages/review/src/Draft/DraftWords.rules.ts` | 90 tally → 95 +=, 98 += |  |
| `packages/review/src/Draft/values/Act.value.ts` |  | 65 MutableHashSet add |
| `packages/review/src/Draft/values/TotalCells.value.ts` | 23 completed → 82 add; 24 completedSources → 83 set |  |
| `packages/review/test/Draft/ReviewDecision.property.test.ts` |  | 303 HashMap set |
| `packages/review/test/Draft/TotalCells.property.test.ts` | 85 rechecks → 87 push |  |
| `packages/tooling/tool/cli/src/commands/Patches/Patches.schema.ts` |  | 192 R set; 197 R set |
| `packages/tooling/tool/cli/src/commands/Patches/PatchesInstalled.check.ts` |  | 151 A append |
| `packages/tooling/tool/cli/src/commands/Patches/PatchesRead.task.ts` |  | 74 patchInventory set |
| `packages/tooling/tool/cli/test/Patches.test.ts` |  | 726 Ref set; 749 A append |
| `scratchpad/experiments/data-table/table/QueryEdit.rules.ts` |  | 277 A append; 634 A append; 817 A append |

## Effect 4.2.0

The local reference at `~/YeeBois/references/effect/effect/packages/effect/src/JsonPatch.ts` and the worktree's installed `node_modules/effect/src/JsonPatch.ts` are byte-identical. Both package manifests say 4.2.0. The reference checkout is `0b60d24d116849917a0c10af76f05045e72d5470` and the source SHA-256 is `1799a57dcd0ca6a879c6ab13ba1811cea74c45caae949664ec11a872bd6a2fe1`.

| API | Source lines | Behavior |
| --- | --- | --- |
| `JsonPatchOperation` and `JsonPatch` | `JsonPatch.ts:64–103,140` | A patch is a readonly array of operations. The readonly `op` discriminant is `add`, `remove` or `replace`. Every operation has a JSON Pointer `path` and optional `description`. Add and replace carry `Schema.Json` values. That recursive type includes primitives, readonly arrays and string-keyed objects (`Schema.ts:18891–18909`). |
| `get(oldValue, newValue): JsonPatch` | `JsonPatch.ts:184–243` | Uses `Object.is` as the shortcut, then traverses object keys in lexicographic order and escapes them as pointer tokens. Compares arrays at equal positions and emits tail removals in descending index order before any tail additions in ascending order. A change of primitive or container kind emits a replace at the current path. The sequence is deterministic and may be larger than a minimal diff. |
| `apply(patch, oldValue): Schema.Json` | `JsonPatch.ts:287–295,308–424` | Applies operations in sequence and copies the target container and its ancestors per operation. An empty patch returns the original reference. An empty pointer permits root add or replace and returns the provided value directly. Root removal, malformed pointers, missing parents or target properties for remove/replace, and out-of-range array positions throw synchronously. Array add inserts, and `-` appends only for add. Object add can overwrite an existing own property. |
| `S.toDifferJsonPatch(schema)` | `Schema.ts:18811–18837`, `internal/schema/toDifferJsonPatch.ts:8–23` | Encodes typed values to JSON for diff and patch, concatenates operation arrays in order when combining, and decodes a changed JSON result. An unchanged JSON reference returns the original typed value. The synchronous codec and patch operations can both throw. |

`JsonPointer.ts:44,81` escapes and unescapes `~` and `/`. `JsonPatch.apply` expects pointer strings, including `""` for the document root, and rejects URI-fragment syntax. It exposes neither a typed failure channel nor a validator for incoming operation objects. The operation model covers no move, copy or test. Replaying many operations on a wide array can copy that array once per operation. The output can share unchanged subtrees and inserted values with its inputs.

The module fits an actual diff or replay contract over a JSON representation. None of the 29 assigned files calls it. The draft and review builders use domain equality and ordering over Options, branded values and maps, and the tooling runs Git patches through a repository service. Converting those inputs through JSON would introduce encoding, throwing and path semantics while retaining the need for a traversal. `get` itself allocates an operation array and passes it to its recursive helper (`JsonPatch.ts:184–195`). That array is private to the call.

## Dispositions

The baseline table above stays keyed to the original scan. This pass followed storage and registry methods, callbacks handed to fixtures, stream folds, existing reducers and accumulators written through helpers.

| File | Disposition |
| --- | --- |
| `DraftStore.slow.test.ts` | The `compared` set updates the in-memory store fixture. Its loops issue ordered database writes and assertions and return no collected results. |
| `People.atoms.ts` | `savingRoles` and `setRole` are reactive request state. |
| `DecisionHistory.rules.ts` | `inputsOf` builds a last-entry-per-change map and orders it by change. The listed persistent maps belong to the existing replay fold. Its next event depends on prior undo, redo, group and row state. |
| `DraftStore.memory.ts` | `matchedLines` keeps the first incoming match for each strict ID and filters IDs already stored as matches. `A.dedupeWith` and `A.filter` preserve input order and the existing empty-result state identity. The other writes are persistent transitions over an existing draft. The take-back fold preserves the existing list reference when every candidate is already held and still uses `samePart`. |
| `memoryDrafts.ts` | Both appends are audit entries in individual atomic `Ref` transitions. |
| `DraftStore.adapter.ts` | The listed `set` builds an SQL update. The result-producing `eraseChildren` already uses sequential `Effect.forEach`. The write loop discards results and performs its existing sequential effects. |
| `Draft.runtime.ts` | `otherTabs` returns `A.filterMap` of the storage keys. It keeps their order, excludes the current tab and keeps legacy keys with `None`. The other writes are ownership, read tracking, waiting and dismissal state. The take-up loops update browser storage and dispatch callbacks that can complete after the loop. |
| `DraftNaming.rules.ts` | A persistent `HashMap` fold retains each row's first decision and distinct alternatives using `sameDecision`. Indexed lazy projections preserve the encounter order of the first decisions and the independent encounter order of the first alternatives. The old plain-record assignment skipped `__proto__` as an own key, which the fold preserves. `eachOnce` streams the ordered entries of `theirs` into `R.fromEntries`, with the last value winning when several namings supply the same key. |
| `RetryQueuedReviewAct.rules.ts` | `groupsAfter` already uses one `Stream.runFold` for the ordered count and decision history. It decodes only the prefix with all events present via sequential `Effect.forEach`. A typed decode error in that prefix wins over an absent later group. |
| `DraftModel.test.ts` | `kept`, `writes`, `saved` and `warnings` are storage and subscription callbacks across actions. The registry write sends an event. |
| `KeptRows.test.ts` | Storage lookup and count derive from the fake storage's own keys. The count still excludes the empty key, and exact array indexing keeps a fractional or negative index absent. Listener removal uses `A.filter` over the old listener list and assigns it to the registration table. Storage contents, listener registration, toast/save/confirm logs, the prevent-default flag, request count and registry events span separate calls. |
| `RefusedStorage.test.ts` | Listener registration and removal belong to the fake window lifecycle. `taken` records a callback passed to a take-up API that can use asynchronous locks. |
| `ReviewActStorage.test.ts` | The four arrays observe reads, writes and deletions at the injected storage boundary. |
| `SessionAsked.test.ts` | The server switch lives across requests. Saves, commits, draw changes and requests are callback or subscription records. Its registry writes dispatch events and update test state. |
| `StoredDraft.test.ts` | Key lookup and count derive from `R.keys` and `R.size`. The lock requests and take-up arrays record browser callbacks. The remaining record and registry writes set up the browser state. |
| `TakenBackWords.test.ts` | The toast messages and Deferred arrays record UI and RPC callbacks. |
| `UndoStays.test.ts` | The registry's `set` dispatches a test event after acquiring the registry. |
| `draftWorldPlay.ts` | `A.unfold` builds the command ordering, stopping at the first unavailable command or after emitting the command whose simulation failed. Each step still updates the fresh simulator before the next choice. The loops in `quiet` drive simulation to quiescence and the other loops replay commands or assert invariants. |
| `Confirm.rules.ts` | `A.partition` classifies and constructs each row once as a `Result`. Ready and held arrays retain their own input order, and the constructors run in the original interleaving. |
| `DraftWords.rules.ts` | `A.reduce` increments a fixed-size tally for ready rows. The undecided bucket and output order stay the same. |
| `Act.value.ts` | Nested `A.mapAccum` passes a persistent `HashSet` of seen row keys through parts and rows. First occurrence wins, and `A.getSomes` drops duplicate rows and parts that lose all rows. It avoids repeated copying of a growing array and uses temporary Option arrays bounded by the input sizes. |
| `TotalCells.value.ts` | Missing cells come from lazy `Iterable.filterMap` and `R.fromEntries`. The single assignment populates the freshly constructed null-prototype object before registering it and caching it under the original source and columns. Duplicate column IDs and explicitly supplied reserved names still produce one own entry with the original precedence. |
| `ReviewDecision.property.test.ts` | The `nonzero` flag records which samples the seeded property runner evaluated. Keeping it in that callback preserves its sampling and shrinking behavior. The listed `HashMap.set` creates one contradictory count for an assertion. |
| `TotalCells.property.test.ts` | `rechecks` records invocations of the supplied recheck callback. It is the test's observation of the effect, independent of the returned row. |
| `Patches.schema.ts` | The patch header parser already folds the header in order. It tracks the preceding field for continuation lines and lets a repeated header overwrite its predecessor. |
| `PatchesInstalled.check.ts` | Sequential `Effect.filterMapEffect` builds just the actionable findings, then one trailing held or failed summary. A skipped finding is a `Result` failure and a repository failure remains an Effect error. |
| `PatchesRead.task.ts` | Folder and patch reads already use nested sequential `Effect.forEach`, and `patchInventory.set` is a constructor. `applyEach` now uses `Effect.findFirstFilter`. It stops both traversal and Git calls at the first refusal admitted by the constructor, with repository errors still propagating. |
| `Patches.test.ts` | The acquired-path `Ref` records a resource after failure for a finalizer assertion. The calls `Ref` records command invocations across the injected runner, including their order and where calls stop. |
| `QueryEdit.rules.ts` | The appends insert individual chips, ranges and sort keys into an existing query. The neighboring `appendAll` sites combine values already supplied as arrays. |

The collection API choices were checked in the installed source. `Array.ts:8310–8362` implements ordered filtering and transformation, `Array.ts:8580–8610` partitions in one pass, `Array.ts:8675–8730` folds left with an index, and `Array.ts:9515–9528,10028–10084` implements unfold and map-with-state. `Iterable.ts:3483–3600` filters lazily with the source index. `Record.ts:392–413` builds from entries and retains the last value for a duplicate key. `Effect.ts:1041–1080,10586–10626` and `internal/effect.ts:5007–5047,5545–5578` show the short-circuit search and effectful filtering. The latter takes explicit concurrency 1 because concurrent results can arrive in completion order.

## Focused verification

| Check | Outcome |
| --- | --- |
| Catalog web `Draft.state`, `DraftModel`, `KeptRows` and `StoredDraft` | 131 passed. The three fixtures were rerun after the final naming edit and all 46 passed. The added naming case interleaves two rows with duplicate and semantically empty decisions and asserts the independent alternative order. |
| Catalog domain `DraftRows`, `ImportResultCounts` and `Confirm` | 33 passed after the final memory-store edit. |
| Review `Review`, `TotalCells.property`, `ReviewDecision.property` and `ReviewRegion.atoms` | 213 passed on the final retry. Earlier attempts encountered concurrent changes in `Groups.rules.ts`, `ReviewRegion.runtime.ts` and `Counts.rules.ts`. |
| CLI `Patches.test.ts` | 33 passed, including first refusal, all-success order and temporary-directory cleanup after typed failure. |
| Package test-project type checks using `tsrs -p <package>/tsconfig.test.json --pretty false` | Catalog web, catalog domain and review passed. The final CLI run reported two errors outside this lane, at `DocSource.rules.ts:772` and `DocLaw.task.ts:106`. |
| Scoped formatting and whitespace | `oxfmt --check` and `git diff --check` passed for the 12 changed TypeScript files. |

The D1 slow suite and global checks were outside this focused run. The final candidate search covered all 29 assigned paths, including writes under `Ref.update`, storage aliases and callbacks whose effects continue after traversal.
