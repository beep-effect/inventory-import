---
type: Research
title: Filter review sites
description: Baseline seed and write locations assigned to the Filter module reviewer.
---

# Filter review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/taxonomy/src/Explorer.component.ts` |  | 70 $ set; 104 A append |
| `packages/access/web/test/People/AddPerson.form.test.ts` | 196 handed → 205 push; 329 sent → 354 push; 330 routes → 342 push; 333 refreshed → 345 push; 370 focused → 376 push | 310 registry set; 362 registry set |
| `packages/catalog/contract/src/Catalog.contract.ts` |  | 72 HttpApiGroup.make("imports") add; 449 HttpApiGroup.make("items") add; 506 HttpApiGroup.make("assistant") add |
| `packages/catalog/domain/src/Catalog.memory.ts` |  | 404 A append; 405 A append; 525 A append; 590 A append; 608 A append; 629 A append |
| `packages/catalog/domain/src/Reading/SheetLayout.rules.ts` | 316 notes → 353 push, 363 push, 373 push, 397 push, 526 push, 541 push, 551 push, 561 push, 571 push, 581 push, 591 push, 600 push, 609 push, 619 push, 628 push, 638 push, 648 push, 659 push, 676 push; 327 seen → 346 =; 328 duplicates → 344 push; 329 unnamed → 340 push; 330 spaced → 342 push; 408 rows → 515 push; 409 blankInside → 465 push; 410 pendingBlank → 437 push, 466 =; 411 short → 478 push; 412 withExtra → 479 push; 413 totals → 483 push; 414 hiddenRows → 480 push; 415 spacedCells → 514 push; 416 formulaColumns → 493 push; 417 formulaCount → 492 ++; 418 noResult → 491 push; 419 errors → 496 push; 420 errorRows → 497 push; 421 dateColumns → 500 push; 422 dateExample → 502 =; 423 zeroCells → 506 push; 424 zeroRows → 507 push; 425 longCells → 510 push; 426 longRows → 511 push; 472 extra → 475 push | 800 notes push |
| `packages/catalog/host/test/Confirm.slow.test.ts` | 171 commits → 175 push |  |
| `packages/catalog/web/test/Import/ImportPage.test.ts` | 81 server → 91 = | 277 t.registry set; 280 t.registry set |
| `packages/catalog/web/test/xlsxCorpus.ts` | 74 out → 77 set; 75 at → 78 += |  |
| `packages/client/src/Api.runtime.ts` | 291 heldByQueries → 346 push, 689 push | 170 pressed.registry set; 371 MutableHashMap set; 487 get.registry set; 521 registry set; 557 registry set; 583 registry set; 648 MutableHashMap set; 676 MutableHashMap set; 727 HashMap set; 729 ctx set |
| `packages/client/test/SayError.runtime.test.ts` | 58 logged → 59 push |  |
| `packages/foundation/modeling/xlsx/src/internal/serial.ts` |  | 79 seconds +=; 82 days +=; 132 second +=; 135 minute +=; 139 hour += |
| `packages/foundation/primitive/observability/test/Logging.test.ts` | 79 ended → 83 push |  |
| `packages/review/src/Draft/Act.rules.ts` |  | 144 HashMap set; 260 MutableHashMap set; 371 d set; 399 d set; 421 d set; 429 d set; 441 d set; 458 d set; 472 d set |
| `packages/review/test/Region/FacetFilter.test.ts` | 64 picks → 65 push |  |
| `packages/review/test/SavedProgress/SavedProgress.test.ts` | 73 state → 78 +=, 82 +=, 84 =, 87 +=; 422 i → 422 ++; 489 records → 515 =; 490 opening → 551 push, 566 shift; 491 transactions → 528 push, 569 shift; 493 modes → 502 push; 635 warnings → 639 push; 732 registry → 737 set | 110 MutableHashSet add; 111 MutableHashSet add; 207 first set; 217 next set; 261 here set; 307 first set; 327 here set; 347 first set |
| `packages/review/test/fixtures/jobs.ts` | 224 comma → 247 +=; 225 stranger → 279 += |  |
| `packages/tooling/tool/agent-record/src/Redaction.service.ts` |  | 85 HashMap set; 147 A append; 229 HashMap set |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoopPublication.task.ts` |  | 362 A append |
| `packages/tooling/tool/cli/src/commands/Docs/Rework.task.ts` | 40 dates → 44 =; 50 successors → 56 =; 91 counts → 110 =; 131 rows → 141 push |  |
| `packages/tooling/tool/cli/src/commands/Hook/FilterIdioms.rules.ts` | 154 hints → 162 push, 165 push, 171 push |  |
| `packages/tooling/tool/cli/src/commands/Patches/PatchesProve.task.ts` |  | 281 A append; 421 A append |
| `packages/tooling/tool/cli/test/PrMerge.test.ts` |  | 155 A append; 166 A append; 182 A append |
| `packages/tooling/tool/cli/test/Vocabulary.test.ts` | 25 calls → 27 push |  |
| `scratchpad/experiments/data-table/core/Filter/Filter.behavior.ts` |  | 326 A append; 355 A append |
| `scratchpad/experiments/data-table/primitives/DataTableFilterMenu.component.tsx` |  | 103 registry set |
| `scratchpad/experiments/data-table/primitives/FilterMenu.atoms.ts` |  | 29 ctx set; 30 ctx set |
| `scratchpad/experiments/data-table/table/TableView.rules.ts` |  | 159 A append; 189 A append; 561 A append; 590 A append; 631 A append |

## Effect 4.2.0

Compared the installed `node_modules/effect/src/Filter.ts` (package version `4.2.0`) with the local
`~/YeeBois/references/effect/effect/packages/effect/src/Filter.ts` at
`0b60d24d116849917a0c10af76f05045e72d5470`. The reference has shorter overload documentation.
The signatures and implementation behavior below agree across the two sources. Coordinates are reference, then installed.

| API | Source lines | Behavior and fit |
| --- | --- | --- |
| `Filter<Input, Pass = Input, Fail = Input>`, `FilterEffect<Input, Pass, Fail, E = never, R = never>` | 46, 88 in both | A unary input function returning `Result<Pass, Fail>`, or `Effect<Result<Pass, Fail>, E, R>`. The Result's rejection can be skipped or retained by a consumer. The Effect's error and environment remain separate. |
| `make`, `makeEffect` | 130, 163 in both | Identity constructors that infer both branches. Useful at an extraction boundary. A Result-returning callback can also be passed directly to a collector. |
| `map`, `mapFail`, `try` | 193, 213, 225 / 193, 262, 287–298 | Transform the selected value or the rejection independently. `try` turns a synchronous exception into rejection with the original input. Keep typed errors and diagnostics when the caller uses them. |
| `fromPredicate`, `fromPredicateOption`, `toPredicate` | 276, 290, 310 / 338, 414, 434 | Predicate or refinement passes the original input. The Option adapter extracts the Some value and rejects with the original input on None. The predicate adapter answers only whether the filter succeeded. Use an indexed Result callback where the index contributes to the output. |
| `string`, `number`, `boolean`, `bigint`, `symbol`, `date`, `has`, `instanceOf`, `tagged`, `reason` | 331–589 / 455–790 | Ready-made checks and tagged extraction. `has` calls the input's collection method. `tagged` checks the discriminator and returns the member. `reason` extracts the nested tagged reason and rejects with the original input. These checks do not replace domain schema validation. |
| `equalsStrict`, `equals` | 355, 613 / 479, 823 | The former uses `===`; the latter uses Effect's `Equal.equals`. Both pass with the target value and reject with the input. Preserve the equality a site used, particularly for keyed or structurally equal objects. |
| `or`, `zipWith`, `zip`, `andLeft`, `andRight` | 624–791 / 834–1155 | `or` is left-biased and retries the original input with the right filter only on rejection. Its right-hand failure wins. The data-first overload preserves both pass types; the curried overload constrains the left pass type to the right's. Zip and both AND variants give the same original input to both, stop on the first rejection and keep the combined value or selected side. |
| `compose`, `composePassthrough`, `toOption`, `toResult` | 813–911 / 1178–1333 | Composition sends the selected value forward. `compose` preserves either rejection; `composePassthrough` replaces it with the original input. The result adapter preserves both branches and the option adapter drops the rejection. |

`Array.filterMap` (installed `Array.ts:8272`) visits in input order and passes the input index. It collects
successes and discards rejections. The lazy `Iterable.filterMap` (installed `Iterable.ts:3483`) has the same
selection semantics for each traversal, so consume it once over a one-shot input. `Array.separate` (installed
`Array.ts:8642`) collects both Result branches. `Match.whenFilter` (installed `Match.ts:1026`) passes the
extracted value to the matching handler and keeps the original input for subsequent cases after rejection.

`Effect.filterMap` and `Effect.filterMapEffect` (installed `Effect.ts:10516,10586` and
`internal/effect.ts:5518,5545`) call unary filters. The effectful form discards Result failures while propagating
Effect failures. Set `concurrency: 1` for the sequential Git and patch traversals here. Concurrent successes
append in completion order. These combinators cannot express a previous-heading dependency, per-key counting, or
repeated release of pinned columns without supplying the traversal state separately.

## Site dispositions

| File | Disposition and preserved behavior |
| --- | --- |
| `apps/taxonomy/src/Explorer.component.ts` | Component transition and append to existing open branches. |
| `packages/access/web/test/People/AddPerson.form.test.ts` | `handed`, `sent`, `routes`, `refreshed`, and `focused` are submission, route, refresh, and focus callback receipts. Registry writes drive the component under test. |
| `packages/catalog/contract/src/Catalog.contract.ts` | The three `add` sites compose endpoint declarations. |
| `packages/catalog/domain/src/Catalog.memory.ts` | `made` selects suggestions for the open draft and keeps the first proposal per location. Migrated to filtering and ordered deduplication. The existing stored suggestions, audit writes, and activity appends are atomic Ref state transitions. |
| `packages/catalog/domain/src/Reading/SheetLayout.rules.ts` | `seen` became a first-header index. `duplicates`, `unnamed` and `spaced` derive from described headers, preserving casing, positions, first-occurrence references, and the prior treatment of `__proto__`. The data prefix ends at the first qualifying text row immediately after a blank. `pendingBlank` is replaced by this boundary and the last filled row before it. `blankInside`, `rows`, `short`, `withExtra`, `totals`, `hiddenRows`, `spacedCells` and per-row `extra` derive from the prefix and its padded rows. Formula columns/count/missing refs, error cells/distinct row numbers, date columns/first displayed example, and leading-zero/long-number cells and row numbers derive from row-major selections. The latter two retain repeated row numbers. Notes are yielded in the previous order. Workbook notices follow input and sheet-reader notes and precede layout notes. |
| `packages/catalog/host/test/Confirm.slow.test.ts` | `commits` records spans created by the custom tracer callback. |
| `packages/catalog/web/test/Import/ImportPage.test.ts` | The server handle and registry writes drive the test lifecycle. |
| `packages/catalog/web/test/xlsxCorpus.ts` | `Bytes.concat` replaces the exact-size byte buffer and offset loop. It allocates one destination and copies each chunk at its cumulative offset. |
| `packages/client/src/Api.runtime.ts` | `heldByQueries`, member lookups, registry writes, holds and invalidation manage subscriptions, caching and sign-out across calls. |
| `packages/client/test/SayError.runtime.test.ts` | `logged` is the failure-reporter callback receipt. |
| `packages/foundation/modeling/xlsx/src/internal/serial.ts` | Coordinate hits are date and time arithmetic. |
| `packages/foundation/primitive/observability/test/Logging.test.ts` | `ended` captures tracer callback observations. |
| `packages/review/src/Draft/Act.rules.ts` | Followed `d.set` and `d.accept` to the local `next` sink. Each action returns eligible writes, using lazy indexed collection operations where it traverses rows. A Map built from those writes preserves last-write value and first-write position, for notice counts and undo focus. The undo swap already transforms an existing persistent HashMap with its scoped mutation API. |
| `packages/review/test/Region/FacetFilter.test.ts` | `picks` records the injected picker callback. |
| `packages/review/test/SavedProgress/SavedProgress.test.ts` | Fold generated edits and the requested number of undos, including zero, then apply the optional redo. Browser storage state, timer collections, database records, open and transaction queues, recorded modes and warnings, and atom registries model browser and runtime behavior or record their callbacks. |
| `packages/review/test/fixtures/jobs.ts` | Fold questions with a sparse persistent map of replacements and the two counters. Repeated edits read the latest job. Invalid locations consume neither counter. Output still follows original job and line order. |
| `packages/tooling/tool/agent-record/src/Redaction.service.ts` | Entropy counts and counts by redaction pass already use persistent HashMap folds. Replacement already folds offsets and text. The variable reader already returns sequential child traversal results plus its optional local entry. |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoopPublication.task.ts` | The append adds a single planned ledger entry to the receipt. The loops validate, apply or verify worktree operations. |
| `packages/tooling/tool/cli/src/commands/Docs/Rework.task.ts` | Extract date entries and successor pairs. A qualifying successor is indexed by the previous history entry even when that previous commit is outside the window. Fold Git blame sequentially with persistent counts and a Chunk of first-seen keys. Produce the same ordered record without holding all blamed lines. Sequential `Effect.filterMapEffect` keeps rewrite rows, skips planned later steps, and propagates typed Git/decode failures. |
| `packages/tooling/tool/cli/src/commands/Hook/FilterIdioms.rules.ts` | Folded the visitor's three hint writers into a lazy pre-order syntax walk, one Result per matching node, and ordered deduplication. Oxc's visitor keys keep child order, including type arguments. Iterator frames track traversal progress. |
| `packages/tooling/tool/cli/src/commands/Patches/PatchesProve.task.ts` | `withoutSome` collects refused patches with sequential `Effect.filterMapEffect`. Omitted patches never run Git. A nonzero exit is kept, a zero exit is dropped, and typed errors still stop traversal. The final proof status is a single append to established findings. |
| `packages/tooling/tool/cli/test/PrMerge.test.ts` | The Ref appends are injected GitHub callback receipts for merges, enqueues and checks. |
| `packages/tooling/tool/cli/test/Vocabulary.test.ts` | `calls` records the injected process runner's arguments. |
| `scratchpad/experiments/data-table/core/Filter/Filter.behavior.ts` | AND and OR append to existing non-empty expression operands. They represent domain filter trees. |
| `scratchpad/experiments/data-table/primitives/DataTableFilterMenu.component.tsx` | Registry writes set menu lifecycle state. |
| `scratchpad/experiments/data-table/primitives/FilterMenu.atoms.ts` | Atom context writes update the menu/query lifecycle. |
| `scratchpad/experiments/data-table/table/TableView.rules.ts` | `heldInRoom` unfolds one release at a time, stops at the first fitting view or when no eligible pin remains, and collects the names in release order without copying an accumulating array. Other appends are single updates to grouping, visibility or pin placement. |

