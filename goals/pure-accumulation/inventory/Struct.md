---
type: Research
title: Struct review sites
description: Baseline seed and write locations assigned to the Struct module reviewer.
---

# Struct review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/People.slow.test.ts` |  | 99 client.people add; 100 client.people add; 103 client.people add; 111 client.people add; 119 client.people add; 131 client.people add |
| `apps/inventory/test/stack/Stack.slow.test.ts` |  | 343 MutableHashMap set |
| `apps/model/test/Models.test.ts` |  | 286 Ref set; 377 HashSet add |
| `packages/access/web/test/Fixtures.ts` |  | 23 HttpApi.make("access").add(IdentityApi).add(PeopleApi) add; 23 HttpApi.make("access").add(IdentityApi) add; 23 HttpApi.make("access") add |
| `packages/catalog/domain/src/Import/Imports.handler.ts` |  | 1012 A append |
| `packages/catalog/domain/test/proving.ts` |  | 25 A append |
| `packages/catalog/web/src/Import/Imports.runtime.ts` |  | 34 input.registry set; 46 input.registry set; 57 input.registry set |
| `packages/catalog/web/test/Assistant/TableAssistant.test.ts` | 43 kept → 48 =; 76 tasks → 81 push, 86 splice | 128 t.registry set; 137 t.registry set; 152 t.registry set |
| `packages/catalog/web/test/Items/ItemEditor.test.ts` | 66 state → 83 push; 164 answers → 178 push; 165 requests → 175 push; 167 keptAlive → 176 push | 99 page.toasts push; 203 registry set; 205 registry set; 254 registry set; 258 registry set; 289 registry set; 292 MutableRef set; 318 t.registry set; 324 t.registry set; 339 t.registry set; 361 t.registry set; 413 registry set; 417 registry set; 421 MutableRef set; 449 registry set; 454 MutableRef set; 486 MutableRef set; 528 registry set; 539 registry set; 556 registry set; 605 registry set; 614 registry set; 623 registry set; 631 registry set; 634 registry set; 684 registry set; 690 registry set; 735 registry set; 738 registry set; 740 registry set; 742 registry set |
| `packages/catalog/web/test/Notices/StoredNotices.test.ts` | 143 n → 146 += | 208 DateTime add |
| `packages/catalog/web/test/Review/ReviewConfirm.test.ts` | 46 state → 53 push; 104 gets → 119 push; 105 confirms → 126 push | 61 page.said push; 65 page.said push; 133 registry set; 143 registry set; 145 registry set; 146 registry set; 149 registry set |
| `packages/client/src/Optimistic.rules.ts` |  | 69 A append |
| `packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts` | 330 lastRow → 337 =; 388 rowsWithValues → 394 +=; 389 cellsWithValues → 395 +=; 390 lastRow → 396 = | 63 MutableHashSet add; 526 next +=; 527 MutableHashMap set; 572 MutableHashSet add |
| `packages/foundation/primitive/locale/src/Formatters.ts` |  | 131 MutableHashMap set |
| `packages/ontology/test/Generated.test.ts` |  | 150 A append; 152 Context add |
| `packages/review/src/Region/WorkList.atoms.ts` |  | 40 element.scrollLeft += |
| `packages/review/test/Region/Frames.test.ts` | 23 queued → 25 push; 24 cancelled → 26 push; 27 ran → 32 push, 38 push, 46 push |  |
| `packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts` |  | 1113 A append |
| `packages/tooling/tool/cli/src/commands/Docs/DocStale.task.ts` | 186 index → 192 +=, 194 += | 158 MutableHashMap set; 176 MutableHashMap set; 191 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Laws/internal/internalsCode.ts` | 282 found → 290 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/promiseCode.ts` | 267 found → 274 push | 275 left push |
| `packages/tooling/tool/cli/src/commands/Laws/internal/shapesCode.ts` | 140 all → 145 push; 332 found → 338 push; 358 found → 384 push, 449 push, 462 push; 399 objects → 409 push, 421 push; 570 found → 576 push, 577 push, 578 push; 802 found → 807 push, 819 push, 830 push; 919 found → 931 push; 1082 found → 1102 push, 1114 push, 1119 push, 1130 push; 1246 all → 1252 push; 1247 left → 1250 splice, 1254 push; 1357 found → 1362 push | 146 left push; 339 left push; 582 left push; 932 left push; 1363 roots push |
| `packages/tooling/tool/cli/src/commands/Pr/PushHook.rules.ts` |  | 115 A append; 142 A append; 144 A append |
| `packages/tooling/tool/cli/test/Pr.test.ts` |  | 102 Ref set; 103 Ref set; 104 Ref set; 277 Ref set; 569 A append |
| `packages/tooling/tool/cli/test/PushHook.test.ts` |  | 165 A append |
| `scratchpad/experiments/data-table/table/TableAddress.rules.ts` |  | 215 A append; 218 A append |

