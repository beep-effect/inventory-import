---
type: Research
title: HashSet review sites
description: Baseline seed and write locations assigned to the HashSet module reviewer.
---

# HashSet review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/test/Https.test.ts` |  | 45 A append |
| `apps/inventory/src/server/ApiResponse.rules.ts` |  | 29 response.headers set |
| `apps/model/test/EventLogging.test.ts` |  | 78 Ref set |
| `packages/access/contract/src/Session/values/ReaderSettings.value.ts` | 133 ranges → 142 push; 145 highest → 173 =; 149 weight → 167 =; 150 index → 168 = |  |
| `packages/access/host/test/ReaderMiddleware.test.ts` |  | 33 HttpApi.make("probe") add; 34 HttpApiGroup.make("probe") add |
| `packages/access/web/src/Session/Session.atoms.ts` |  | 140 get set; 154 get set; 158 get.registry set; 180 registry set; 317 registry set; 319 registry set; 334 registry set; 363 registry set; 366 registry set |
| `packages/catalog/domain/test/Catalog.verify.test.ts` |  | 129 MutableHashMap set |
| `packages/catalog/web/src/Assistant/TableAssistant.component.tsx` |  | 112 registry set |
| `packages/catalog/web/test/Draft/ReviewHistory.test.ts` | 56 kept → 63 =; 57 tab → 72 =; 135 server → 154 =, 171 =, 172 =; 137 sent → 152 push | 173 registry set; 191 registry set |
| `packages/client/src/Model.runtime.ts` | 333 receiptsKept → 373 += | 552 registry set; 663 A append |
| `packages/client/src/SayError.rules.ts` | 290 reported → 345 set; 293 unexpectedOf → 553 set | 278 A append; 392 A append |
| `packages/client/test/Paging.atoms.test.ts` | 36 answers → 42 push | 60 registry set |
| `packages/client/test/Seed.atoms.test.ts` | 83 reads → 90 ++; 84 starts → 87 +=; 208 waiting → 209 push, 211 shift; 308 asked → 311 ++ | 117 t.registry set; 152 t.registry set; 171 t.registry set; 192 t.registry set; 227 t.registry set; 253 t.registry set; 264 t.registry set; 320 registry set; 337 t.registry set; 344 t.registry set; 363 t.registry set; 510 t.registry set; 511 other set |
| `packages/drivers/better-auth/src/BetterAuth.service.ts` |  | 292 router add |
| `packages/foundation/ui-system/ui/test/Json.test.ts` | 17 value → 18 = |  |
| `packages/ontology/test/Reason.test.ts` |  | 195 A append; 202 A append; 215 Ref set; 216 Ref set; 217 Ref set; 218 Ref set; 219 Ref set; 546 Ref set |
| `packages/review/src/Draft/Lines.rules.ts` | 58 unowned → 61 push | 56 MutableHashMap set; 64 bucket.value push; 65 MutableHashMap set; 160 step += |
| `packages/review/test/SavedProgress/StoredKeys.test.ts` | 396 records → 421 =; 397 opened → 443 push; 398 created → 404 push; 399 used → 409 push, 416 push; 400 pending → 434 push, 445 push, 456 shift | 136 MutableHashSet add; 344 here set; 386 here set; 504 here set; 507 here set; 524 here set; 527 here set |
| `packages/tooling/tool/agent-record/src/ClaudeWitness.task.ts` | 104 lineNumber → 106 ++; 120 start → 126 =; 137 calls → 145 =; 138 results → 147 =; 139 modelCalls → 142 =; 159 subjects → 178 push | 86 MutableList append; 110 MutableList append; 114 MutableList append; 142 HashMap set; 145 HashSet add; 147 HashMap set; 243 MutableList append; 274 MutableList append; 286 MutableList append; 326 MutableList append; 339 MutableList append; 368 MutableList append; 395 MutableList append; 399 MutableList append; 400 MutableList append; 407 MutableList append; 413 MutableList append |
| `packages/tooling/tool/agent-record/src/Erase.command.ts` | 145 changes → 154 push |  |
| `packages/tooling/tool/cli/src/commands/Alchemy/RefusingProxy.service.ts` | 56 whole → 58 set | 150 A append |
| `packages/tooling/tool/cli/src/commands/Conflicts/PlanMerge.rules.ts` |  | 111 A append; 120 A append; 204 A append |
| `packages/tooling/tool/cli/src/commands/Docs/DocumentTypes.check.ts` |  | 439 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/promiseTypes.ts` | 235 found → 238 push | 157 MutableHashMap set; 391 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts` |  | 347 HashSet add; 371 A append |
| `packages/tooling/tool/cli/src/commands/Release/ReleaseVersion.rules.ts` |  | 200 A append |
| `packages/tooling/tool/cli/test/InfraSetup.test.ts` |  | 437 Context add |
| `scratchpad/experiments/data-table/table/ValueType.ts` |  | 286 A append; 295 A append; 299 HashMap set; 305 ValueTypes add |

## Effect 4.2.0 review

