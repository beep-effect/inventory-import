---
type: Research
title: Option review sites
description: Baseline seed and write locations assigned to the Option module reviewer.
---

# Option review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/support/app.ts` |  | 358 MutableRef set; 482 MutableRef set; 488 MutableRef set; 510 MutableRef set; 518 MutableRef set; 519 MutableRef set; 593 pending push; 759 MutableRef set |
| `apps/inventory/test/web/Shell/refusedStorage.test.ts` | 50 registry → 52 set |  |
| `packages/access/host/test/AuthOptions.slow.test.ts` | 159 lines → 161 push |  |
| `packages/catalog/domain/src/Review/CellReading.rules.ts` | 318 rewritten → 329 +=; 319 previousEnd → 330 = |  |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts` |  | 222 db.update(confirmPlan) set |
| `packages/catalog/web/src/Reading/Csv.rules.ts` |  | 73 notes push; 87 notes push; 108 notes push |
| `packages/catalog/web/src/Reading/Xlsx.rules.ts` | 175 kept → 182 push; 177 lastRow → 184 =; 199 unreadable → 207 push; 200 unreadableRows → 208 push; 228 notes → 229 push, 231 push | 216 MutableHashMap set; 217 MutableHashMap set; 225 MutableHashMap set |
| `packages/catalog/web/test/Items/ItemsTableAddress.test.ts` | 31 replaced → 47 push; 32 at → 36 =, 37 =; 204 asked → 211 push; 231 queries → 238 push |  |
| `packages/catalog/web/test/Reading/ReaderStart.test.ts` | 56 started → 63 =, 96 = | 41 started push; 44 MutableRef set; 48 A append |
| `packages/catalog/web/test/Reading/ReaderWorker.test.ts` | 43 posted → 48 push; 44 handlers → 52 push; 282 posted → 285 push |  |
| `packages/catalog/web/test/Reading/readInPieces.test.ts` | 25 reports → 33 push |  |
| `packages/catalog/web/test/Reading/readSpreadsheet.test.ts` | 562 zipHead → 563 set; 639 calls → 642 +=; 674 calls → 677 += |  |
| `packages/foundation/modeling/xlsx/src/Xlsx.ts` | 132 order → 147 push; 222 warnings → 227 push; 345 entries → 346 push, 349 push; 369 headings → 375 push | 146 MutableHashMap set; 158 read.reader push; 159 MutableList append; 339 MutableHashSet add; 340 MutableHashMap set; 374 MutableHashSet add; 564 state push |
| `packages/foundation/primitive/locale/src/Words.ts` |  | 81 MutableHashMap set |
| `packages/review/src/Row/Overlay.component.tsx` |  | 126 MutableRef set |
| `packages/tooling/tool/cli/src/commands/Docs/BriefingEvidence.task.ts` | 136 holds → 154 = |  |
| `packages/tooling/tool/cli/src/commands/Docs/DocSource.rules.ts` | 231 found → 236 =; 774 parts → 781 push, 784 push, 786 push; 806 apis → 968 =, 1019 =, 1076 =, 1148 =; 830 diagnostics → 836 =, 921 =, 1185 =; 842 signatureLinks → 848 =; 856 twinCandidates → 869 =, 1078 =; 1052 namespaceIndex → 1150 +=, 1181 +=; 1093 declarationIndex → 1108 +=; 1094 nestedIndex → 1103 +=; 1118 declarationIndex → 1123 += | 236 A append; 392 A append; 399 A append; 407 A append; 437 MutableHashSet add; 751 MutableHashMap set; 754 A append; 816 MutableHashMap set; 837 MutableHashMap set; 845 MutableHashSet add; 867 MutableHashMap set; 869 A append; 884 MutableHashMap set; 966 A append; 968 A append; 1019 A append; 1059 A append; 1076 A append; 1078 A append; 1148 A append; 1185 A append; 1191 MutableHashSet add |
| `packages/tooling/tool/cli/src/commands/Docs/PlanChanges.check.ts` | 234 prose → 245 push; 236 table → 241 ++; 237 at → 237 ++, 240 +=; 265 steps → 273 = | 272 previous push; 359 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityPackage.ts` | 60 seen → 80 =; 61 counts → 75 =; 62 read → 70 push, 72 push, 79 push, 82 push | 75 HashMap set; 80 HashMap set |
| `packages/tooling/tool/cli/src/commands/Laws/internal/lines.ts` | 24 before → 28 = |  |
| `packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts` |  | 544 A append; 556 A append |
| `packages/tooling/tool/cli/test/Scratch.test.ts` | 935 asked → 938 push |  |
| `scratchpad/experiments/data-table/primitives/DataTableViewOptions.component.tsx` |  | 170 A append; 170 A append; 171 A append; 305 A append |
| `scratchpad/experiments/data-table/table/TableAddress.test.ts` |  | 217 A append; 219 A append |
| `scratchpad/experiments/ts-morph-probe/TsMorphProbe.ts` | 122 seen → 124 push; 159 reading → 171 +=, 175 push, 182 push, 185 +=, 186 +=, 188 +=, 189 +=, 190 push; 212 exports → 223 +=; 213 exportsWithBlock → 224 +=; 214 multiSignatureExports → 236 +=; 215 signatures → 238 +=; 216 signaturesWithBlock → 242 +=; 217 dualExports → 232 +=; 218 dualExportsWithTwoSignatures → 233 +=; 219 dualsWithFewerSignatures → 234 push; 289 readings → 315 push; 290 failures → 306 push, 317 push, 323 push; 291 projects → 309 +=; 292 files → 298 += |  |

