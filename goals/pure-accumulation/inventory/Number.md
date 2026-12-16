---
type: Research
title: Number review sites
description: Baseline seed and write locations assigned to the Number module reviewer.
---

# Number review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/test/Migrate.test.ts` |  | 117 A append |
| `apps/inventory/src/web/Gallery/JobsReview.atoms.ts` |  | 90 A append |
| `apps/taxonomy/src/Tree.component.ts` |  | 53 A append |
| `packages/catalog/contract/test/CatalogOpenApi.test.ts` |  | 29 HttpApi.make("catalog").add(ImportsApi).add(ItemsApi) add; 29 HttpApi.make("catalog").add(ImportsApi) add; 29 HttpApi.make("catalog") add |
| `packages/catalog/contract/test/FileProblem.test.ts` |  | 65 HttpApi.make("uploadTest") add; 230 Ref set |
| `packages/catalog/domain/test/Endpoints.test.ts` |  | 698 Ref set |
| `packages/catalog/domain/test/ImportResultCounts.test.ts` | 189 rows → 197 push |  |
| `packages/catalog/web/src/Review/ReviewConfirm.atoms.ts` |  | 131 registry set; 141 registry set; 293 registry set; 300 registry set |
| `packages/catalog/web/src/Review/ReviewDraft.atoms.ts` |  | 203 registry set; 235 registry set; 251 registry set; 399 registry set; 577 registry set; 578 registry set; 596 registry set; 608 registry set; 685 ctx set; 728 registry set; 767 registry set; 770 registry set; 784 registry set; 791 registry set; 807 registry set; 813 registry set; 815 registry set; 880 ctx set; 882 ctx set; 884 ctx set; 923 ctx set; 941 ctx set |
| `packages/client/src/Optimistic.atoms.ts` |  | 193 A append; 214 registry set; 215 registry set |
| `packages/client/test/Counting.fixture.ts` |  | 185 MutableHashMap set |
| `packages/client/test/Reference.test.ts` | 62 handed → 65 =, 69 push, 73 push | 41 toasted.calls push |
| `packages/foundation/modeling/xlsx/src/internal/sheet.ts` | 156 column → 163 =; 157 i → 158 =, 164 +=, 167 += | 169 k +=; 283 this.valueText.current +=; 284 this.inlineText.current +=; 285 this.formulaText.current +=; 293 this.depth.current +=; 352 MutableList append; 385 MutableList append; 390 column +=; 391 MutableHashSet add; 434 this.rowCount.current +=; 457 this.rowsWithValues.current +=; 458 this.cellsWithValues.current +=; 530 MutableHashMap set; 650 this.held.current +=; 654 MutableList append; 658 MutableHashMap set |
| `packages/ontology/src/Write.rules.ts` |  | 223 MutableHashSet add |
| `packages/review/src/Draft/Counts.rules.ts` | 37 unfixable → 55 +=; 38 blocked → 59 +=; 39 ready → 52 +=; 40 out → 46 +=; 41 stored → 49 +=; 42 applied → 69 += | 64 MutableHashMap set; 65 MutableHashMap set; 85 seen.value add; 86 MutableHashMap set |
| `packages/tooling/tool/agent-record/src/T3Witness.task.ts` |  | 52 MutableList append |
| `packages/tooling/tool/cli/src/commands/Decisions/Confirmation.rules.ts` | 21 findings → 26 push; 22 edges → 60 push |  |
| `packages/tooling/tool/cli/src/commands/Decisions/Supersession.rules.ts` |  | 177 HashSet add; 239 HashMap set; 242 A append |
| `packages/tooling/tool/cli/src/commands/Docs/DocFix.rules.ts` | 169 edits → 187 push; 253 edits → 286 push, 303 push; 254 leftTwins → 279 push; 255 removedTwins → 285 ++ | 41 MutableHashMap set; 135 last += |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoop.task.ts` | 105 batches → 111 push, 118 push; 106 batch → 112 =, 115 push; 107 characters → 113 =, 116 +=; 278 reviewed → 300 push | 96 MutableHashMap set; 292 MutableHashMap set; 314 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Hook/TemporalIdioms.rules.ts` | 221 expressions → 301 push | 229 MutableHashMap set; 246 MutableHashMap set; 263 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/IdiomHook/IdiomHook.task.ts` |  | 186 tried += |
| `packages/tooling/tool/cli/src/commands/Laws/internal/blocksCode.ts` | 467 found → 492 push; 469 starts → 489 push; 472 named → 491 push; 473 declared → 483 +=; 476 left → 481 pop, 502 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/budget.ts` | 210 steps → 225 +=; 211 depth → 240 +=, 250 -=; 212 deepest → 241 =; 213 nesting → 237 +=, 249 -=; 214 nestedMost → 238 =; 215 at → 223 =, 233 =; 353 opened → 389 push, 472 pop; 354 heads → 390 push, 473 pop; 355 chained → 369 =, 374 =, 382 =, 391 push, 476 pop, 478 =; 356 elements → 378 pop, 392 push, 477 pop, 521 push; 357 total → 368 +=, 373 -=, 381 -=; 366 at → 399 +=, 401 +=, 407 +=, 411 +=, 416 +=, 421 +=, 425 +=, 428 +=, 430 +=, 444 =, 451 +=, 454 +=, 461 +=, 495 +=, 496 +=, 501 +=, 511 += | 434 after += |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorCheck.check.ts` |  | 402 A append |
| `packages/tooling/tool/cli/test/Mutants.test.ts` |  | 306 Context add; 327 Ref set |
| `scratchpad/experiments/data-table/primitives/DataTableGroupMenu.component.tsx` |  | 98 A append |
| `scratchpad/experiments/data-table/table/Resolve.ts` |  | 213 A append; 214 A append; 217 A append |

## Number in Effect 4.2.0

Compared the installed `node_modules/effect/src/Number.ts` from `effect@4.2.0` with
`~/YeeBois/references/effect/effect/packages/effect/src/Number.ts` at `0b60d24d11`.
Both expose the same names. Import the module as `Num`. Locations below give the
reference and installed line numbers respectively.

| API | Reference / installed | Fit and semantics |
| --- | --- | --- |
| `sumAll(Iterable<number>): number` | 590 / 1200 | Consumes once, left to right, with seed `0` and constant fold state. Pair with lazy `Iterable.map` to total a numeric field without an intermediate array. Preserves JavaScript addition order, including rounding and propagation of non-finite values. Used for vendor file counts. |
| `multiplyAll(Iterable<number>): number` | 620 / 1230 | Starts at `1` and returns positive zero as soon as it sees either signed zero. Later values stay unread, and a zero overrides an earlier `NaN` or infinity. Suitable when zero annihilates the whole result and early consumption is allowed. |
| `ReducerSum`, `ReducerMultiply` | 808, 832 / 1503, 1527 | `Reducer.Reducer<number>` supplies `initialValue`, a binary `combine`, and `combineAll`. The multiplication reducer's whole-iterable implementation short-circuits on zero while its binary operation is ordinary multiplication. Keep the same association for floating-point arithmetic. |
| `ReducerMax`, `ReducerMin` | 864, 889 / 1559, 1584 | Use IEEE-style `Math.max` / `Math.min` with `-Infinity` / `Infinity` seeds. Empty results are the seeds, and `NaN` propagates. Use an Option where no input means absence. |
| `sum`, `multiply`, `subtract`, `increment`, `decrement` | 92–259 / 92–491 | Binary arithmetic is dual. The bound operand is the right operand in data-last form, which matters for subtraction. Use a fold's own seed when carrying several counters or preserving a nonzero initial value. |
| `Order`, `Equivalence`, comparison helpers, `between`, `clamp`, `min`, `max`, `sign` | 283–566 / 515–1176 | `Order<number>` sorts `NaN` before every other number. `Equivalence<number>` regards `NaN` as equivalent to itself and treats signed zeros as equivalent. `between` includes both endpoints. Binary `min` / `max` follow this order and have different `NaN` behavior from the reducers. |
| `divide`, `divideUnsafe`, `remainder` | 170, 210, 655 / 292, 378, 1265 | `divide` returns `Option<number>`, with absence for either signed zero divisor. `divideUnsafe` throws for that case. `remainder` scales finite decimal operands using integers, preserves the dividend's sign for zero, and yields `NaN` for non-finite operands or a zero divisor. |
| `Number`, `isNumber`, `parse`, `nextPow2`, `round` | 47, 69, 742, 710, 779 / 47, 69, 1400, 1368, 1437 | `Number` aliases the global constructor and `isNumber` narrows the number type, including non-finite numbers. `parse` returns an Option, accepts the explicit `NaN` and infinity spellings and uses JavaScript conversion for other nonblank input. `nextPow2` has a minimum of two for zero and positive finite inputs. Installed `round` always scales by a power of ten and can overflow for extreme precision. The reference returns integer inputs directly for positive integer precision. |

A predicate tally fits `A.countBy`. Review's row outcome counters, applied-fix tally and per-kind map need a
single structured result, so the row traversal uses `A.reduce` with `HashMap.modifyAt`. Scanner offsets,
budget limits and encoding base-26 column letters use arithmetic as part of parser state. A numeric reducer
would change when those paths stop or introduce work in their hot loops.

## File dispositions

| File | Disposition |
| --- | --- |
| `apps/inventory/cli/test/Migrate.test.ts` | `runs` is a command-spawner fixture log shared across invocations. The append happens inside the injected spawner. The plan verification traversal already returns results with `Effect.forEach`. |
| `apps/inventory/src/web/Gallery/JobsReview.atoms.ts` | The append updates the selected review job's state inside an atom action. The empty left-out atom is persistent UI state. |
| `apps/taxonomy/src/Tree.component.ts` | `ancestry` is a recursion path for cycle detection. Children are already mapped, and `branchPath` returns the first match. |
| `packages/catalog/contract/test/CatalogOpenApi.test.ts` | Chained `HttpApi.add` calls declare static endpoints. The path lookup already threads an Option through a fold. |
| `packages/catalog/contract/test/FileProblem.test.ts` | Static API registration and a disposal Ref that the test reads after cleanup. The test loops run assertions or requests. |
| `packages/catalog/domain/test/Endpoints.test.ts` | `alwaysRacing` is test-controlled state for later requests. Existing `Effect.forEach` calls and assertion-only loops have no empty result builder. |
| `packages/catalog/domain/test/ImportResultCounts.test.ts` | `everyRow` uses sequential `Stream.paginate` and `runCollect`. The optional next state wraps the next cursor, so the initial no-cursor request runs and the terminal page is still collected. Page order, duplicates, typed failures and empty page advancement are preserved. |
| `packages/catalog/web/src/Review/ReviewConfirm.atoms.ts` | Registry writes update the pending request and confirmation hold across callbacks. |
| `packages/catalog/web/src/Review/ReviewDraft.atoms.ts` | Registry/context writes update draft events, progress, ownership, finalizers and epoch-guarded async state. The intent loops perform ordered actions. |
| `packages/client/src/Optimistic.atoms.ts` | Pending changes and saved presses span atom lifetimes and refetches. The state reset and ordered application/retraction effects remain at their existing boundaries. |
| `packages/client/test/Counting.fixture.ts` | The injected store writes a shared in-memory projection and reads it through later requests. |
| `packages/client/test/Reference.test.ts` | The toast spy and `handed` are per-test callback logs reset before each test. The defect callback reads earlier entries to choose its return value. |
| `packages/foundation/modeling/xlsx/src/internal/sheet.ts` | The allocation-free `columnOf` parser advances through the letter prefix and validates the remaining digits. Sheet warning, merge, hidden-column, shared-formula, cell, row and format writes span XML callbacks and feed later events or reads. The cell duplicate check exits on its first match. |
| `packages/ontology/src/Write.rules.ts` | The rendering helper now returns text and an optional prefix. `A.mapAccum` carries a persistent prefix set through objects, predicates and subjects. Sequential section validation and rendering, ordering, the `a` abbreviation, duplicate handling and emitted bytes are preserved. Only prefixes used by emitted terms are declared. |
| `packages/review/src/Draft/Counts.rules.ts` | The counters and problem kinds use a structured fold. Applied groups now filter and group fixes, replacing both the local map and the `gathered(...).add` alias writes. A prefix on the internal record keys preserves first appearance for integer-like IDs. The first fix, repeated row IDs, mixed destinations and variant ordering survive. |
| `packages/tooling/tool/agent-record/src/T3Witness.task.ts` | Parent integration owns the page result traversal together with `CodexWitness` and the shared `WitnessPages` helper. Reviewed the assigned collector and left its edit to that integration. |
| `packages/tooling/tool/cli/src/commands/Decisions/Confirmation.rules.ts` | Maps decisions and names to Results. Failures become findings, successes become grouped confirmation edges. Both outputs preserve source and name order. |
| `packages/tooling/tool/cli/src/commands/Decisions/Supersession.rules.ts` | Groups whole claims once and converts to a `HashMap` adjacency index, preserving repeated targets and outgoing order. Avoids copying the full bucket on each edge. The visited HashSet in `reaches` is branch-local traversal state. `inspectMapping` observes the spelling of one YAML field through the parser callback. |
| `packages/tooling/tool/cli/src/commands/Docs/DocFix.rules.ts` | Walks syntax nodes lazily in TypeScript child order. The declaration index preserves the first host per range. Lazy `Result.all` collects tag edits and declaration plans and stops on typed failure. `A.mapAccum` carries the retained block through the twins and emits either a removal or a note. The TypeScript callback's immediate-child buffer and pending stack are traversal machinery. Text rewriting and lead offset advancement use the current source or cursor. |
| `packages/tooling/tool/cli/src/commands/Docs/DocLoop.task.ts` | `Stream.mapAccumEffect` advances each occurrence ordinal with its sequential hash. `A.unfold` cuts batches with the same count and size limits, including a single oversized target. Sequential `Effect.forEach` collects stale candidates and stops at the first refusal. Grouped records keep the first candidate per doc ID and the first occurrence of each code fragment. Fingerprints are requested only after successful candidate collection. |
| `packages/tooling/tool/cli/src/commands/Hook/TemporalIdioms.rules.ts` | Visitor entry/exit manages scope and writes bindings. The binary-expression callback records the live scope object for resolution after the visitor has seen later declarations. Replacing that recorder would require changing the visitor or maintaining another scope traversal. |
| `packages/tooling/tool/cli/src/commands/IdiomHook/IdiomHook.task.ts` | The attempt counter controls bounded lock retries and delay. The keyed result traversal already uses `Effect.forEach`. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/blocksCode.ts` | The DFS iterator retains its pending stack and scope cursor. `A.mapAccum` collects blocks and positions while marking the first named block per scope with a persistent set. Binding records combine entries with last-write wins and without per-entry record spreading. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/budget.ts` | The budget counters are shared between calls to the budget object. The scanner's offsets, nested stacks and joined-chain counts determine what to read next and when to refuse. |
| `packages/tooling/tool/cli/src/commands/Vendor/VendorCheck.check.ts` | Totals `counted` using `Num.sumAll` over a lazy projection. The final append adds a single summary to completed findings. |
| `packages/tooling/tool/cli/test/Mutants.test.ts` | The Context registers the fake command service. The Ref restores fixture state through release. |
| `scratchpad/experiments/data-table/primitives/DataTableGroupMenu.component.tsx` | Appends one selected column key in an event handler. Focus candidates are already composed as a returned array. |
| `scratchpad/experiments/data-table/table/Resolve.ts` | The append extends the current recursive diagnostic path. Each branch returns an Option and the property traversal preserves its first-match exit. |

## Focused checks

- `ImportResultCounts.test.ts` passed 7 tests. The catalog domain test tsconfig emitted no TypeScript diagnostics on the rerun.
- `Review.test.ts` passed 75 tests, including the 5,000-row count and group undo/accept checks. The review source tsconfig still reported diagnostics in `ReviewRegion.runtime.ts` from concurrent work.
- `Generated.test.ts` passed 59 tests, including exact Turtle bytes and write refusals. The ontology source tsconfig passed.
- CLI decisions, choices and decisions property suites passed 82 tests. Block files, doc blocks, doc laws, doc-loop command, doc-loop fixes and vendor check suites passed 111 tests. The four documentation suites passed again after the final DocFix edit. The latest CLI source tsconfig reported diagnostics in `DocSource.rules.ts` and `DocLaw.task.ts` and none in the assigned edits.
- A direct Bun probe against installed Effect passed numeric identity, order, floating-point, `NaN`, zero and short-circuit cases. It also checked first-seen grouping with numeric and prototype-like IDs, and pagination through an empty intermediate page.
