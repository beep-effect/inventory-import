---
type: Research
title: HashMap review sites
description: Baseline seed and write locations assigned to the HashMap module reviewer.
---

# HashMap review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/Journey/TwoReviewers.command.ts` |  | 159 A append |
| `apps/inventory/src/build/ReachableSources.service.ts` |  | 285 MutableHashSet add |
| `apps/inventory/test/server/WhenLeft.slow.test.ts` |  | 91 MutableRef set; 125 MutableRef set; 155 MutableRef set; 158 MutableRef set |
| `apps/inventory/test/web/Shell/workspace.test.ts` | 29 mounted → 94 =, 96 push |  |
| `packages/access/host/src/PeopleStore.adapter.ts` |  | 182 db           .update(member) set; 235 db.update(member) set |
| `packages/access/web/test/Session/Session.storedKeys.test.ts` | 752 logged → 756 push; 767 cancels → 775 push; 923 spans → 932 push | 102 auth.switches push; 108 auth.calls push; 113 auth.calls push; 114 auth.credentials push; 123 route.exits push; 124 route.to push; 134 server.asked push; 308 registry set; 367 server.pending push; 494 registry set; 623 auth.switchGate push; 624 registry set; 659 registry set; 696 server.pending push; 738 registry set; 785 registry set; 844 server.pending push; 867 registry set; 869 server.pending push; 874 registry set; 961 server.pending push; 978 registry set |
| `packages/catalog/domain/src/values/Below.value.ts` | 49 at → 57 = |  |
| `packages/catalog/web/src/Assistant/TableAssistant.atoms.ts` |  | 73 registry set |
| `packages/catalog/web/src/Review/LiveReview.atoms.ts` |  | 231 A append; 387 registry set; 525 A append; 588 A append; 627 registry set; 655 registry set |
| `packages/catalog/web/test/Draft/DraftRegion.test.ts` | 100 saves → 114 push; 102 stored → 118 assign | 59 page.said push; 67 page.said push; 68 page.descriptions push; 69 page.actions push; 117 revision.now +=; 127 registry set; 147 registry set; 164 registry set; 165 registry set |
| `packages/catalog/web/test/Review/Vendors.form.test.ts` | 171 saved → 176 push; 172 registry → 176 set | 207 A append |
| `packages/client/src/Model.atoms.ts` |  | 89 MutableHashMap set; 100 get set; 117 get set; 118 MutableHashSet add |
| `packages/client/test/Connection.atoms.test.ts` | 78 server → 84 =; 393 server → 401 =; 422 seen → 423 push; 508 reads → 511 ++; 509 opened → 517 ++; 510 closed → 520 ++; 550 released → 556 push, 563 push |  |
| `packages/client/test/Member.atoms.test.ts` | 54 reads → 59 ++ | 84 t.registry set |
| `packages/client/test/Tab.atoms.test.ts` | 187 messages → 192 push |  |
| `packages/foundation/ui-system/form/src/Form.runtime.ts` |  | 359 ctx set |
| `packages/foundation/ui-system/form/test/Form.test.ts` | 473 done → 475 push; 833 interrupted → 834 push | 383 options.registry set; 495 registry set; 508 registry set; 715 registry set; 735 registry set; 857 registry set; 858 registry set; 886 registry set; 887 registry set; 888 registry set; 915 registry set; 933 registry set; 951 registry set; 992 registry set |
| `packages/foundation/ui-system/ui/test/Theme.test.ts` | 37 registry → 42 set; 69 stored → 75 =; 79 registry → 81 set; 106 registry → 110 set | 18 MutableRef set |
| `packages/review/test/SavedProgress/SavedFileRefusals.test.ts` | 31 seen → 37 +=, 46 +=, 59 +=, 73 += |  |
| `packages/tooling/tool/agent-record/test/Erase.test.ts` |  | 108 HashMap set; 112 HashMap set |
| `packages/tooling/tool/cli/src/commands/Check/ProcessTable.schema.ts` | 324 tree → 328 push | 321 siblings.value push; 322 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/DocModel.task.ts` |  | 189 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/Map.check.ts` |  | 164 A append; 167 A append; 169 A append |
| `packages/tooling/tool/cli/src/commands/Pr/PrHook.rules.ts` |  | 197 A append |
| `packages/tooling/tool/cli/src/commands/Quality/Ceilings.check.ts` |  | 144 A append; 151 A append |
| `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts` |  | 223 HashMap set |
| `packages/tooling/tool/cli/test/support/pr.ts` |  | 82 A append; 93 A append; 139 Context add; 148 Ref set; 149 Ref set; 218 A append; 220 A append; 221 A append; 227 A append; 249 Context add |
| `scratchpad/experiments/data-table/table/Classify.rules.ts` |  | 231 A append; 233 A append; 254 A append; 341 A append |

