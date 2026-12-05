---
type: Research
title: Array review sites
description: Baseline seed and write locations assigned to the Array module reviewer.
---

# Array review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/ItemRowsRebuilt.slow.test.ts` |  | 83 Context add |
| `apps/inventory/test/server/WorkerFaults.slow.test.ts` |  | 68 MutableRef set; 73 MutableRef set |
| `packages/access/host/test/StorageRefused.test.ts` |  | 139 people add; 176 HttpApi.make("probe") add; 177 HttpApiGroup.make("probe") add |
| `packages/access/web/src/SignIn/SignIn.form.ts` |  | 271 registry set |
| `packages/access/web/test/Access/Auth.browser.test.ts` |  | 67 registry set |
| `packages/catalog/domain/src/Draft/DraftRows.projection.ts` |  | 167 R set; 245 MutableHashMap set; 247 MutableHashMap set; 851 acts append |
| `packages/catalog/domain/src/Item/ItemRowStore.memory.ts` |  | 115 HashMap set; 119 A append; 195 HashSet add |
| `packages/catalog/domain/test/DraftRows.test.ts` |  | 267 HashMap set; 557 HashMap set; 746 HashMap set |
| `packages/catalog/domain/test/WaitedRows.property.test.ts` |  | 239 A append; 248 Ref set |
| `packages/catalog/host/src/ItemRowStore.adapter.ts` |  | 151 db           .update(itemRow) set; 224 db           .update(itemRowCopy) set |
| `packages/catalog/host/test/ItemRows.property.test.ts` |  | 235 A append; 243 A append; 257 A append |
| `packages/catalog/web/src/Reading/Reader.browser.ts` | 77 lastRead → 88 = |  |
| `packages/catalog/web/test/Draft/TabRows.test.ts` | 74 listeners → 116 =; 97 at → 100 +=; 105 count → 106 +=; 250 saves → 271 push | 301 registry set; 307 registry set; 324 registry set; 352 registry set; 734 MutableRef set; 741 MutableRef set |
| `packages/catalog/web/test/Result/ResultRows.test.ts` | 63 asked → 71 +=; 78 worked → 79 += | 93 registry set; 150 registry set |
| `packages/client/src/Early.browser.ts` | 26 started → 34 =, 76 =, 84 = |  |
| `packages/client/test/Early.browser.test.ts` | 81 logs → 87 push |  |
| `packages/drivers/better-auth/src/internal/browserClient.ts` |  | 28 context.headers set |
| `packages/drivers/better-auth/test/support/browser.ts` |  | 44 request.headers set |
| `packages/foundation/browser/browser/src/PerKey.runtime.ts` |  | 27 MutableHashMap set |
| `packages/foundation/browser/browser/test/PerKey.test.ts` | 17 made → 19 +=; 32 registry → 33 set |  |
| `packages/foundation/browser/browser/test/Storage.browser.test.ts` | 18 kept → 25 = |  |
| `packages/foundation/ui-system/form/src/FormFocus.browser.ts` | 18 firstMarkedOf → 28 set |  |
| `packages/review/src/Region/Frames.browser.ts` |  | 34 MutableHashSet add |
| `packages/review/test/Region/ReviewRegion.atoms.test.ts` | 89 preloadLogs → 92 push; 138 items → 162 =; 139 keys → 145 push, 148 splice; 140 frames → 170 push, 185 =; 207 round → 207 +=; 255 tasks → 259 push, 262 splice, 268 splice; 272 told → 276 push; 281 acts → 285 push; 316 state → 325 =, 329 =; 365 attachments → 394 splice; 457 presses → 462 push; 869 worked → 870 +=; 910 drawn → 911 +=; 1273 heard → 1283 push; 1274 frame → 1302 =; 1540 asked → 1542 push | 195 page.toasts push; 198 page.dismissed push; 232 MutableRef set; 277 ctx set; 418 at.attachments push; 440 at.release push; 612 at.registry set; 633 at.registry set; 640 at.registry set; 697 at.registry set; 716 at.registry set; 822 reopened.registry set; 847 at.registry set; 850 at.registry set; 854 at.registry set; 859 at.registry set; 870 at.release push; 911 at.release push; 1122 at.release push; 1325 at.release push; 1343 at.release push; 1386 at.registry set; 1388 at.registry set; 1430 at.release push; 1465 at.release push; 1469 at.registry set; 1472 at.registry set; 1475 at.registry set; 1478 at.registry set; 1544 at.release push; 1556 at.registry set; 1558 at.registry set; 1561 at.registry set |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyTar.rules.ts` | 121 found → 131 push; 122 offset → 142 =; 200 field → 201 set; 230 header → 248 set, 250 set; 297 whole → 298 set; 304 whole → 306 set |  |
| `packages/tooling/tool/cli/src/commands/Docs/DocMaintenance.task.ts` | 57 lines → 83 push; 58 edits → 78 push; 65 places → 79 +=; 66 removed → 80 +=; 67 left → 81 += |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/tryCode.ts` | 154 found → 158 push; 307 examples → 313 push; 308 lines → 315 =, 332 push, 339 push, 349 push; 309 first → 325 =, 333 =, 338 =; 523 state → 526 = | 159 left push; 437 offset +=; 464 offset +=; 477 offset +=; 551 found push; 648 found push |
| `scratchpad/experiments/data-table/table/Facet.rules.ts` |  | 86 A append; 90 A append |