Compared the local Effect reference at `0b60d24d11` with the installed `effect` package reported as `4.2.0`. The public `packages/effect/src/HashSet.ts` files differ in documentation on overloads. Their signatures and implementations agree. The two `internal/hashSet.ts` files are byte-identical. The line numbers below refer to those local files.

| API | Reference / installed public line | Semantics and fit |
| --- | --- | --- |
| `HashSet<out Value>`, `HashSet.Value<T>`, `isHashSet` | 53, 82, 198 / same | Covariant, branded, iterable, pipeable, inspectable and implements Effect equality. `HashSet.Value<T>` extracts the element type. `isHashSet` narrows an iterable or unknown by the brand. |
| `empty`, `make`, `fromIterable` | 132, 153, 176 / same | `make` infers the union of the argument types. `fromIterable` consumes its input once, including a lazy projection, and deduplicates using Effect's Hash and Equal. The row membership sets in `Lines.rules.ts` fit this constructor. |
| `add`, `has`, `remove`, `size`, `isEmpty` | 226, 269, 300, 327, 346 / 266, 355, 456, 529, 548 | Persistent point updates and membership. Adding an existing member and removing an absent one return the original instance. Size and emptiness read the backing map. Claude's call index folds three coordinated values in one pass, and Strict carries a visited set along an effectful recursive chain. |
| `union`, `intersection`, `difference`, `isSubset` | 363, 386, 409, 439 / 565, 618, 671, 731 | Binary operations on sets. The result types are the element union, element intersection, or left element type, respectively. Difference is directed. Subset tests all left members and stops at the first missing value. These sites had no set-to-set builder to replace. |
| `map`, `filter`, `some`, `every`, `reduce` | 470, 493, 529, 557, 581 / 806, 875, 971, 1039, 1103 | `map` may collapse equal outputs. `filter` supports refinements. `some` and `every` stop at the first decisive answer and use false and true, respectively, for an empty set. `reduce` takes a seed and receives no index. Model's membership overlap already uses `some`. |

The backing map, membership-based equality and key iteration are in `internal/hashSet.ts:22–37`. The trie iterator in `internal/hashMap.ts:794` determines traversal order. Set equality ignores input order, and iteration order is unsuitable for an insertion-order contract. Constructors and point operations are in `internal/hashSet.ts:69–104`, algebra and filtering in 107–162, and the short-circuit predicates and fold in 166–191. Membership uses a hashed trie lookup with equality for matching hashes, so hash collisions affect cost. A native `Set` has different equality and order guarantees. A set would also discard duplicate rows, edit keys or findings where the result must preserve them. `HashSet` has no direct `flatMap`, `filterMap` or effectful traversal in this release.

The selected alternatives were also checked against installed source. `Iterable.map` and `flatMap` are lazy (3164 and 3290), so `Option.all` (3015) and `Result.all` (2759) stop producing input at the first refusal. `Effect.findFirst` (970) evaluates the predicate sequentially and stops at the first match or failure. `HashMap.fromIterable` (331, internal 936–950) uses the last value for a repeated key. `Array.groupBy` (6975–7074) builds ordered buckets with own-property assignment, including keys such as `__proto__`. `Iterable.findFirst` (1411) extracts from a lazy search, and `Iterable.unfold` (4438) and `Array.unfold` (9515) advance explicit cursor state. `Array.mapAccum` (10028) can carry a flag and emit a value for each element. `Bytes.concat` (38–50) copies chunks in order into one fresh buffer.

## Dispositions