## Effect 4.2.0 API review

The worktree resolves `effect/HashMap` from installed Effect `4.2.0`. The reference checkout at
`~/YeeBois/references/effect/effect` was at `0b60d24d11`. The table gives reference
`packages/effect/src/HashMap.ts` and installed `node_modules/effect/src/HashMap.ts` starting lines, in that order.
Implementation lines refer to the installed `node_modules/effect/src/internal/hashMap.ts`.

| API | Reference / installed | Type, semantics and fit |
| --- | --- | --- |
| `HashMap<K, V>`, `empty`, `make`, `fromIterable` | 52, 251, 268, 291 / 52, 291, 308, 331 | Covariant keys and values. The map is `Iterable<[K, V]>` and implements Effect `Equal`. `fromIterable<K, V>(Iterable<readonly [K, V]>)` consumes once and lets the last equal key's value win. `make` is the variadic literal constructor. Use either for finished entries whose duplicate rule is last wins. The `docsOf` index keeps the first documented declaration, so a forward constructor would change it. |
| `get`, `has`, `getHash`, `getUnsafe` | 336, 440, 370, 414 / 376, 660, 454, 556 | `get` returns `Option<V>`, keeping missing keys distinct from stored values. `has` tests presence. `getHash` expects the same hash used for insertion. `getUnsafe` throws on absence. The docs lookup uses `get` and retains its fallback. |
| `set`, `setMany`, `union` | 523, 985, 913 / 884, 1758, 1562 | `set` returns a map with the key inserted or updated. `setMany` folds entries over a seed. `union` folds the right-hand map over the left and widens key and value types. Later writes win. `setMany` and `union` call persistent `set` internally at implementation lines 1127 and 1183. Erase's fixture starts with existing objects and interleaves typed encoding and removals inside an atomic commit. |
| `modifyAt`, `modify`, `remove`, `removeMany` | 803, 883, 937, 960 / 1256, 1494, 1636, 1697 | `modifyAt` takes an `Option<V> => Option<V>` that can insert, replace or remove. `modify` maps an existing value. `removeMany` removes a series of keys from an existing map. The explicit `has` then `set` in `docsOf` avoids writing duplicate declarations. The process-table buckets use `A.groupBy` to avoid copying a growing sibling array at each insertion. |
| `map`, `flatMap`, `filter`, `filterMap`, `compact` | 1009, 1040, 1111, 1164, 1139 / 1822, 1891, 2090, 2179, 2154 | `map` changes each value with `(value, key) => B`. `flatMap` takes `(value, key) => HashMap<K, B>` and unions in traversal order, so overlapping results can overwrite. `filterMap` takes a `Result<B, X>` callback and keeps successes. `compact` unwraps `Some` values. Live Review needs queue order and a string-keyed record, so it groups the queue directly. |
| `reduce`, `forEach`, `findFirst`, `some`, `every` | 1088, 1067, 1186, 1209, 1232 / 2035, 1970, 2247, 2304, 2363 | `reduce` takes `(acc, value, key) => acc`. `forEach` returns void. Searches short-circuit in map iterator order and `findFirst` returns `Option<[K, V]>`. When the source is an array or iterable, its fold preserves its own visitation order without first reindexing its contents. |
| `keys`, `values`, `entries`, `toEntries`, `toValues` | 544, 562, 625, 659, 593 / 945, 963, 1026, 1060, 994 | Iterators follow the hash trie, and the `to*` functions materialize arrays. `HashMap` equality compares mappings by size, lookup and Effect value equality at implementation lines 870–891. APIs with insertion order or breadth-first order need a representation that carries that order. |
| `beginMutation`, `endMutation`, `mutate` | 713, 742, 770 / 1114, 1143, 1171 | Transient edits operate through an editable map handle. Keep the handle scoped to the synchronous batch. The reference's internal implementation at 1066–1072 advances the edit token on an already-open source before sharing its root. Installed 4.2.0 leaves the source token alone, so nested batches over open maps can share nodes still editable by the source. None of these sites need a transient handle. |

