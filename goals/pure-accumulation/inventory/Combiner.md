---
type: Research
title: Combiner review sites
description: Baseline seed and write locations assigned to the Combiner module reviewer.
---

# Combiner review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/web/Shell/themeInit.test.ts` | 29 classes → 44 push |  |
| `apps/inventory/test/web/support/page.ts` | 165 left → 189 push; 167 asked → 182 push; 185 location → 196 =, 197 =, 198 = | 120 granted push; 181 MutableRef set; 184 MutableRef set |
| `apps/model/test/ConfirmPlanSweep.test.ts` |  | 116 HashMap set; 131 Ref set; 131 A append; 353 Ref set; 374 Ref set; 397 Ref set; 418 Ref set |
| `apps/model/test/Session.test.ts` |  | 175 Ref set; 196 Ref set |
| `packages/access/web/test/People/People.test.ts` | 122 activity → 136 +=; 123 reads → 131 += | 163 registry set |
| `packages/catalog/domain/src/Staging/Staging.rules.ts` |  | 118 A append |
| `packages/catalog/host/src/ItemStore.adapter.ts` |  | 894 db           .update(item) set |
| `packages/catalog/web/src/Notices/Notices.runtime.ts` | 49 records → 53 push; 50 index → 50 += | 82 registry set |
| `packages/catalog/web/test/support/draftWorldCommands.ts` |  | 214 R set; 228 R set; 249 R set; 255 R set; 302 R set; 345 R set; 367 R set; 482 R set; 498 R set; 572 R set; 573 R set |
| `packages/catalog/web/test/support/session.ts` | 68 out → 80 push; 69 left → 98 += |  |
| `packages/catalog/web/test/support/webLocks.adapter.ts` | 26 held → 34 =, 39 =, 56 =, 86 =; 27 queued → 38 =, 60 = | 39 A append; 56 A append; 60 A append |
| `packages/client/test/Freshness.atoms.test.ts` | 38 reads → 44 ++ |  |
| `packages/foundation/modeling/vocabulary/src/Rules.rules.ts` | 401 path → 411 push | 260 MutableHashSet add; 306 MutableHashSet add; 358 MutableHashMap set; 410 MutableHashMap set; 418 MutableHashSet add; 421 MutableHashSet add; 456 MutableHashSet add; 813 MutableHashSet add |
| `packages/foundation/primitive/observability/src/Logging.ts` | 204 written → 207 add |  |
| `packages/review/src/Grid/ReviewGrid.runtime.ts` |  | 513 HashSet add; 523 registry set |
| `packages/review/src/SavedProgress/SavedProgress.atoms.ts` |  | 65 ctx set |
| `packages/tooling/tool/agent-record/src/EraseSnapshot.task.ts` | 70 objects → 94 =; 71 captures → 99 push | 94 HashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/Corpus.rules.ts` |  | 280 A append |
| `packages/tooling/tool/cli/src/commands/Docs/PacketGoals.rules.ts` | 31 uses → 46 push; 87 found → 114 push; 88 i → 88 ++, 101 +=, 102 ++, 111 --, 121 --; 93 section → 96 =, 97 = |  |
| `packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts` | 218 nodes → 224 push; 219 parents → 226 set; 258 namespaces → 266 push; 573 count → 578 +=; 1054 problems → 1069 push; 1082 invalid → 1087 push; 1083 counts → 1092 =; 1115 actual → 1124 =; 1116 problems → 1123 =, 1126 push, 1130 push, 1135 push; 1117 total → 1122 += | 227 left push; 272 names push; 579 left push; 1058 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityFix.ts` | 291 rewrites → 302 push; 292 left → 299 push, 1238 push; 1248 stray → 1275 push | 405 A append; 483 A append; 606 MutableHashSet add; 640 MutableHashSet add; 645 MutableHashSet add; 657 MutableHashSet add; 665 MutableHashSet add; 778 MutableHashSet add; 786 MutableHashSet add; 794 MutableHashSet add; 913 MutableHashSet add; 925 MutableHashSet add; 940 MutableHashSet add; 971 MutableHashSet add; 1004 MutableHashSet add; 1036 MutableHashSet add; 1089 MutableHashSet add; 1129 MutableHashSet add; 1233 A append; 1234 A append; 1284 A append; 1308 A append; 1319 A append; 1385 A append; 1409 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/throwCode.ts` | 62 found → 66 push |  |
| `packages/tooling/tool/cli/src/commands/Patches/PatchesCheck.check.ts` |  | 452 A append; 614 A append |
| `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdiomHints.rules.ts` | 529 bound → 532 push; 530 calls → 567 push | 328 HashMap set |
| `packages/tooling/tool/cli/test/TurboCache.test.ts` | 346 packages → 360 = |  |
| `scratchpad/experiments/data-table/table/Table.ts` |  | 174 A append; 191 A append; 195 A append; 197 A append; 198 A append |
| `scratchpad/experiments/data-table/table/TableKeep.atoms.ts` |  | 83 ctx set; 133 ctx set |

## Effect 4.2.0 source

The worktree's `node_modules/effect/package.json` reports 4.2.0. Its `src/Combiner.ts`
is byte-for-byte identical to `~/YeeBois/references/effect/effect/packages/effect/src/Combiner.ts`
at reference HEAD `0b60d24d11`. Line numbers below apply to both copies of that file.
Other module line numbers refer to the installed source.

| API | Source | Behavior and fit |
| --- | --- | --- |
| `Combiner<A>`, `make` | `Combiner.ts:43,82` | Wraps a homogeneous `(A, A) => A`. It carries the binary operation only. The constructor does no validation of algebraic laws. It can describe a pairwise merge once both operands are values. |
| `flip` | `Combiner.ts:114` | Reverses the two arguments on every call. Traversal order stays with the caller. For a noncommutative combiner, this can change which duplicate survives or the order of a concatenation. |
| `min`, `max` | `Combiner.ts:148,182` | Chooses by `Order<A>` and returns the right operand on ties. Use an explicit order and check which original value wins. Notice retention needs every eligible record, sorted, so an extremum would discard records. |
| `first`, `last` | `Combiner.ts:212,242` | Selects the left or right value. Useful once a merge has two values for the same key. Use a separate keyed collection for equality and deduplication. For a first qualifying node, the traversal can stop at the match. |
| `constant` | `Combiner.ts:275` | Both arguments are ignored and the configured value is returned. It neither stops input production nor supplies an identity for an empty fold. |
| `intercalate` | `Combiner.ts:310` | Inserts a middle value as `combine(left, combine(middle, right))`. Use this grouping when order or associativity matters. `A.join` already expresses the existing delimiter operations. |
| `Reducer<A>`, `make`, `flip` | `Reducer.ts:56,120,173` | Adds an identity and `combineAll` to the pairwise contract. The default is a left fold beginning with the identity and consuming the iterable once. `flip` rebuilds the default fold and drops a custom `combineAll`. |
| Ready-made reducers | `Number.ts:1503,1527,1559,1584`, `String.ts:2646`, `Boolean.ts:823,844`, `Array.ts:10580–10616` | Numeric and string reducers represent scalar addition or concatenation. Numeric min/max use `Math.min` and `Math.max`; their NaN and signed-zero behavior comes from those functions. The array reducers repeatedly concatenate the accumulated prefix, so collecting one element at a time this way can cost quadratic time. Use `A.fromIterable`, `A.flatMap` for arrays, or `Iterable.flatMap` for lazy sources. |

The assigned sites need a projection, a stateful scan, or sequencing. A homogeneous merge would leave the work of
producing the inputs to another API. Relevant primitives used here include `Iterable.flatMap` (3290),
`Iterable.unfold` (4438), `A.fromIterable` (426), `A.mapAccum` (10028), `Result.all` (2759),
`Effect.forEach` (1165), and `Stream.unfold`, `paginate`, `mapEffect` and `runFold`
(1576, 1622, 2215 and 19617). `Result.all` only stops evaluation upstream when the input is lazy.
The installed `A.flatMap` consumes arrays. Use `Iterable.flatMap` when the producer is a generator.
For sequential stream maps, `Stream.mapEffect` flattens the current page through `Channel.flattenArray`
before calling the per-key effect at concurrency 1. The next page is requested after that page's effects succeed.

## Dispositions

| Assigned file | Result |
| --- | --- |
| `themeInit.test.ts` | Retained the shared DOM class-list spy. The browser script adds classes after the test double installs its callbacks. |
| `support/page.ts` | Retained navigation and lock callback records, ref registration and the live history location. Their writes occur across browser calls and scheduled turns. |
| `ConfirmPlanSweep.test.ts` | Retained the workflow step cache, store-call trace, and fault ref. The trace tracks attempts and is read by the simulated store; the fault setters change behavior of later effects. |
| `Session.test.ts` | Retained effect-run sentinels. The two tests assert that refused calls never run the supplied effect. |
| `People.test.ts` | Retained request counters, including the counter that completes the test's deferred, and the registry write that drives the mutation under test. |
| `Staging.rules.ts` | The append adds one overflow note to an already selected set. Selection and counting already use pure array operations. |
| `ItemStore.adapter.ts` | The candidate is the SQL update to a persisted item. |
| `Notices.runtime.ts` | Replaced the record array with a lazy indexed scan, filtering keys and reading timestamps on demand before sorting. The length is still read on each advance. Stable sort order, removal order and registry writes stay on the original path. |
| `draftWorldCommands.ts` | Retained command transitions and histories on the live model. The decision copy starts with the server's current decisions and is updated alongside incident and write histories. |
| `support/session.ts` | Retained the queue of outstanding questions, latest-question lookup, leave counter and mount/unmount bookkeeping across refreshes and replies. |
| `webLocks.adapter.ts` | Retained held locks and queued waiters. Grant, abort and release callbacks share these over multiple effects. |
| `Freshness.atoms.test.ts` | Retained the read counter on the live atom fixture. |
| `Rules.rules.ts` | Used lazy frontier unfolding with a persistent set for reachability and `A.mapAccum` for collision tables, first exceptions, repeated pairs and category parents. The gist cycle traversal unfolds each path and yields only cycle nodes. The classified and current-path indexes are local traversal state. They prevent revisits and keep deep chains stack-safe. |
| `Logging.ts` | Retained weak identity deduplication across logging callbacks. Weak reachability prevents a cause's entry from extending its lifetime. |
| `ReviewGrid.runtime.ts` | Retained atom registry state for row expansion and the scroller callback. |
| `SavedProgress.atoms.ts` | Retained the registry write for persisted progress. |
| `EraseSnapshot.task.ts` | Used `Stream.paginate` and a sequential effect per key. Listing, read, digest, write and manifest decode keep their original order and use the original temporary-directory scope. The fold keeps last-write-wins objects and prepends captures in constant time, then reverses once. Repeated keys therefore cost no additional retained state unless they contribute a capture. The referenced-segment check still runs after all pages. |
| `Corpus.rules.ts` | The path normalization already uses a pure `Option` fold. Its append receives an existing path and participates in ordered push/pop normalization. |
| `PacketGoals.rules.ts` | Used a lazy Result producer to check qualifying edges in order and stop at the first malformed goal. Sorting starts after successful collection. Goal tables are emitted at the same scan boundaries via an iterator. Heading level is a fold over the prefix and the table index still skips exactly the consumed rows. |
| `Assertions.check.ts` | The AST iterator preserves last-child-first traversal, then builds the node array and weak parent index from entries. The same iterator counts assertions without collecting nodes. Imports and diagnostics use projections. Reason groups preserve key order and counts. Ledger file and decision reads remain sequential and fail fast through `Effect.forEach`. |
| `identityFix.ts` | Rule helpers return a diagnostic or rewrite. The traversal emits those in the original rule and child order. The two working indexes still coordinate which rules may claim nodes and which composer references have been handled. The existing pure conflict fold still chooses the first compatible edit; dropped reports are mapped in order. The stray lookup stops at the first candidate because only its location and existence were read. The later appends add one contextual refusal to the finished report. |
| `throwCode.ts` | Uses the Array lane's shared `wordsOf` lexer iterator to collect fallback throw statements. Dot-prefixed member names still skip, and the parseable path still uses `nodesIn`. |
| `PatchesCheck.check.ts` | The `seen` append extends a branch-local ancestry path in an already pure reachability check. The final append adds one failure summary to assembled findings. |
| `SchemaIdiomHints.rules.ts` | Uses Oxc's parser-provided child keys for pre-order traversal and a binding projection with the same declaration cases. Folds projected names into the existing `HashMap` count and selects calls in visitor order. The call scan is skipped when no schema alias survives. |
| `TurboCache.test.ts` | The effectful unfold carries the current frontier and package names. The test still reads each wave sequentially, deduplicates with the same array operations, and uses the final state for its assertions. |
| `Table.ts` | Columns and diagnostics already use a pure fold. The check for repeat names consults accepted columns, so an absent property repeated twice still yields two missing-property diagnostics. The other append adds one problem to an existing table result. |
| `TableKeep.atoms.ts` | Retained local atom writes in the query and view setters. |

The remaining pushes in the changed files are pending-node work stacks. They provide constant-time push and pop for
the iterative AST walks. Replacing them with repeated immutable array copies would change the traversals' cost.

## Focused proof

| Check | Result |
| --- | --- |
| CLI tests for assertions, packet goals, identity fixes and bypasses, schema idiom hints and properties, throw, Turbo cache and docs | 220 passed across 9 files. |
| CLI patch tests | 33 passed. |
| Vocabulary rules | 95 passed, including the 6,000-link gist chain with a two-node cycle. |
| Stored notices | 8 passed. |
| Erase, local Worker/R2 erase and Worker order | 5 passed. The R2 test drove the CLI through a sender erase, refusal on orphan evidence, and a fingerprint erase. Source inspection checked the sequential page path. These tests did not force an empty continuation page or a repeated key across pages. |
| Package typechecks | Vocabulary, agent record and catalog web passed. The CLI test typecheck reported diagnostics in `DocSource.rules.ts:772` and `DocLaw.task.ts:106`, both outside this assignment. It reported none in the assigned files. |
| Source reconciliation | 27 assigned paths reconciled against the disposition table. The 9 changed TypeScript files passed `oxfmt --check` and scoped `git diff --check`. |
