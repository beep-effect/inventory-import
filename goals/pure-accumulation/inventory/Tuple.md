---
type: Research
title: Tuple review sites
description: Baseline seed and write locations assigned to the Tuple module reviewer.
---

# Tuple review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/test/Lighthouse.test.ts` |  | 78 A append; 82 A append; 86 A append; 93 A append; 101 A append |
| `apps/inventory/test/server/support/spans.ts` | 23 ended → 27 push |  |
| `apps/model/test/ModelWorker.test.ts` |  | 110 A append; 111 A append |
| `packages/access/web/src/People/AddPerson.form.ts` |  | 103 api.people add; 119 registry set; 124 registry set |
| `packages/catalog/contract/test/CatalogContract.test.ts` |  | 431 HttpApi.make("decideTest") add |
| `packages/catalog/domain/src/Draft/ImportBatchStore.memory.ts` |  | 94 HashSet add; 150 HashMap set; 217 HashMap set; 360 A append; 376 HashMap set; 377 HashMap set; 609 HashMap set; 620 HashMap set |
| `packages/catalog/domain/test/TakeBackPreview.test.ts` |  | 256 Ref set |
| `packages/catalog/web/src/Import/Imports.atoms.ts` |  | 123 registry set; 251 registry set; 270 registry set |
| `packages/catalog/web/test/Import/ImportViewAnswers.test.ts` | 112 writes → 123 push; 113 reads → 134 +=; 166 asked → 187 push; 167 openReads → 176 +=; 168 pastReads → 181 += | 77 registry set; 78 registry set; 82 registry set; 146 registry set; 199 registry set |
| `packages/catalog/web/test/Import/RemoveImportAddress.test.ts` | 28 at → 32 =, 33 = | 67 registry set |
| `packages/client/src/Member.atoms.ts` |  | 102 ctx set |
| `packages/client/test/Model.atoms.test.ts` | 839 seen → 841 push; 1064 constructed → 1073 push; 1065 sent → 1076 push | 98 A append; 100 A append; 274 A append; 447 registry set; 462 registry set; 465 registry set; 484 registry set; 510 registry set; 534 dana.registry set; 538 dana.registry set; 556 registry set; 559 registry set; 582 registry set; 585 registry set; 617 registry set; 621 registry set; 625 registry set; 685 registry set; 708 registry set; 782 registry set; 790 registry set; 820 A append; 856 registry set; 887 A append; 905 A append; 915 registry set; 1002 registry set; 1011 registry set; 1012 registry set; 1129 t.registry set; 1150 t.registry set; 1198 registry set; 1214 registry set; 1236 t.registry set |
| `packages/client/test/Receipts.atoms.test.ts` | 116 received → 120 push; 199 received → 209 push; 221 exactReceived → 224 push; 276 received → 279 push | 127 dana set; 138 dana set; 166 dana set; 197 registry set; 291 registry set; 301 registry set; 313 registry set; 344 page set; 347 page set |
| `packages/foundation/modeling/xlsx/test/unreadable.test.ts` |  | 406 Reflect set |
| `packages/foundation/ui-system/ui/test/ContentWidth.test.ts` | 38 registry → 42 set; 72 registry → 75 set | 28 MutableRef set |
| `packages/infra/src/InventoryLocal.stack.ts` |  | 84 disk set; 84 memory set |
| `packages/review/src/Region/ReviewRegion.rules.ts` |  | 109 MutableHashMap set |
| `packages/tooling/tool/cli/src/commands/Ci/PrePush.task.ts` |  | 251 Ref set |
| `packages/tooling/tool/cli/src/commands/Docs/DocFacets.rules.ts` |  | 97 MutableHashMap set; 101 MutableHashMap set; 105 MutableHashMap set; 305 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/importsCode.ts` | 68 found → 73 push, 83 push, 92 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts` | 407 groups → 414 =; 805 joined → 813 =; 1204 joined → 1208 = | 414 A append; 423 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/loopLawsCode.ts` | 197 found → 213 push | 215 left push |
| `packages/tooling/tool/cli/src/commands/Leftovers/LeftoverSnapshot.schema.ts` |  | 142 A append; 145 A append; 145 A append |
| `packages/tooling/tool/cli/test/DocLoopCommand.test.ts` |  | 298 Ref set; 336 Ref set; 350 Ref set; 358 Ref set; 367 Ref set; 375 Ref set; 383 Ref set |
| `packages/tooling/tool/cli/test/Push.test.ts` |  | 53 A append |
| `scratchpad/experiments/data-table/table/Table.test.ts` | 476 guarded → 480 +=; 477 celled → 485 += |  |
| `scratchpad/experiments/documentation-site/ReferencePage.component.ts` |  | 92 $ set |

## Effect Tuple

Read `packages/effect/src/Tuple.ts` in the local Effect reference at
`0b60d24d116849917a0c10af76f05045e72d5470` and `node_modules/effect/src/Tuple.ts` in the worktree.
The installed package reports 4.2.0. The table gives reference and installed coordinates, respectively.

| API | Reference / installed lines | Types and behavior |
| --- | --- | --- |
| `make` | 48–49 / 48–49 | Const variadic inference preserves the type at each position and returns the mutable rest array. It accepts zero arguments. It creates the entry pairs for the import index and ledger joins in this lane. |
| `get` | 51, 78–81 / 51, 78–131 | `Indices<T>` derives valid positions from partial tuple lengths. `get` returns `T[I]` by index with no runtime guard. Use a checked array accessor or schema at an unchecked input boundary. |
| `pick`, `omit` | 83–99, 126–187 / 133–149, 176–325 | `PickTuple` preserves each requested index's type, including repeated indices. The implementation maps the supplied indices in their order. `OmitTuple` uses `_BuildTuple` to preserve source order and positions that survive. Its implementation builds an index set and filters the source. |
| `appendElement`, `appendElements` | 214–255 / 352–491 | Variadic outputs `[...T, E]` and `[...T1, ...T2]` preserve position types. Both spread the input into a fresh array. Appending on every iteration copies all prefixes and makes a linear build quadratic. |
| `evolve`, `renameIndices` | 257–261, 297–305, 340–356 / 493–497, 533–609, 644–721 | `Evolver<T>` and `Evolved<T, E>` track per-position input and output. `evolve` uses native map and copies positions with no function. `renameIndices` maps each destination to a stringified source index and copies positions without an entry. Output length follows the source. |
| `map`, `mapPick`, `mapOmit` | 395–522 / 760–1070 | `Struct.Lambda` and `Apply<L, T[K]>` describe position-specific result types for one generic transform. Create the lambda with `Struct.lambda`. The runtime passes only the value. The selective forms use an index set and native map. For dynamic collection length or a callback that needs an index, look to Array or Iterable. |
| `makeEquivalence`, `makeOrder` | 556, 588 / 1104, 1136 | Aliases of `Equivalence.Tuple` and `Order.Tuple`. In installed `Equivalence.ts:780–794` comparison checks equal lengths then short-circuits on the first unequal position. `Order.ts:683–695` compares lexicographically over the supplied orders and returns on the first nonzero comparison. The factories assume the comparators cover the tuple shape. |
| `isTupleOf`, `isTupleOfAtLeast` | 590–661 / 1138–1209 | Predicate re-exports narrow to `Types.TupleOf<N, T>` and `Types.TupleOfAtLeast<N, T>`. Installed `Predicate.ts:528,620` compares array length with `===` or `>=`. Element values, holes and schemas need their own checks. |
| `makeCombiner`, `makeReducer` | 691–701, 736–746 / 1239–1249, 1284–1294 | Each position gets a `Combiner<A[K]>` or `Reducer<A[K]>`. Combining allocates a result and walks the left tuple length. Reducer construction collects each position's `initialValue` and reuses the combiner. These combine fixed-width summaries with componentwise laws. Folding with a growing tuple, changing shape across steps or relying on different lengths defeats those assumptions. |

The native map operations keep sparse positions sparse. Spread materializes holes as `undefined`. The `get`,
selection, mapping and append overloads support both data-first and data-last calls. The order of the fields in a
fixed pair is part of its contract. A tuple is still an array at runtime, with no wrapper, runtime tag, or validation.

There is no Tuple combinator for a variable number of AST findings, shard entries or effect results. A typed
`Tuple.make(key, value)` fits inside such a traversal. The outer operation determines order, failure behavior,
key handling and cost. The ledger already uses `Tuple.make` for the two schema alternatives in `LedgerLine`.

## Dispositions

| Assigned file | Outcome |
| --- | --- |
| `Lighthouse.test.ts` | The fake tool and HTTP callbacks record invocations, starts, stderr chunks and request addresses in refs. The assertions read those observations after the command. |
| `spans.ts` | The tracer's span-ending callback records spans over the lifetime of the tracing fixture. |
| `ModelWorker.test.ts` | The request and finalizer callbacks record scope events in refs across worker calls. The statuses traversal already collects with `Effect.forEach`. |
| `AddPerson.form.ts` | The API add sends a request. Registry writes drive the form's request and close state. |
| `CatalogContract.test.ts` | The loops assert contract and codec behavior. `HttpApi.add` composes a test contract. |
| `ImportBatchStore.memory.ts` | `emptyBatches` seeds the service ref. The maps and marks represent persisted projections and write deduplication over service calls. The two reducers extend existing state, using `now.changes` and `now.batches` as their seeds. |
| `TakeBackPreview.test.ts` | The answer callback sets a ref for the early-read assertion in the clock-controlled test. |
| `Imports.atoms.ts` | Registry writes and called helpers manage cached view state, draft cleanup and request results across screens. |
| `ImportViewAnswers.test.ts` | Writes, questions and read counts are recorded by fake service callbacks across requests. Registry writes arrange or drive the test state. |
| `RemoveImportAddress.test.ts` | The fake History API callback updates the shared browser location. The registry write initiates removal. |
| `Member.atoms.ts` | The setter updates the atom for the current member. The wrapped state persists across reads of that member. |
| `Model.atoms.test.ts` | Open, close, sent, seen and constructed values record socket, subscription and client callbacks. The registry mutations drive the tested lifecycle. |
| `Receipts.atoms.test.ts` | Each received array records the arguments of RPC callbacks. The other writes exercise state across members, tabs and pages. |
| `unreadable.test.ts` | `Reflect.set` restores the global compression API in a test finalizer. |
| `ContentWidth.test.ts` | The fake observer drives width changes. The registry writes change the sidebar preference. |
| `InventoryLocal.stack.ts` | The paired disk and memory writes update the infra state store. `devVarsSettings` already traverses sequentially with `Effect.forEach` and constructs the record from pairs. |
| `ReviewRegion.rules.ts` | `tallySpelling` writes through a caller-owned map. Traced the result builder to the two facet traversals in `ReviewRegion.runtime.ts:280–322` at baseline and the fixture at `test/Region/ReservedKeys.test.ts:36–38`. The owning lane needs to migrate those call sites together if it retires the tally writer. First-seen spelling wins a tied count and reserved names stay valid. A hash-trie traversal cannot stand in for insertion order. |
| `PrePush.task.ts` | The ref passes a completed process answer out of a measurement action that can fail afterward. Result traversals use `Effect.forEach` already. The serial discard traversals run checks or write messages. |
| `DocFacets.rules.ts` | `importsOf` now emits ordered entry pairs with `Iterable.flatMap` and builds the same public `MutableHashMap` with `fromIterable`. Defaults precede named or namespace imports. The last duplicate binding wins and the constructor uses the same `set` internally (`MutableHashMap.ts:226–232`). The remaining append tracks the current alias recursion path. Annotation overlay folds are already pure. |
| `importsCode.ts` | `readWrittenImports` uses shared `nodesIn` with an optional import per node, then projects the returned forms. The scanner still handles type imports, re-exports, side-effect imports, TypeScript import-equals and written CommonJS or dynamic specifiers. The shared helper owns stack-safe preorder. |
| `ledger.ts` | `carriedAgainst` folds the same sequence of connected-group merges with `A.reduce`. `joinParts` and `joinedAt` build records once from entries, avoiding repeated prefix copies while retaining a plain object, last-write values and property order. `Result.all` consumes lazy `Iterable.map` one item at a time, so a bad part or misplaced line stops the scan in the original order. Historical joins read own enumerable strings and symbols at each decode, as spread did. The effectful part readers and writes already use serial `Effect.forEach`. `ledgerOnMain` returns on the first present ref and never accumulates. |
| `loopLawsCode.ts` | `literalUnionAliases` yields matches with `A.unfold`. The pending-node stack keeps iterative linear preorder traversal. Declared namespaces prune their entire subtree. The stack handles traversal, and the constructor owns result growth. |
| `LeftoverSnapshot.schema.ts` | `worktreeEntriesOf` splits on the double-NUL stanza separator, then single NUL between fields, and collects only recognized worktree entries. Runs of extra NULs produce empty stanzas or fields that cannot match a key. Order, first field match, bare locks, and unterminated final stanzas keep their prior semantics. The split avoids copying the accumulated stanzas and fields on each iteration. |
| `DocLoopCommand.test.ts` | Refs drive fake Git and GitHub failure scenarios and count calls. The effectful phase loop and pull loop assert behavior and collect no result. |
| `Push.test.ts` | The fake Git adapter records argument lists and uses the prior call count to choose the next reply. |
| `Table.test.ts` | Cell and guard counters observe callbacks invoked by table operations and render reads. |
| `ReferencePage.component.ts` | `$.set` stores the next page model in response to a message. |

The installed implementations behind the choices are `Array.ts:9515–9527` for unfold's single internal output
array, `Iterable.ts:3164` for lazy map, `Result.ts:2759–2787` for stop-on-failure collection, and
`Record.ts:411–413` for native `Object.fromEntries`. The last one treats an own `__proto__` entry as data.

## Checks

Reconciled all 27 assigned files against loop bodies, seeds, updates, callback write sites and delegated helpers.
The CLI's focused Vitest run passed 94 tests in 10 files: `TurboCache`, `DocFacets`, `DocExtract`, `LoopLaws`,
`DocLaws`, `DocBlock`, `LedgerBase`, `LedgerCarry`, `LedgerReads`, and `Leftovers`.
The five changed TypeScript files passed `oxfmt --check`, `oxlint --quiet`, and `git diff --check`.

The CLI source typecheck emitted no diagnostic in this lane after the ledger change was formatted. It exited
with errors in the shared worktree's `Sync.rules.ts`, `Decisions.task.ts`, `Rework.task.ts`, and `shapesCode.ts`.
The package typecheck is pending a combined pass after integration.