## Effect Array research

Reviewed the local reference at `0b60d24d11`,
`/home/elpresidank/YeeBois/references/effect/effect/packages/effect/src/Array.ts`, against the installed
`node_modules/effect/src/Array.ts` and the workspace's Effect pin `4.2.0`. In the table, locations give the
reference first and the installed source second. The two files contain different revisions and line numbers.

| Intent | APIs and source locations | Fit and constraints |
| --- | --- | --- |
| Representation and constructors | `NonEmptyReadonlyArray` 92/92, `NonEmptyArray` 126/126, `make` 155/155, `allocate` 185/185, `makeBy` 215/215, `empty` 3553/7749, `of` 3573/7769 | Non-empty forms are ordinary arrays with a required head in their tuple type. Keep readonly at the existing API boundary. `makeBy` guarantees at least one element, even for zero. `allocate` creates holes, so a sparse array or fixed zeroed byte buffer needs its own semantics. |
| Conversions | `fromIterable` 316/426, `ensure` 349/459, `fromRecord` 379/489, `fromOption` 403/513 | `fromIterable` materializes one iteration and returns an existing Array directly. `ensure` likewise preserves an existing array. Neither isolates it from mutation. The record conversion enumerates entries, and the Option conversion yields zero or one element. |
| One-to-one, expansion and selection | `map` 3721/7917, `flatMap` 3756/8002, `filterMap` 3941/8272, `filter` 3984/8369, `partition` 4033/8530, `findFirst` 1805/3463, `countBy` 5158/10646 | Mapping takes the index and can preserve non-emptiness. Flat mapping preserves input and per-output order. `filterMap` takes a Result filter and discards failures. Use the Option filter adapter for omission, `partition` for both groups, or `Result.all` over a lazy input for a fatal failure. `findFirst` exits at the first match. The test Storage twin uses the iterable counterparts to preserve its enumeration behavior. |
| State and production | `reduce` 4123/8675, `mapAccum` 4826/10028, `scan` 751/1437, `unfold` 4528/9515 | `reduce` visits all values and returns the final state. `mapAccum` keeps exactly one emission per input and returns `[finalState, emissions]`, as in the item byte-boundary property and draft undo. `scan` emits the seed too. `unfold` takes `Option<[value, nextSeed]>` and materializes eagerly. The tar reader uses `Iterable.unfold` (installed 4438) so `Result.all` (2759) can stop consuming before reading subsequent archive members. |
| Grouping and equality | `groupBy` 3190/6975, `groupWith` 3096/6816, `dedupeWith` 4645/9682, `dedupe` 4689/9801, `dedupeAdjacent` 4772/9940 | `groupBy` preserves within-key order and returns non-empty groups, with ordinary own-property ordering for keys. Draft latest-own uses it with a first-on-tie reduction. `groupWith` groups adjacent values, compares with each group's first value and copies the remaining tail for each group. Use `Iterable.groupWith` (installed 2739) for the comment scanner to keep a linear scan even with many short groups. `dedupe` uses Effect equality and keeps the first occurrence. `dedupeWith` uses caller equality and may compare every existing winner. `dedupeAdjacent` only collapses consecutive duplicates. |
| Combining | `zipWith` 2334/5001, `append` 679/1213, `appendAll` 711/1291 | `zipWith` stops at the shorter input. Appending once copies the result, so repeated append inside a traversal can become quadratic. A single `appendAll` keeps top-level law findings before examples at tied source lines. |

