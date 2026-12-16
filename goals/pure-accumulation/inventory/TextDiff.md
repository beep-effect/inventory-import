---
type: Research
title: TextDiff review sites
description: Baseline seed and write locations assigned to the TextDiff module reviewer.
---

# TextDiff review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/test/server/AbandonedUploads.slow.test.ts` |  | 57 DateTime add |
| `apps/inventory/test/server/ConfirmPlanStore.slow.test.ts` |  | 112 DateTime add; 259 DateTime add; 277 DateTime add |
| `apps/inventory/test/server/ModelGateway.test.ts` | 252 lines → 256 push | 92 A append |
| `apps/inventory/test/web/Shell/sessionStoredKeys.test.ts` | 118 read → 121 push; 198 read → 205 push | 151 t.registry set; 325 registry set; 331 registry set; 337 registry set; 339 registry set; 361 t.registry set |
| `apps/inventory/test/web/Telemetry/traceContext.test.ts` | 24 seen → 36 push; 71 requests → 74 push |  |
| `packages/access/web/src/People/PeopleTable.atoms.ts` |  | 37 registry set |
| `packages/catalog/domain/src/internal/memoryUploads.ts` |  | 118 A append; 153 A append; 207 A append; 208 A append |
| `packages/catalog/domain/test/PolicyRetries.story.test.ts` |  | 97 A append |
| `packages/catalog/host/src/internal/importConfirm.ts` |  | 189 db         .update(importDraft) set; 331 db         .update(item) set; 483 db         .update(importBatch) set |
| `packages/catalog/web/src/Upload/Upload.atoms.ts` | 214 chunks → 285 =; 215 acknowledged → 293 push; 718 depth → 721 +=, 726 =, 741 = | 148 registry set; 393 registry set; 394 registry set; 398 registry set; 441 registry set; 478 A append; 514 registry set; 546 registry set; 629 registry set; 700 transfer.items add |
| `packages/catalog/web/test/Review/ReviewStepSkeleton.test.ts` | 58 registry → 59 set |  |
| `packages/drivers/d1/src/internal/sqlText.ts` | 120 out → 128 push, 134 push, 138 push, 141 pop, 142 push, 143 push, 145 pop; 122 quoted → 125 +=, 129 = | 63 A append; 65 A append; 69 A append; 74 A append; 253 A append |
| `packages/foundation/modeling/xlsx/src/internal/formula.ts` | 26 out → 36 +=; 27 at → 37 = |  |
| `packages/foundation/modeling/xlsx/src/internal/ooxml.ts` | 139 parts → 142 pop, 143 push; 177 out → 181 +=; 178 at → 182 = |  |
| `packages/foundation/modeling/xlsx/test/Xlsx.property.test.ts` | 241 spans → 245 push |  |
| `packages/foundation/ui-system/ui/src/TextWidth.browser.ts` |  | 83 MutableHashMap set |
| `packages/tooling/tool/cli/src/Text.schema.ts` |  | 569 R set |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyCeiling.rules.ts` | 138 found → 168 push; 187 reads → 201 push, 209 push, 211 push, 214 push; 188 namespaces → 207 =; 218 dynamic → 223 push |  |
| `packages/tooling/tool/cli/src/commands/Docs/DocExtract.service.ts` | 179 seen → 182 =; 200 seen → 212 = | 182 A append; 212 A append; 233 MutableHashMap set; 297 MutableHashMap set; 351 MutableHashMap set; 354 A append; 496 MutableHashMap set; 502 MutableHashMap set; 512 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/Markdown.rules.ts` | 55 column → 57 +=, 58 +=; 69 depth → 75 +=; 131 blocks → 145 push, 232 push; 132 current → 146 =, 182 push, 227 push, 236 push; 136 fenceIndent → 214 =; 140 indentedAt → 205 =; 141 listAt → 189 =, 201 =, 215 =, 225 =; 143 quoteDepth → 186 =; 267 pieces → 299 push, 304 push; 283 copied → 300 =; 284 at → 290 =, 302 =; 317 open → 323 push, 325 pop; 318 at → 321 +=, 328 +=; 338 breaks → 340 +=; 364 destination → 368 =, 382 =; 371 depth → 377 +=, 378 -=; 457 definitions → 464 push; 458 index → 465 +=; 475 starts → 479 push; 476 numbers → 480 push; 477 next → 481 +=; 485 low → 489 =; 539 taken → 553 push, 585 push, 589 push; 636 headings → 643 push; 639 words → 645 =, 649 push | 280 MutableHashMap set; 326 MutableHashMap set; 341 at +=; 374 at +=; 379 at +=; 547 at +=; 557 at +=; 558 at +=; 563 at +=; 721 HashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/Units.rules.ts` | 89 units → 94 =; 115 touched → 118 push, 123 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/OntologyTerms.check.ts` | 294 found → 297 push | 298 left push; 301 left push |
| `packages/tooling/tool/cli/src/commands/Laws/Scripts.check.ts` |  | 233 A append |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorSync.task.ts` | 260 chosen → 267 push; 261 introduced → 275 push; 746 whole → 747 set, 748 set | 498 A append; 780 A append; 849 A append |
| `packages/tooling/tool/cli/test/Corpus.test.ts` |  | 475 A append |
| `scratchpad/experiments/data-table/primitives/DataTableTotal.component.test.tsx` |  | 45 A append; 48 A append |
| `scratchpad/experiments/data-table/table/RelativeRange.rules.ts` |  | 126 A append |

## Effect TextDiff in 4.2.0

The installed `node_modules/effect/package.json` reports 4.2.0. Its `src/TextDiff.ts` matched
`~/YeeBois/references/effect/effect/packages/effect/src/TextDiff.ts` byte for byte at reference commit
`0b60d24d116849917a0c10af76f05045e72d5470`. Line references below apply to both copies. The public APIs are
marked experimental.

| Source | API and semantics |
| --- | --- |
| Lines 37–74, 90–125, 146–159 | `Edit<A>` is a tagged union of Equal, Delete and Insert runs, each with readonly items. `Hunk` has zero-based before and after starts, counts and tagged lines. `HunkLine.ranges` is an optional array of half-open UTF-16 offsets. `TextDiffError` is a tagged error with a message and `isTextDiffError` guards it. |
| Lines 197–263 | `diff` uses Effect equality and `diffWith` takes a custom equivalence. Both return ordered edit runs with deletion before insertion in a change. Equal runs keep the original items, which matters when equivalence ignores fields. |
| Lines 293–353, 716–728 | `lines` keeps line endings and the original final unterminated line. `codePoints` keeps surrogate pairs together. Combining marks and other grapheme components can fall in separate runs. |
| Lines 383–453, 477–502 | `apply` and `applyText` return `Result`. Array replay checks how many original items are consumed and copies Equal values from the input. Text replay also checks each consumed run against the input at its current offset. `invert` swaps inserted and deleted runs and normalizes their ordering. |
| Lines 533–615, 653–678, 729–750 | `hunks` groups overlapping or touching change contexts, with three lines of context by default. Inline ranges pair changed lines by position when the side counts match, omit the final LF and include a preceding CR in the comparison. `unified` formats line scripts with optional file headers and a marker for missing final newlines. No changes produce empty text. |
| Lines 752–795 and following | String tokens are interned before linear-space Myers matching. Without a cap, unrelated inputs can take quadratic time. Finite `maxEdits` bounds work to O((N + M) × (maxEdits + 1)) and keeps replay valid. A region beyond the cap can lose minimality. |

TextDiff fits a caller that needs ordered edits or a rendered comparison between two already available versions.
The assigned sites produce parsed values, test observations, indexes, import closures or transformed text from one
traversal. Computing their result first and diffing it would add work and discard parser state, typed failures or
domain-specific duplicate handling. The XLSX text changes have known match offsets and the SQL parser has quote and
comment state. Both use their own traversal.

## Dispositions

| Assigned file | Outcome |
| --- | --- |
| `AbandonedUploads.slow.test.ts` | The date addition generates a later instant for a fixture. |
| `ConfirmPlanStore.slow.test.ts` | Date additions establish boundaries and later instants. Iteration declares the same tests for two stores. |
| `ModelGateway.test.ts` | Kept the logger callback's line capture and the fetch binding's `MutableRef` observations. Both are test recorders called by the system under test. |
| `sessionStoredKeys.test.ts` | Both result builders now use `Effect.forEach` with concurrency 1. Registry writes and storage events are test stimuli. |
| `traceContext.test.ts` | Kept the fetch callback's header and request recorders. |
| `PeopleTable.atoms.ts` | The registry write dispatches a removal. |
| `memoryUploads.ts` | The appends belong to atomic `Ref` transactions for the upload, chunk, draft and activity lifecycle. |
| `PolicyRetries.story.test.ts` | The `Ref` append records calls to the saga test double across retries. |
| `importConfirm.ts` | The three writes build and run database updates. |
| `Upload.atoms.ts` | Worker chunks and acknowledgments span asynchronous handlers. The depth and registry writes track drag, account and upload state. The file loop fills a browser `DataTransfer` before dispatch. |
| `ReviewStepSkeleton.test.ts` | The registry write sets the locale fixture. |
| `sqlText.ts` | The character scanner yields reads in order, including doubled quotes and the second character of block-comment terminators. The normalizer yields pieces with one deferred space, including the final-space rule. Quote text, comment state and cursors belong to the lexer. The two existing depth scans and the final index boundary append already use pure transforms. |
| `formula.ts` | `Iterable.reduce` threads the output and last copied offset through the single-use match iterator. Invalid or out-of-range moves leave the original spans available for the next copy. |
| `ooxml.ts` | Reverse `A.mapAccum` cancels relative parent segments in linear time and joins the surviving path in forward order. Absolute targets still take their original direct path. The escape decoder folds over its matches once, preserving the UTF-16 code unit and copied offset. The local-name search still returns at the first colon from the right. |
| `Xlsx.property.test.ts` | Kept the tracer's span callback recorder across codec calls. |
| `TextWidth.browser.ts` | Kept the persistent width cache and browser context and font-family state. |
| `Text.schema.ts` | `A.groupBy` and `R.map` keep each frontmatter key's first non-empty value and the original key order. |
| `AlchemyCeiling.rules.ts` | The preorder walk supplies parents to member extraction and yields dynamic imports in source traversal order. Static reads and namespace entries use collection transforms. They retain static, member and dynamic ordering, last namespace binding, and the old behavior for the inherited `__proto__` setter. The AST worklist is traversal state. Filesystem and TypeScript project writes prepare the semantic checker. |
| `DocExtract.service.ts` | Config walkers yield paths in depth-first order and keep separate cycle detection. FQN collision counts and unresolved diagnostics use grouping. Nested sequential `Effect.reduce` keeps compiler and hashing order, hashes each relative name once and stops on the same failed operation. The compiler's read callback and in-memory-source merge still share the input recorder. The per-extraction TypeScript program cache stays. |
| `Markdown.rules.ts` | Prose blocks, code-mask pieces, bracket pairs and nested links come from iterators. A private linked buffer holds the current prose block and a stack pairs brackets. `A.takeWhileFilter` stops at the first non-definition, `A.mapAccum` computes running line offsets, and headings use successive source slices. Visible physical lines use set membership and an ordered map. The unmatched-code search cache, parser cursors, delimiters, fence/list state and binary search bounds stay. The existing first-definition-wins HashMap fold is already pure. |
| `Units.rules.ts` | `R.fromEntries` collects resolved addresses in graph order. Packet and changed-row projections are combined before the existing dedupe and sort. |
| `OntologyTerms.check.ts` | The generator emits leaves in the original LIFO order while retaining the parser's worklist, its undefined stop and the exclusion of the `types` condition. |
| `Scripts.check.ts` | The manifest rule's append adds one unread diagnostic to previously computed findings. |
| `VendorSync.task.ts` | The sequential closure threads the LIFO worklist and persistent chosen/import collections as Effect values. DFS visitation order, effect failure timing and introduced-import order stay. Test rewrites use `A.mapAccum` because subsequent rules see prior rewrites. The fixed two writes into the final byte buffer stitch the header and source before the file write. Other marked appends combine previously computed collections or add one patch note. |
| `Corpus.test.ts` | The append adds one fixture to the combined fixture lists. |
| `DataTableTotal.component.test.tsx` | `A.mapAccum` threads the hidden-element stack and returns each visible text token. Stack push/pop still follows the markup. |
| `RelativeRange.rules.ts` | The append combines the optional existing filter with one range predicate. |

## Focused verification

- Inventory session storage test, 17 passed. D1 stored-table test, 14 passed. XLSX property test, 18 passed.
  Scratchpad totals component test, 4 passed.
- Seven CLI test files passed with 135 tests: AlchemyCeiling, Corpus, Corpus.property, DocExtract, OntologyTerms,
  TextSchemas and VendorSync. The final AlchemyCeiling run and the slow DocExtract run passed 13 tests together,
  including the real catalog package's input hash and model round trip.
- Deterministic in-memory comparisons against `584960253` matched 10,000 SQL cases and 6,000 Markdown cases.
  The Markdown comparison covered `visibleLines`, `tableLines` and `readBody`.
- An in-memory smoke check verified goal and step attribution, duplicate packet paths, capped TextDiff replay,
  mismatch failure and the unified missing-newline marker.
- The D1 TypeScript project passed. CLI and XLSX project checks reported diagnostics outside the assigned files
  in DocSource, DocLaw and the XLSX container. The assigned diff passed the whitespace check.