The constructor hashes each key and builds the trie in one pass (implementation 936–951). Lookup and updates use
the supplied key's hash and Effect equality, including the key equality check inside collision buckets. Keys need
stable hashing and equality. Switching between native maps, mutable Effect maps, records and HashMap can change
object-key equivalence or iteration order even when the types line up. The migrated graph only uses resolved string
paths and sorts the final result. The process table groups JavaScript numbers by string key, which preserves
parent matching for the numeric PID and PPID fields, including signed zero, without exposing group keys.

## Site dispositions

| Assigned file | Disposition |
| --- | --- |
| `TwoReviewers.command.ts` | The journey's empty `Problems` ref is shared with each page's `pageerror` event handler through `person`. It records browser events during the journey. The final snapshot reads that recorder. |
| `ReachableSources.service.ts` | Replaced the visited-set write and pending-stack rebinding with a suspended effect that returns a persistent `HashSet<string>`. The same array stack takes the last pending import first. `Effect.forEach` still resolves specifiers one at a time, in source order, and a typed failure ends the walk immediately. The visited membership check still suppresses repeated reads and cycles. The final sort preserves the output. The trie adds bounded path-copy work per unique string and keeps a single current set. |
| `WhenLeft.slow.test.ts` | `afterAnswerInto(pending)` records response fibers for later lifecycle checks. `leaveAt` controls tracer-triggered aborts and the client ref holds each active request's controller. |
| `workspace.test.ts` | `mounted` is cleared per draw and written by the mocked React hook. The page loop is a sequence of render assertions. |
| `PeopleStore.adapter.ts` | Both `set` calls are SQL updates. The SQL union fold starts with its first query and is already pure. |
| `Session.storedKeys.test.ts` | The aliased records passed to `storageOf` hold simulated session/local storage. The auth, router, HTTP, logger, cancellation and tracer callbacks record events or control deferred responses. Registry writes drive scenarios. |
| `Below.value.ts` | `at` is the parser cursor for sticky, length-prefixed frames. Each jump depends on the header just parsed, and malformed input returns immediately. |
| `TableAssistant.atoms.ts` | Registry writes track screen drawing and cleanup across the assistant's lifecycle. |
| `LiveReview.atoms.ts` | `liveReviewLinesOf` maps refused row entries in queue order, groups by row and builds each line once. It keeps side order, the last entry's held flag and the nested saved-decision option. Group insertion preserves string-key enumeration, including special property names. The earlier `shownWith` fold starts from the read's saved decisions and applies dependent queued patches. Queue adoption, retry, claim and settlement remain lifecycle writes. |
| `DraftRegion.test.ts` | Toast arrays record UI callbacks. `saves` records requests, while `stored` and `revision` simulate persisted state and its clear operations across requests. Registry writes drive form actions. |
| `Vendors.form.test.ts` | `saved` receives submit callbacks. The registry holds form state, and the append constructs a fixture input. |
| `Model.atoms.ts` | `perMember`, registry-held values and `showing` coordinate shared caches, subscriber identity and teardown across screen lifetimes. |
| `Connection.atoms.test.ts` | The server stubs mutate response state and request counts over calls. `seen` records subscription delivery, `reads/opened/closed` monitor lifecycle, and `released` records finalizer order. |
| `Member.atoms.test.ts` | The read counter and registry writes observe and drive member/organization lifecycle. |
| `Tab.atoms.test.ts` | The simulated stored tab ID changes across calls. `messages` is the logger's callback recorder. |
| `Form.runtime.ts` | `ctx.set` dispatches submission data to another atom. Empty validation branches return their immediate default. |
| `Form.test.ts` | `done` and `interrupted` record completion and cancellation callbacks. Registry writes form state across actions and assertions. |
| `Theme.test.ts` | The theme record simulates local storage, the ref simulates system scheme changes, and registry writes exercise preferences over time. |
| `SavedFileRefusals.test.ts` | `seen` counts IndexedDB upgrade, close, abort and commit events invoked by the simulated browser. |
| `Erase.test.ts` | The fixture starts from `before`, a nonempty HashMap of objects. Its staged map changes across sequential encoding operations, and the outer snapshot changes only after the tombstone encodes. This models atomic store commit. |
| `ProcessTable.schema.ts` | Replaced the hash-map write and aliased sibling-array push with `A.groupBy`. `Iterable.unfold` holds the current generation and number already emitted. Flattening consumes generations in order without copying the accumulated tree. The cap is checked before each whole generation, so even the overshoot on malformed tables matches the original. |
| `DocModel.task.ts` | The `texts` map caches file reads across unresolved links, including the file's first failure and avoidance of repeated reads. The result already uses sequential `Effect.forEach`. The link count is already a pure arithmetic fold. |
| `Map.check.ts` | Standards and copies already use effectful collection. The three append branches attach one final report finding after prior findings are known. |
| `PrHook.rules.ts` | `withoutRepo` uses `A.mapAccum` for the flag's one-token skip state and `A.getSomes` for the retained words. This preserves how consecutive switches are consumed and avoids repeated prefix copies. The separate command lexer is already a pure state fold with intermediate quoting and command-boundary state. |
| `Ceilings.check.ts` | The filesystem traversals already collect results through sequential `Effect.forEach` and flatten recursion. The appends concatenate branches or add bounded summary rows. |
| `SchemaIndexExtract.task.ts` | `docsOf` is already a pure nested fold. It traverses statements in source order, computes each statement's docs once and assigns the first documented declaration of each name. Getter extraction already uses `Effect.forEach`. |
| `test/support/pr.ts` | `asked`, `created` and `writes` record external calls as they occur. The fixture also maintains a changing PR list, sweep list and lookup table. `Context.add` composes dependencies. |
| `Classify.rules.ts` | The appends extend an existing path for a recursive field or refusal. Property traversal already maps fields to results and collects failures. |