## Dispositions

| Assigned file | Result |
| --- | --- |
| `apps/inventory/test/server/ItemRowsRebuilt.slow.test.ts` | Retained. `Context.add` replaces a projection in an existing test context. |
| `apps/inventory/test/server/WorkerFaults.slow.test.ts` | Retained. The ref arms and clears a fault across worker calls. |
| `packages/access/host/test/StorageRefused.test.ts` | Retained. `people.add` is the failing store operation under test. The other `add` calls declare modular HTTP contracts. |
| `packages/access/web/src/SignIn/SignIn.form.ts` | Retained. The registry write refreshes session state. |
| `packages/access/web/test/Access/Auth.browser.test.ts` | Retained. The registry write triggers the create-organization command. The sequential test traversal already uses `Effect.forEach`. |
| `packages/catalog/domain/src/Draft/DraftRows.projection.ts` | Migrated `latestOwn` to grouping and a maximum retaining the first equal act. Migrated `ownUndone` to sort, `mapAccum` and record construction. The fold tracks the last distinct act per row, skips repeated act numbers, and emits previous held decisions only on undo. Entries preserve the first emitted position and later values win for the same row. The new `HashMap` is persistent and keyed by the same primitive strings. `acts.append` stays an ordered projection write. |
| `packages/catalog/domain/src/Item/ItemRowStore.memory.ts` | Retained. Rows, copy history and write marks belong to the existing store state and change together in each replayed write. |
| `packages/catalog/domain/test/DraftRows.test.ts` | Retained. The three map writes seed comparison fixtures. The test projection visitor executes stateful replay. |
| `packages/catalog/domain/test/WaitedRows.property.test.ts` | Retained. The stock ref remembers successful imports for future take-backs, and the test screen and clock refs change with later commands. |
| `packages/catalog/host/src/ItemRowStore.adapter.ts` | Retained. The setter chains assemble update statements for existing data. The query traversal already uses `Effect.forEach`. |
| `packages/catalog/host/test/ItemRows.property.test.ts` | Migrated the property oracle's group extraction to `mapAccum`. Each emitted test group still uses the corresponding slice of the original draw, measured with the returned group's length. Other `append` calls construct one candidate value or fixture. |
| `packages/catalog/web/src/Reading/Reader.browser.ts` | Retained. The worker callback holds its last progress for later malformed progress messages. Queue delivery and termination span worker messages. |
| `packages/catalog/web/test/Draft/TabRows.test.ts` | Migrated Storage enumeration to lazy `findFirst` and `countBy`. Both still use `for…in` ordering and enumerable properties. `key` stops at the exact index and `length` ignores empty keys. Listener registrations, storage fixtures, saved requests, registry commands and the lock gate are browser state or histories across calls. |
| `packages/catalog/web/test/Result/ResultRows.test.ts` | Retained. `asked` and `worked` count API and atom callbacks across refreshes. Registry writes drive the UI test. |
| `packages/client/src/Early.browser.ts` | Retained. `started` is a cross-call pool of live requests, with claim-once behavior and cancellation on disposal. |
| `packages/client/test/Early.browser.test.ts` | Retained. The logger callback records events across asynchronous request and cleanup calls. |
| `packages/drivers/better-auth/src/internal/browserClient.ts` | Retained. The SDK hook updates the already-created request headers in place, keeping SDK-provided values not replaced by the hook. |
| `packages/drivers/better-auth/test/support/browser.ts` | Retained. The custom fetch mutates a request header and its response callback keeps a cookie jar across requests. |
| `packages/foundation/browser/browser/src/PerKey.runtime.ts` | Retained. Mutable per-key cache keeps stable identity between calls. |
| `packages/foundation/browser/browser/test/PerKey.test.ts` | Retained. Constructor count and registry write exercise the per-key cache across reads. |
| `packages/foundation/browser/browser/test/Storage.browser.test.ts` | Retained. The record stands in for browser storage across reads, writes and deletes. |
| `packages/foundation/ui-system/form/src/FormFocus.browser.ts` | Retained. Weak-map entries coordinate field registration with subsequent focus events. |
| `packages/review/src/Region/Frames.browser.ts` | Retained. The set is the owner lifetime's cancelable handles. The finalization traversal issues cancellations and clears state. |
| `packages/review/test/Region/ReviewRegion.atoms.test.ts` | Retained. Storage, sort/grid view and frame state model the changing browser. Logs, keystrokes, notices, dismissals, told states, actions, presses, scroll listeners, reveal indices and draw counts are callback observations. Frame and task arrays drive event-loop turns. Attachments and release arrays are disposal registrations. The remaining ref and registry writes directly drive the stateful tests. |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyTar.rules.ts` | Migrated the member collection to `Result.all(Iterable.unfold(...))`. Offsets still jump over each member's padded extent. The first zero header completes the result, and an invalid header or truncated member returns the first error without reading further. The other sets edit initialized, fixed-size typed byte buffers at format offsets, including required padding and checksum replacement. Bulk copy into an exactly sized allocation takes linear time and returns a Uint8Array. |
| `packages/tooling/tool/cli/src/commands/Docs/DocMaintenance.task.ts` | Migrated package and module planning to sequential `Effect.forEach` with explicit concurrency 1, pure per-package totals and a planned edit list. The first failure aborts planning, all planning completes before any write, and writes still recheck and apply in original package/module order. Skipped non-tag modules are still skipped before filesystem calls. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/tryCode.ts` | Migrated all result sinks, including those passed through a tree or word visitor. DFS keeps a pending-node stack and streams visits to `filterMap`. Example scanning tracks section and first line, groups only contiguous lines assigned to the same example, then drops blank groups. Fragment scanning emits a pending try on the next valid try or EOF, after matching subsequent catch/finally tokens. Example reading uses lazy traversal and `Result.all` to stop at the first unreadable example, keeps TypeScript/TSX/fragment precedence and sorts findings by the same line order. Cursor state and pending-node stack remain traversal control. |
| `scratchpad/experiments/data-table/table/Facet.rules.ts` | Retained. Two `append` calls combine existing operands with a new predicate leaf exactly once. The filtered-row total is already a pure numerical reducer. |