## Effect Option in the reference and pin

Source coordinates below refer to `packages/effect/src/Option.ts` at local reference revision
`0b60d24d116849917a0c10af76f05045e72d5470` and `node_modules/effect/src/Option.ts` from the installed
`effect@4.2.0`. The lock and root catalog pin 4.2.0.

| Contract | Reference line | 4.2.0 line | Traversal implications |
| --- | ---: | ---: | --- |
| `Option<A> = None<A> \| Some<A>`, `none`, `some` | 57, 78, 133, 266, 297 | 57, 78, 133, 266, 297 | The tags narrow the union. A `Some` carries one payload, including `undefined` if deliberately supplied. |
| `fromNullishOr`, `fromUndefinedOr`, `liftPredicate`, `filter` | 798, 833, 2099, 1953 | 1105, 1140, 3828, 3538 | Convert absent lookup results or admit optional outputs. Zero, false and the empty string are still values. |
| `map`, `flatMap`, `filterMap`, `match`, `getOrElse` | 1124, 1256, 1906, 418, 602 | 1499, 1739, 3431, 418, 669 | Transform a present value, chain a lookup that may be absent, or consume the two cases. The fallback thunk runs only on `None`. |
| `orElse`, `firstSomeOf` | 640, 755 | 769, 1062 | Pick the first available value. `orElse` defers its fallback. `firstSomeOf` stops pulling a lazy iterable on the first `Some`. Mapping an array eagerly before calling it still evaluates every element. |
| `product`, `productMany`, `all`, `zipWith`, `gen` | 1577, 1619, 1680, 1744, 2427 | 2786, 2888, 3015, 3079, 4568 | Require every input. `all` preserves tuple or struct fields and stops an iterable at the first `None`. `gen` stops advancing on the first yielded `None`. It has no typed error payload or Effect resource scope. |
| `reduceCompact`, `toArray` | 1781, 1825 | 3180, 3280 | `reduceCompact` folds present values once in order from a supplied seed. `toArray` emits zero or one value. For a collection of independent candidates, use `A.getSomes` or `Iterable.getSomes`. For a direct one-pass projection, use `A.filterMap` with `Filter.fromPredicateOption`. |
| `makeReducer`, `makeCombinerFailFast`, `makeReducerFailFast` | 2473, 2512, 2551 | 4614, 4653, 4692 | The first lifts a combiner with `None` as the identity. The fail-fast combiner makes `None` absorbing. The fail-fast reducer starts at `Some(initialValue)` and stops pulling on `None`. Use the form that matches the domain's identity and failure behavior. |

