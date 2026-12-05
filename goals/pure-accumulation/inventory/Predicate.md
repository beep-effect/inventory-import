---
type: Research
title: Predicate review sites
description: Baseline seed and write locations assigned to the Predicate module reviewer.
---

# Predicate review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/src/api/v1/Document.rules.ts` | 162 renamed → 171 =, 178 =; 181 next → 184 =; 197 passes → 198 += |  |
| `apps/inventory/src/web/Gallery/ReviewGallery.atoms.ts` |  | 175 ctx set |
| `apps/inventory/test/server/Auth.slow.test.ts` | 638 statuses → 648 push; 639 attempt → 639 ++ |  |
| `packages/access/domain/test/People.test.ts` | 155 lines → 157 push |  |
| `packages/access/host/test/SessionSpans.test.ts` | 75 recorded → 79 push | 47 HttpApi.make("probe") add; 48 HttpApiGroup.make("probe") add; 84 Context add |
| `packages/catalog/domain/test/ImportReview.api.test.ts` |  | 242 HashMap set; 265 HashSet add |
| `packages/catalog/domain/test/MySteps.api.test.ts` | 166 sawUndone → 171 = |  |
| `packages/catalog/host/src/ImportBatchStore.adapter.ts` |  | 599 db             .update(importBatchRow) set; 621 db             .update(importBatchRow) set; 643 db             .update(importBatchRow) set |
| `packages/catalog/web/src/Review/VendorsForm.component.tsx` |  | 122 A append |
| `packages/catalog/web/test/Import/RemoveImport.test.ts` | 56 asked → 64 ++, 72 ++; 112 kept → 115 push; 235 requested → 239 push | 77 MutableHashSet add; 80 MutableHashSet add; 96 registry set; 215 t.registry set; 216 t.registry set; 246 t.registry set |
| `packages/catalog/web/test/Review/ReviewDraft.test.ts` | 100 gets → 114 push; 101 saves → 123 push; 638 started → 639 +=; 711 worked → 712 +=, 713 += | 77 page.said push; 81 page.said push; 149 registry set; 204 registry set; 379 t.registry set; 549 t.registry set; 558 t.registry set; 593 t.registry set; 622 t.registry set; 623 t.registry set; 646 t.registry set; 674 t.registry set; 690 t.registry set; 738 t.registry set |
| `packages/drivers/d1/test/Drizzle.slow.test.ts` |  | 60 db.update(checked) set |
| `packages/foundation/modeling/csv/src/Csv.ts` | 137 records → 140 push; 138 diagnostics → 141 push; 145 at → 149 = |  |
| `packages/foundation/modeling/csv/test/Csv.property.test.ts` | 108 progress → 114 push; 131 calls → 144 push |  |
| `packages/foundation/modeling/xlsx/src/internal/container.ts` | 37 i → 37 +=; 43 out → 44 +=; 79 out → 82 set; 80 at → 83 +=; 103 paths → 115 push; 106 inflated → 124 +=; 117 held → 131 push; 119 size → 123 +=; 156 held → 163 push; 157 size → 164 += | 114 MutableHashSet add; 136 MutableHashMap set; 169 MutableHashMap set |
| `packages/foundation/modeling/xlsx/test/hostile.test.ts` | 354 marked → 357 = | 293 i +=; 294 lastEntry +=; 343 bytes set |
| `packages/review/src/Draft/Groups.rules.ts` |  | 86 rowIds push; 87 froms push; 109 MutableHashMap set; 110 MutableHashMap set; 147 seen.value add; 148 MutableHashMap set |
| `packages/review/src/Grid/ColumnPlan.rules.ts` |  | 96 MutableHashSet add |
| `packages/tooling/tool/agent-record/test/MergeLinks.test.ts` |  | 211 DateTime add |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoopReview.rules.ts` |  | 90 MutableHashMap set; 96 MutableHashSet add; 103 MutableHashMap set; 103 A append; 130 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/Examples.rules.ts` | 327 index → 328 += | 112 A append; 117 A append |
| `packages/tooling/tool/cli/src/commands/Docs/Glossary.rules.ts` | 51 entries → 68 push; 52 section → 56 = | 110 lines push; 115 details push; 117 details push; 119 details push; 121 details push; 122 lines push |
| `packages/tooling/tool/cli/src/commands/Docs/Glossary.task.ts` | 64 terms → 70 push; 198 additions → 201 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/DocCategories.check.ts` | 51 found → 52 push, 53 push, 56 push, 61 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts` | 131 found → 134 push; 240 properties → 243 push; 689 found → 705 push; 725 path → 728 push; 772 kept → 781 push; 882 reassigned → 903 push; 883 writes → 899 push; 884 calls → 911 push; 885 topAssigned → 907 push; 1069 refs → 1087 push, 1098 push; 1070 attributes → 1088 push | 135 pending push; 566 A append; 703 pending push; 710 pending push; 739 A append; 780 MutableHashSet add; 892 A append; 912 pending push; 1079 A append; 1103 pending push |
| `packages/tooling/tool/cli/src/commands/VersionSync/VersionSync.task.ts` |  | 669 A append |
| `scratchpad/experiments/data-table/core/Aggregation/Aggregation.behavior.ts` |  | 195 R set; 201 R set |
| `scratchpad/experiments/data-table/primitives/Search.runtime.test.ts` | 15 heard → 19 push, 22 push |  |