## Notes for the trait

- Check the caller of an iterator or visitor. A callback used by a single synchronous scan can emit traversal
  results, while separately invoked scheduler, registry and log callbacks record history.
- Preserve the first winner on ties, key enumeration order and downstream duplicate values separately. Grouping
  followed by taking the last value changes the draft projection's winner policy.
- Limit the scope of any mutation that manages traversal itself, such as a DFS stack. Its traversal can yield
  values to a collector without introducing recursion or copying the pending list on each step.
- Keep failures in the result channel when they end a traversal. An eager producer collects beyond a failing
  member, and `filterMap` drops the failure. A lazy producer and `Result.all` preserve the stop.
- Keep a sequential effectful collection separate from mutation phases it plans. Planning and writing in one
  traversal would permit a later validation failure to leave earlier files modified.

## Verification

- `bun run --cwd packages/catalog/domain test test/DraftRows.test.ts` passed 19 tests.
- `bun run --cwd packages/catalog/host test test/ItemRows.property.test.ts` passed 10 tests.
- `bun run --cwd packages/catalog/web test test/Draft/TabRows.test.ts` passed 21 tests.
- `bun run --cwd packages/tooling/tool/cli test test/AlchemyRules.test.ts test/DocMaintenance.test.ts test/Examples.test.ts`
  passed 38 tests. This covers regular-member round-trip and refusal by name, documentation preview and edit planning,
  and example parsing through the law tooling.
- The CLI run with `AlchemyRules`, `DocMaintenance`, `DocLeadFix`, `Findings` and `Steps` passed 380 of 381.
  The remaining executable test failed to start while the shared checkout's `Rework.task.ts` imported the absent
  `effect/List` path. The package typechecks also reported in-progress errors in other assigned lanes, with no
  diagnostic at an Array-lane edit. Integration must rerun the affected package gates once those edits settle.
- Targeted `oxlint --quiet` and `git diff --check` passed for all six edited TypeScript files.