`O.liftThrowable` converts an exception into absence and throws away the cause. Keep typed parse failures in
`Result`, `Effect` or `Stream`. `O.tap` calls back for a `Some` and returns the original option. It does not collect
outputs or make a callback pure. An Option containing an array still pays for copying that array on every append.

CSV notes and documentation link reads are real fits for Option. A missing note or an invalid link contributes
zero results, so compact the candidates after constructing them in source order. A briefing row's filename and
blame commit are jointly required, so use `O.all` on that pair. The same rule fits a documentation twin's holder
index and API record. Plan steps need the first matching table, so `Iterable.findFirst` consumes the generator
only up to that table. XLSX needs to preserve typed failures and stream progress in order, so the traversal
belongs in Effect and Stream. Option handles optional rows, layouts, lookups and notes within those results.

## Dispositions

| Assigned file | Decision and behavior |
| --- | --- |
| `apps/inventory/test/server/support/app.ts` | Retained the acting-member ref, injected failures and request counters, and test-side address or request state. `afterAnswerInto` records already-started detached fibers arriving independently from platform callbacks. `settled` joins them later. |
| `apps/inventory/test/web/Shell/refusedStorage.test.ts` | Retained the atom registry write that triggers storage behavior. |
| `packages/access/host/test/AuthOptions.slow.test.ts` | Retained the auth logger callback recorder. The numbered loop runs stateful requests in order and asserts along the way. |
| `packages/catalog/domain/src/Review/CellReading.rules.ts` | `rewriteCostTokens` yields slices and replacements from one scanner and joins once. The scanner and previous replacement end remain cursors. The replacement callback still advances the same scanner, including on refused replacements. |
| `packages/catalog/host/src/ConfirmPlanStore.adapter.ts` | Retained the database update that marks a confirm plan kept. |
| `packages/catalog/web/src/Reading/Csv.rules.ts` | Formed optional delimiter, encoding and stray quote notes and compacted them in order after supplied notes. The file reader's progress callback and typed refusal remain at the same boundary. |
| `packages/catalog/web/src/Reading/Xlsx.rules.ts` | Collected one indexed row stream, with awaited progress reports every 2,000 rows and the final notification only on success. Folded the extent and first row indices, emitted dense grid cells from the sorted sparse rows, and projected unreadable references and format notes. Kept first-row wins, physical order for diagnostics, first occurrence of each row or format code, and the blank grid's minimum dimension. Each selected cell is visited a bounded number of times. |
| `packages/catalog/web/test/Items/ItemsTableAddress.test.ts` | Retained location and history state, replacement and server-query recorders, and timer cleanup. The example loop registers tests. |
| `packages/catalog/web/test/Reading/ReaderStart.test.ts` | Retained the active worker lifecycle, message handler ref, and start and request recording callbacks. |
| `packages/catalog/web/test/Reading/ReaderWorker.test.ts` | Retained worker port handlers and posted-message recorders to observe message order and worker lifetime. |
| `packages/catalog/web/test/Reading/readInPieces.test.ts` | Retained the progress recorder and iteration that asserts the progress sequence. |
| `packages/catalog/web/test/Reading/readSpreadsheet.test.ts` | Retained the byte fixture copy into the typed buffer and callback counters that detect unintended file reads. |
| `packages/foundation/modeling/xlsx/src/Xlsx.ts` | Sequentially prepared sheet readers with `Effect.reduce`. Consumed each XML stream once, checked the same event batches for failures and took warnings in requested sheet order on failure. Materialized row results with `Stream.runCollect` and returned each part's completed rows and layout together. The reader's tokenizer and stream `mapAccumArray` hold parser state. The workbook projects warnings and sheets in workbook order. Record reading keeps validation short-circuiting and builds defaults and row entries from optional lookups. Record writing yields headings on first occurrence and retains only the distinct keys. |
| `packages/foundation/primitive/locale/src/Words.ts` | Retained the compiled-message cache. It shares parse results, including absent results, across separate word lookups. |
| `packages/review/src/Row/Overlay.component.tsx` | Retained the overlay's mutable ref for UI lifecycle state. |
| `packages/tooling/tool/cli/src/commands/Docs/BriefingEvidence.task.ts` | Produced holds from a guarded Effect branch and jointly required the filename and blame commit for each row. The selected commands keep their sequence and the existing date lookup concurrency. |
| `packages/tooling/tool/cli/src/commands/Docs/DocSource.rules.ts` | Collected AST links and ordered callback outputs in persistent chunks. Link diagnostics and twins have independent per-node results, and twin grouping preserves candidate order and the original holder index. The `@see` fold carries consumed positions so equal link text still binds to the next unused source node. Fingerprint tokens come from a generator with a depth-first cursor stack. Retained block/import memoization, the first-capture index, the signature and overload dedupe guards, and namespace/declaration path counters. Those govern subsequent requests by nested synchronous readers and prevent repeated checker work. |
| `packages/tooling/tool/cli/src/commands/Docs/PlanChanges.check.ts` | Yielded prose lines from the existing table-skipping cursor. Found the first steps table lazily and grouped the numbered rows there, including duplicate numbers in encounter order. Folded the old prose multiplicities with optional added findings, followed by removed findings in the existing map iteration order. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityPackage.ts` | Threaded the first location of each name between sorted files using `A.mapAccum`. Projected file-qualified outputs from the same reads and folded counts from declarations in order. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/lines.ts` | Retained the binary search cursor. The line boundaries already use a pure scan. |
| `packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts` | Emitted optional closed proof rules with `A.mapAccum`. Used a persistent chunk for the current rule's command descriptions and flushed the last rule after the scan. Later Effect traversals already return their results or explicitly discard output. |
| `packages/tooling/tool/cli/test/Scratch.test.ts` | Retained the injected question callback recorder, which witnesses prompt timing and order. |
| `scratchpad/experiments/data-table/primitives/DataTableViewOptions.component.tsx` | Grouped adjacent column runs in one pass with `Iterable.groupWith`. Every held column is still its own run. The single optional coverage item is a direct append in render. |
| `scratchpad/experiments/data-table/table/TableAddress.test.ts` | Retained single fixture extensions and the existing ordered fold of column edits. |
| `scratchpad/experiments/ts-morph-probe/TsMorphProbe.ts` | Collected link names in AST order and projected resolution outcomes and counters. Projected export/signature counts from per-declaration reads. Yielded project loads, file readings and failures in the original scan order, retaining only the visited-config set and the outstanding-file map as traversal state. Config discovery still finishes before project loading starts, and a failed read still removes its file from the outstanding set. |

## Focused verification

- The four catalog web reader files passed all 53 tests. An intermediate shared-worktree run
  encountered a CSV dependency failure in `Run.snapshot` before entering the app's note projection. A rerun
  after the parser changed passed. The separate XLSX selection passed 8 tests.
- XLSX foundation read, hostile-input, unreadable-cell and property suites passed 94 tests. The catalog-domain
  stored-value and boundary-default suites passed 35.
- Docs blocks and laws, plan changes and status, identity bypass, mutants and decision outcomes passed 148 tests.
- The scratchpad table-address and data-table suites passed 45 tests. The adjacent-run comparison matched the
  previous fold across 9,841 sequences of up to eight columns. The whole-repository ts-morph probe was outside
  the focused check scope.
- A file-targeted TypeScript diagnostic pass reported zero diagnostics across all eleven edited TypeScript files.
  The pass used the installed ts-morph checker, repository compiler options and the installed standard library.