## Effect 4.2.0 source review

I compared the installed `node_modules/effect/src/Predicate.ts` with
`~/YeeBois/references/effect/effect/packages/effect/src/Predicate.ts` at reference HEAD `0b60d24d11`.
Both package manifests report 4.2.0. The non-JSDoc source matches. The installed file repeats JSDoc on overloads,
so the two copies have different line numbers.

| API | Reference line | Installed line | Fit and pitfalls |
| --- | ---: | ---: | --- |
| `Predicate<A>`, `PredicateTypeLambda`, `Refinement<A, B>`, and namespace `In`/`Out`/`Any` | 50, 84, 122, 185–334 | 50, 84, 122, 185–334 | A predicate returns a boolean and consumes its input contravariantly. A refinement gives TypeScript a narrowed success type. `A.filter` and `A.every` have refinement overloads. Use a `Filter` or a value-returning reader when selection also extracts a value. |
| `mapInput`, `compose`, `and`, `or`, `not` | 369, 1471, 1691, 1644, 1611 | 369, 1757, 2221, 2058, 2025 | `mapInput` projects once before testing and returns a plain predicate. `compose` tests the narrowed value only after its first guard passes. Two refinements combined with `and` or `or` narrow to intersection or union, with left-to-right short-circuiting. `not` returns a plain predicate, so use a named complementary guard when a caller needs narrowing. |
| `isTupleOf`, `isTupleOfAtLeast`, `Tuple`, `Struct` | 403, 437, 1511, 1564 | 467, 559, 1925, 1978 | The first two check length on an already typed array. `Tuple` tests configured indexes and does not enforce arity. `Struct` tests configured own enumerable keys, including symbols, by reading the corresponding input values. A missing value can therefore pass when the field predicate accepts `undefined`. Existing schema decoding continues to govern external data. |
| `isTruthy`, `isNotUndefined`, `isNullish`, `isNotNullish` | 470, 849, 942, 974 | 650, 1017, 1110, 1142 | Truthiness also drops false, zero and the empty string. Nullish and undefined guards preserve those values and carry explicit narrowing. `A.getSomes` keeps all the values of `Some`, including falsy values. |
| `isObjectOrArray`, `isObject`, `isObjectKeyword`, `hasProperty`, `isTagged`, `isIterable` | 1052, 1085, 1150, 1186, 1218, 1344 | 1220, 1253, 1318, 1354, 1450, 1630 | `isObject` excludes arrays and functions but accepts instances. `hasProperty` uses `in` and sees inherited fields. `isTagged` adds strict equality on `_tag`; it checks no payload fields. `isIterable` accepts strings and tests the presence of `Symbol.iterator`; a property with a non-callable value can satisfy the guard. `Document.rules.ts` still branches on arrays before walking records. The ref rule keeps the parser's existing structural guards. |
| `every`, `some` | 1901, 1940 | 2873, 2912 | These test one value against an iterable of predicates. Empty input yields true for `every` and false for `some`. The iterable is visited at each call, in order up to the first decisive result. Closing a one-shot generator on early exit prevents reusing it on the next call. `A.every` is the match for checking every element of a byte prefix or status list with one predicate. |