## Effect Struct review

Reviewed `~/YeeBois/references/effect/effect/packages/effect/src/Struct.ts` at `0b60d24d11` and the worktree's installed `node_modules/effect/src/Struct.ts`, whose package reports `4.2.0`. The reference and pin have different line numbers. The API choices below follow the pin.

| API and result type | Reference line | 4.2.0 line | Fit and semantics |
| --- | ---: | ---: | --- |
| `Simplify<T>`, `Mutable<T>`, `Assign<T, U>` | 62, 95, 129 | 62, 95, 129 | Type-only. Flatten a mapped type, remove top-level readonly modifiers, or model a merge in which the right type owns overlapping keys. |
| `get<S, K>(self, key): S[K]`, `keys<S>(self): Array<keyof S & string>` | 157, 192 | 157, 244 | Direct access can read inherited and non-enumerable values. `keys` follows `Object.keys`, excludes symbols, and materializes every key. The notice test's storage double uses lazy `for…in` and stops at its requested position. |
| `pick` and `omit` return `Simplify<Pick<S, K>>` and `Simplify<Omit<S, K>>` | 226, 268 | 278, 380 | Project a known heterogeneous shape. Read values in source order, including getters of discarded fields. Missing fields are skipped. Key matching scans the key list per source field and recognizes numeric keys after coercion. |
| `assign<S, O>(self, that): Assign<S, O>` | 310 | 480 | Shallow merge of two structs. Right-hand collisions win. Each call copies both shapes, so repeatedly assigning a growing dynamic dictionary would copy prior entries. |
| `evolve`, `evolveKeys`, `evolveEntries`, `renameKeys` | 364, 417, 476, 519 | 594, 723, 856, 973 | Transform known values, compute keys, compute key/value pairs, or rename with a static map. Return mapped types that track the resulting keys and values. Existing keys with no own transform are copied. `evolveEntries` expects a two-element entry, with no skip result. Collisions use the last write in source order. |
| `makeEquivalence`, `makeOrder` | 569, 608 | 1084, 1123 | Aliases for `Equivalence.Struct` and `Order.Struct`. The enumerable own comparator fields define equality or lexicographic precedence. Useful for comparing known shapes, with no collection result. |
| `Lambda`, `Apply<L, V>`, `lambda`, `map`, `mapPick`, `mapOmit` | 644, 683, 722, 762, 814, 874 | 1159, 1198, 1237, 1277, 1396, 1523 | Carry an input-dependent return type through a common value transformation. Each selected field has result type `Apply<L, S[K]>`. `mapPick` and `mapOmit` copy unselected fields through and scan the selection list per field. These maps have no key or index parameter and no skip result. |
| `makeCombiner<A>`, `makeReducer<A>` | 964, 1026 | 1680, 1742 | Build `Combiner<A>` or `Reducer<A>` from per-field operations. The reducer takes its seed from each field's `initialValue`. `omitKeyWhen` can omit both seeds and combined values even when the type says the fields exist. Input shapes must supply the fields the operation reads. The workbook's bounds and counts use a single per-cell or per-row decision shared by several fields, so a fold keeps that decision together. |
| `Record<const Keys, Value>(keys, value): Record<Keys[number], Value>` | 1061 | 1777 | Repeat one value at a known list of string or symbol keys. Object-valued entries share the same reference. Useful for uniform initial values with fixed keys. |