The final search covered all 28 files for empty seeds, reducers, loops, writes through aliases,
and state passed into helpers. Each baseline file has a disposition above.

## Focused verification

- Inventory fast `ReachableSources.test.ts` passed all 5 tests. The inventory Node project type-check passed.
- CLI `ProcessTable.test.ts`, `PrHook.test.ts`, `SchemaIdiomsIndex.test.ts` and `DocModel.test.ts` passed all
  117 tests. Catalog web `DraftModel.test.ts` and `ModelColumnMatch.test.ts` passed all 13 on the final run.
  An intervening run failed all three column-match tests inside the shared CSV parser while that file was being
  edited. The same tests passed on retry without a change to the HashMap lane.
- Inline Bun probes against the production entry points checked the process-generation cutoff with duplicate roots
  and a cycle, consecutive repo flags and swallowed operands, the source walk's visit order and termination on the
  first failed import, and duplicate/cyclic import suppression. The live review atom probe checked interleaved
  repeated refusals, ignored waiting entries, a `__proto__` row, side order and the last entry's held flag. An
  installed HashMap probe checked single-use iteration, duplicate overwrite, missing keys and equality.
- The CLI and catalog web source-project type checks reported diagnostics outside the assigned files. The CLI output
  included `Sync.rules.ts`, `PlanMerge.rules.ts` and several docs commands. Catalog web initially reported
  `Csv.ts` and `Issue.schema.ts`, then `Counts.rules.ts` and `ReviewRegion.runtime.ts` on retry. No run
  reported a diagnostic in the changed files.