Predicates classify values. Where traversal emits values, the implementations use selection, grouping, ordered folds,
unfolding, or stream collection. In the installed source, `A.separate` returns successes before failures
(`Array.ts:8642`). `Result.all` stops at the first failure of an iterable (`Result.ts:2759`).
`Effect.reduce` takes a seed thunk (`Effect.ts:690`) and `Effect.forEach` supports explicit sequential execution
(`Effect.ts:1165`). `Bytes.concat` sizes and copies the chunks into a fresh typed array (`Bytes.ts:38`).

## Dispositions

| Assigned file | Disposition |
| --- | --- |
| `Document.rules.ts` | Emits renames to `R.fromEntries`, with the existing occupied-name lookup tracking collisions as the pass runs. The next registry selects the first schema under each destination before construction. The special destination `__proto__` retains ordinary assignment semantics because it can alter the new object's prototype and subsequent writes. Recursive reference rewrites, response and cookie edits, and the bounded fixed-point counter edit the live OpenAPI document. |
| `ReviewGallery.atoms.ts` | Retained the atom write keyed to the selected gallery example. It stores a user's edits across renders. Row and kind selection already use value transforms. |
| `Auth.slow.test.ts` | Sequential `Effect.forEach` returns the eleven statuses. The same client, attempt numbers and request order reach the rate limiter. |
| `People.test.ts` | Retained lines recorded by the logger callback. The later loop asserts each recorded value. `Effect.forEach` already runs the logging actions. |
| `SessionSpans.test.ts` | Retained spans recorded by the tracer callback at span creation. The API/group and Context calls construct the fixture. |
| `ImportReview.api.test.ts` | Retained the fixture's comparison registry and revoked-member Ref. Both carry state between requests. |
| `MySteps.api.test.ts` | `Effect.reduce` threads the last successful undo through consecutive requests, then returns the value used for redo. Remaining loops make requests and immediately assert responses. |
| `ImportBatchStore.adapter.ts` | SQL updates persist totals; query builders and transactions carry database operations. |
| `VendorsForm.component.tsx` | Appending a vendor and setting preferred fields are form event updates. |
| `RemoveImport.test.ts` | Retained counters and the gone-set across RPC calls, registry writes for fixture events, and the request and keepalive callback recorders. |
| `ReviewDraft.test.ts` | Retained RPC deferred request queues, toast capture, subscription counters and Atom registry writes. Their lifetimes span independent fixture actions. |
| `Drizzle.slow.test.ts` | The empty update is an intentional invalid SQL fixture. The loop over causes asserts their contents. |
| `Csv.ts` | A single generator yields records and diagnostics into `A.separate`, in order within each output. Its parser state, cursor and running record count govern progress and stopping. End-of-input still flushes only when the machine can continue and the final progress report follows the flush. |
| `Csv.property.test.ts` | Retained callbacks capturing progress and read events for later assertions. The nested loops parameterize round-trip properties. |
| `container.ts` | Name widening maps Unicode code points, the magic prefix uses short-circuiting `A.every`, and `Bytes.concat` replaces the typed-buffer writer. Sequential stream collection emits census paths and kept parts and folds the later pass directly into its HashMap. Per-part and total inflation counters and the duplicate-path set remain validation state. Directories skip their body, unwanted census parts are checked and discarded, and wanted bodies finish before the next entry is read. |
| `hostile.test.ts` | Retained the directory offset cursor and byte writes that intentionally corrupt archive fixtures. Existing pure reductions and maps already collect test values. |
| `Groups.rules.ts` | Waiting fixes are grouped once by string ID using insertion-ordered `Map.groupBy`; row order, first fix, mixed semantics and stable sort ties are preserved. Variant counts fold into a HashMap, with first-seen spellings from a Set to preserve stable ties. The exported `gathered` collector still serves the applied-group caller outside this assignment, with its existing live `add` contract. |
| `ColumnPlan.rules.ts` | A lazy unfold keeps the final immutable set, stopping at the same fit check and preserving exact summation order. A repeated ID hides all its columns and the result is still emitted in original column order. |
| `MergeLinks.test.ts` | `DateTime.add` is pure date arithmetic; the loops exercise independent fixture cases. |
| `DocLoopReview.rules.ts` | Ordered effectful folds build validated indexes and carry the seen-finding/overlap state. Duplicate, unknown-target and overlap checks keep their existing precedence. The final verdict traversal remains in input finding order. |
| `Examples.rules.ts` | Fence code and fence results already use a pure fold. The collision cursor finds the first available assertion identifier. The emitted assertion module intentionally keeps runtime callback coverage for each executed example. |
| `Glossary.rules.ts` | A generator and `Result.all` collect valid entries through the first refusal. Section and slug tracking are parser state. Line and detail generators feed join directly, preserving blank lines and relation order. |
| `Glossary.task.ts` | Sequential traversals return term encodings and newly validated additions. Compaction happens after the checks, before the existing scoped file operations. First failure and file-operation order stay the same. |
| `DocCategories.check.ts` | Direct missing result and ordered flat mapping of per-tag findings, with a duplicate prefix when present. An invalid repeated tag still emits both applicable findings. |
| `refCallbacksCode.ts` | Node/place/report generators emit to filter, collection or partition. Member and key paths use unfold, retaining budget checks and the open-key distinction. Path deduplication still discards all partial results if the budget expires. Pending node stacks and the shared per-read budget remain traversal state; their depth-first order and tick placement are preserved. |
| `VersionSync.task.ts` | The append is already a pure plan composition. Existing effectful reads and plan builders return their values through combinators. |
| `Aggregation.behavior.ts` | Metric regrouping is already a pure fold. Its nested `R.set` calls return new records, preserving last-present-wins updates. |
| `Search.runtime.test.ts` | Retained the subscriber recorder, which observes two callable forms and their invocation order. |