The shared transform implementation is `buildStruct` at reference line 910 and pin line 1626. It visits enumerable own strings in JavaScript object order, followed by enumerable own symbols. It constructs fresh plain properties. Prototypes, descriptors, inherited members and non-enumerable members do not carry over. The pin's `internal/record.ts:7` enumerates keys and `:19` handles a literal `__proto__` safely. Numeric keys still follow JavaScript property-key coercion and enumeration order. For dynamic entries, a constructor consumes the produced entries directly. None of these Struct functions sequences effects. The existing `Effect.forEach` sites use explicit serial execution where ordering matters.

## Dispositions for all 26 files

| Assigned file | Result |
| --- | --- |
| `People.slow.test.ts` | `client.people.add` invokes the HTTP command. These are distinct scenarios asserting call-specific results and errors. |
| `Stack.slow.test.ts` | `sessionsOverSite` shares `seen` across lookup and judgement callbacks. Retained the cache and the existing serial traversals for recursive file reads, decisions, pages and ordered chunk sends. |
| `Models.test.ts` | Startup snapshots and reported model startup observations go through `Ref` in fake services. Retained the state observed across calls. |
| `access/web/test/Fixtures.ts` | `HttpApi.add` assembles a fixed API description. |
| `Imports.handler.ts` | Item IDs and views already collect through serial `Effect.forEach`. Metric writes discard results. `tried` records commit attempts before writes so retries and failed-write logging can read them even if a write fails. `earlier` and `overtaken` also persist across retries. |
| `catalog/domain/test/proving.ts` | `whatBroke` now scans line classification with `Iterable.scan` and selects results in order. The first line and continuation rule stay the same. This removes repeated copies of the retained prefix. |
| `Imports.runtime.ts` | Atom registry writes update application state between calls. |
| `TableAssistant.test.ts` | The global browser double writes storage through its captured alias. Its injected task queue enqueues and drains across callbacks, in scheduled order. |
| `ItemEditor.test.ts` | Navigation and toast spies write through aliased fixture members. The stub records requests, keepalive flags and answers across HTTP calls. Its server row and registry state serve subsequent callbacks. The row cleanup loop invokes release functions and returns no collection. |
| `StoredNotices.test.ts` | The storage position uses `Iterable.findFirst` over lazy `for…in`, preserving enumeration and early exit without allocating a keys array. Storage writes in the double remain stateful. `DateTime.add` advances a timestamp. |
| `ReviewConfirm.test.ts` | History and toast spies, server read and confirm recorders, and registry writes retain state across callbacks. |
| `Optimistic.rules.ts` | Appending a press adds it to an optimistic atom. Confirmation removes matching presses from the live list. |
| `XlsxWorkbook.schema.ts` | `boundsOf` and `count` fold worksheet rows and cells in their existing order using fixed-size state. `formatsFit` streams written canonical format codes into `HashSet.fromIterable`, retaining only distinct custom formats. The pinned `MutableHashSet.fromIterable` would materialize every occurrence first. `uniqueBy` retains a seen set to stop at the first duplicate without evaluating later comparison keys. `canonical.idOf` is a workbook-local interning table shared by nested cell conversions. Assigning each ID as its first cell is constructed preserves order and avoids another canonicalization pass. Date validation is a short-circuit predicate. |
| `Formatters.ts` | `moneyFormats` reuses formatters across caller requests. |
| `ontology/test/Generated.test.ts` | The filesystem double records writes through a captured `Ref` and exposes it through a context service. Existing sequential collection uses `Effect.forEach`. Other effectful loops assert each case as it runs. |
| `WorkList.atoms.ts` | The scroll callback updates a live DOM element. |
| `Frames.test.ts` | Scheduled callbacks, cancelled handles and callbacks that ran are recorded across independently invoked browser-frame operations. |
| `ConfigSync.task.ts` | Existing plans, schema resolutions and parent lookups collect through serial `Effect.forEach`. The final append adds a single installation outcome to settled findings. |
| `DocStale.task.ts` | `movesOf` consumes streamed destination/source tuples through `MutableHashMap.fromIterable` after a successful Git read. The parser takes two fields for ordinary entries and three for complete renames. Later entries for a destination win. Graph and snapshot caches and lazy staged moves span historical lookups. The history loop follows effect-dependent parents and renames and may return a saved answer immediately. The package queue and current source reads already collect serially via `Effect.forEach`. |
| `internalsCode.ts` | `readLinks` collects successful link reads with `Iterable.filterMap`. A stack of child iterators keeps source-order DFS, the previous per-level traversal cost, and stack safety for deep trees. |
| `promiseCode.ts` | `readPromises` streams placed nodes into `Iterable.filterMap` and sorts by line with `A.sort`. Left-to-right visitation still determines same-line tie order. Its mutable frontier schedules tree visits. |
| `shapesCode.ts` | `nodesOf`, `returnStatements`, `mutableProperties`, `ownReturns`, `standingsOf` and `ownObjects` collect from a stack-safe traversal. Last-child-first order, pruned functions or augmentations, parent tracking, and duplicate offsets are preserved. `servicesNotDual`, its intermediate service objects, `schemaTypesBroken` and `servicesUnshaped` use flat maps for findings and keep each original deduplication point. The frontier is scheduling state. |
| `PushHook.rules.ts` | `pushesIn` scans commands with the current directory and a per-command push, then collects the present pushes. `parts` folds into chunks and converts once per output, preserving option-value skipping and the `--` boundary without copying the accumulated arrays at each word. |
| `Pr.test.ts` | Fixture reset and service updates alter the simulated remote. `recordingGitHub` records invocations across fake process calls through a captured `Ref`. |
| `PushHook.test.ts` | The fake GitHub probe records the order of independently made requests through a captured `Ref`. |
| `TableAddress.rules.ts` | `readList` keeps quoted, escaped and trailing-empty item parsing in the existing fold and appends completed fields to a chunk. The result is converted to the original readonly array type once. |