## Focused verification

Commands ran from the package directories with one Vitest worker.

| Scope | Result |
| --- | --- |
| Catalog domain fast project, `SheetLayout.test.ts`, `ImportResultCounts.test.ts`, `Suggest.test.ts` | 23 passed. |
| Catalog web, `test/Reading` and `ImportPage.test.ts` | 112 passed on the final run, including generated XLSX byte fixtures and reader parity. |
| Review, `SavedProgress.test.ts`, `ReviewDecision.property.test.ts`, `FacetFilter.test.ts`, `Review.test.ts` | 190 passed across two runs, including the storage and undo property and review actions. |
| CLI, `Patches.test.ts`, `IdiomRules.test.ts`, `Rework.test.ts` | 49 passed on the final run. The Rework scenario checks the 30-day boundary and excludes a later planned step. Patch proof covers deliberately failing applications and omitted patches. |
| Scratchpad, the three `TableView*.test.ts` files | 45 passed. |
| Agent record, `Redaction.test.ts` | 4 passed for the existing folds. |
| CLI startup | `bun run beep --help` exited successfully. The migration uses the pinned `effect/Chunk` for ordered commit keys. |
| Changed TypeScript | Scoped Oxlint type checking reported zero errors and class-spread warnings. Scoped `git diff --check` passed. |

The broader web reader and CLI test selections initially crossed failures in files under concurrent edits.
Both selections passed on rerun in the shared worktree.