The final assigned-file scan checked the original seeds and additional writes, enclosing loops, and called local
builders for aliases and reducer seeds. Direct file edits are confined to the assigned paths above.

## Focused proof

- OpenAPI document properties passed 8 tests, including the 500-case schema comparison and nested reference folding.
  The rate-limit case passed in the app's slow project with 17 unrelated cases skipped.
- CSV passed all 13 property and progress tests on the shared worktree. XLSX passed 59 tests across
  `hostile.test.ts` and `Xlsx.read.test.ts`, including truncation, duplicate paths, byte caps and checksum validation.
- Review Draft and Grid passed 226 tests, including stable group order and repeated column IDs. Catalog undo and
  import review passed 24 tests, and the two catalog-web recorder suites passed 24. The People and SessionSpans suites
  passed 16 and 3 respectively.
- Glossary, RefCallbacks, DocLoopReview and DocMaintenance passed 44 tests together. An earlier Examples run passed
  before a concurrent change to `Examples.task.ts). The subsequent larger tooling run was stopped on the
  workstation compute instruction, so it produced no final result for Examples or VersionSync.
- Focused compiler runs identified thunk seeds for `Effect.reduce`, direct `Effect.succeedNone` and a typed AST
  write array. Those issues were corrected. Some package compiler runs reported diagnostics in the other migration
  files of the shared worktree. Hosted checking remains the integrated compiler and test gate.

Benjamin subsequently chose to [treat all component names as data](../../../explorations/traits/decisions/2026-12-05-openapi-component-keys.md). The integrated implementation groups entries by their resolved name and maps each group to its first schema. The reserved-name regression exercises the public document transform.