The final search over the assigned paths included writes through `Ref.update`, `MutableRef.set`, registry calls, storage aliases, scheduler queues, generators, empty seeds, reducers and their helper sinks. The serial API, database and filesystem effects in this lane either already produce results through `Effect.forEach`, consume results in assertions, or participate in an ongoing write, retry or history search.

## Focused verification

| Check | Result |
| --- | --- |
| CLI `Shapes`, `Promises`, `Internals`, `PushHook` | 88 tests passed. |
| CLI `DocStale` | 7 tests passed on rerun, including staged and committed file renames. The initial CLI run stopped at a concurrent `effect/List` import in `Rework.task.ts`. A direct `docsStale` Git fixture also passed staged rename, committed rename, acknowledgment and a later rename without a body change. |
| XLSX `XlsxSchemas.property`, `Xlsx.read`, `Xlsx.property` | 164 tests passed. |
| Catalog web `StoredNotices` and domain `Proving` | 8 and 5 tests passed. Three direct `whatBroke` assertions also covered empty input, discarded continuations and a failed first line. |
| Scratchpad `TableAddress` and `TableAddress.moves` | 50 tests passed. |
| Type and whitespace checks | No diagnostics in the changed files in the focused TypeScript scans. Package checks in the shared worktree reported diagnostics elsewhere, including XLSX `src/internal/container.ts` on the rerun. Scoped `git diff --check` passed. |

The first formatter invocation took paths from the shared diff and included concurrent files from other lanes. Concurrent writes made it impossible to isolate any formatting changes from that invocation. Later formatting and whitespace checks used explicit Struct-lane paths.