| File | Finding and disposition |
| --- | --- |
| `Https.test.ts` | The attached tools are a recorder inside a test service callback. The PEM writes already use a discard traversal for effects. |
| `ApiResponse.rules.ts` | Header writes configure the response object, retaining each per-name `Headers.set` and its overwrite behavior. |
| `EventLogging.test.ts` | A Ref captures the runtime logger service at the observation boundary. Copying its iterable into the observation already uses `A.fromIterable`. |
| `ReaderSettings.value.ts` | Migrated range parsing to a lazy mapped `O.all` and ranking to two folds. The first invalid range rejects the header. Specificity, weight and earliest range break ties in the original order, and valid zero-weight exclusions still apply. Existing header size and range limits stay in force. |
| `ReaderMiddleware.test.ts` | The two `add` calls compose the test API. The loop registers separate cases with the runner. |
| `Session.atoms.ts` | Registry writes advance the sign-in, reader settings and organization-switch lifecycle, including ownership and cleanup across effects. |
| `Catalog.verify.test.ts` | The witness map memoizes a first-seen ID used by command and event encoders across a replay. Its callback clients share the same mapping and ask for IDs on demand, so it stays a memo table. The story transformation itself already maps the steps. |
| `TableAssistant.component.tsx` | The registry write updates the current assistant state in response to an interaction. |
| `ReviewHistory.test.ts` | Storage twins and the fake server are state shared across requests and refreshes. The sent array is a request recorder, and registry writes drive the test lifecycle. |
| `Model.runtime.ts` | Receipt numbering must persist across invocations. Registry writes and the optimistic change append update live model state. Existing snapshot and event folds already return values. |
| `SayError.rules.ts` | Weak maps keep error references and memoize rendered causes. The two appends are pure single additions to diagnostic arrays. |
| `Paging.atoms.test.ts` | The answers array holds deferreds from asynchronous request callbacks. The registry write moves the current page. |
| `Seed.atoms.test.ts` | Counters observe starts and reads across effects. Pending callbacks are resumed from a queue. Registry writes maintain the live test state. The numbered loop asserts state per completion. |
| `BetterAuth.service.ts` | The router action registers the live Better Auth route. |
| `Json.test.ts` | The assignment deliberately makes a circular fixture for JSON rejection. |
| `Reason.test.ts` | Refs record tool and fetch activity and hold the fake runtime's settings, defects and answers between calls. Other loops register cases or assert results. The sequential file reads already collect with `Effect.forEach`. |
| `Lines.rules.ts` | Migrated both map sinks and the unowned array to a lazy owner index and one ordered grouping pass. Duplicate assignments keep the last owner, each bucket retains the row order and repeated views, and a unique symbol identifies unowned rows. Covered-row sets now consume lazy row IDs. The wraparound row search uses lazy `Iterable.findFirst` with the same empty, first-hit and self-exclusion behavior. |
| `StoredKeys.test.ts` | The fake local storage and IndexedDB are persistent stores across page lifecycles. The opened, created and used arrays record callbacks. Scheduled tasks and pending event handlers must remain removable or queued, and registry writes model state changes. |
| `ClaudeWitness.task.ts` | Migrated line classification and cursor advancement to lazy `Iterable.unfold`, call indexes to folds, briefing completeness and subjects to `A.mapAccum`, and row construction to maps and flat maps. The wait, spawn and tool helpers return rows directly. Part warnings and orphan warnings precede the session, then turns and their rows keep original order. Empty byte parts, terminal newlines, UTF-8 rejection, per-call evidence, last result and model usage, first-seen child deduplication and briefing equivalence are preserved. The scan remains linear in bytes and emitted rows, aside from the existing equivalence deduplication and trie operations. |
| `Erase.command.ts` | Migrated the proposed edit array to a lazy ordered `Result.all` lifted into Effect. The first missing scanned object returns the same typed error before a later edit is constructed. Manifest first, then blobs, with repeated keys preserved. Applying the journal is retryable command lifecycle state. |
| `RefusingProxy.service.ts` | Migrated the byte-copy sink to `Bytes.concat`. String chunks still encode to UTF-8, and the result is a fresh buffer even for a single chunk. The Ref records requests across sockets. |
| `PlanMerge.rules.ts` | Migrated the recursive skeleton and table builders to unfolds. Only recognized table rows are consumed, and the first matching table still supplies each heading's rows. No per-line prefix copy or recursive call stack. The separate row-order merge already folds strategic insertions into a caller-supplied order. |
| `DocumentTypes.check.ts` | The term-specific finding is a pure conditional addition. The readme traversal already returns its sequential effects through `Effect.forEach`. |
| `promiseTypes.ts` | Migrated the AST result to an iterator filter and one materialization, preserving compiler preorder and skipping type subtrees before visiting children. The compiler exposes synchronous callbacks, so the adapter buffers immediate child batches and retains compiler sibling arrays by reference. A depth stack tracks suspended iterators and holds no selected result. Both sequential predicate loops now use `Effect.findFirst`, preserving their selected effect calls and first failure. The checker and project memo tables live across requests and stay. |
| `Strict.check.ts` | `seen` is the persistent cycle guard for recursive config resolution. The no-ceiling finding is a pure addition to the drift list. |
| `ReleaseVersion.rules.ts` | The append explicitly places Other after typed sections. Existing maps and filters build the notes without a write sink. |
| `InfraSetup.test.ts` | `Context.add` registers the fake service. The MutableRef represents its simulated machine and records calls across command runs. Other loops assert behavior or prepare distinct test environments. |
| `ValueType.ts` | Existing persistent registry add and pure ordered fold. The first registered identity stays active, and each later duplicate or unidentified type still adds its own problem. |

## Focused verification

- The selected ReaderMiddleware, catalog DraftLines, ReviewLines and reviewHonesty, agent-record Rebuild, CodexCapture, Erase and EraseWorkerOrder, CLI PlanMerge, Promises and AlchemyCommand, and Review and ReviewLayout suites passed **184 tests across 13 files**.
- A direct probe of `Lines.rules.ts` with the Review fixture passed for last owner wins, prototype-shaped group keys, row object identity, repeated views, unowned tail order, empty and singleton search, and wraparound in both directions.
- Direct probes also passed for one-shot set conversion, equality under reordered input, duplicate additions, projection collisions and short-circuit membership predicates. The plan probe checked duplicate and absent headings and preserved the final newline.
- An early Review run encountered `A.map(Map.groupBy(...))` in the concurrently edited `Groups.rules.ts`, which fails with `self.map is not a function` in 4.2.0. Both Review suites passed on rerun after concurrent work advanced.
- Scoped source compilation passed for access contract, Review and agent-record. The final CLI run reported eight diagnostics elsewhere in the shared worktree and none in this lane. Formatting passed for all seven changed TypeScript files. A live erase and browser session were outside these focused checks.
