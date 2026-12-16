---
type: Research
title: Graph review sites
description: Baseline seed and write locations assigned to the Graph module reviewer.
---

# Graph review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/I18n/Publish.task.ts` |  | 108 A append |
| `apps/inventory/public/theme-init.js` |  | 14 document.documentElement.classList add |
| `apps/inventory/src/web/Shell/Shell.atoms.ts` |  | 84 input.get set; 98 get set; 106 get set; 197 get set |
| `apps/inventory/test/web/Shell/uploadProgress.test.ts` | 59 chosen → 61 push |  |
| `packages/access/contract/test/AccessOpenApi.test.ts` |  | 22 HttpApi.make("access").add(IdentityApi) add; 22 HttpApi.make("access") add |
| `packages/catalog/domain/src/internal/memoryConfirms.ts` |  | 461 A append |
| `packages/catalog/domain/src/internal/memorySteps.ts` |  | 218 A append; 243 A append; 357 A append; 402 A append; 403 A append; 835 A append |
| `packages/catalog/host/src/internal/importTakeBack.ts` |  | 149 db         .update(importBatch) set; 170 db         .update(importReplaced) set; 197 db         .update(item) set; 253 db         .update(importBatch) set; 291 db         .update(importOutcome) set; 322 db         .update(importOutcome) set; 367 db         .update(importDraft) set |
| `packages/catalog/host/test/StorageLogging.test.ts` | 31 lines → 34 push |  |
| `packages/catalog/web/test/Draft/ConfirmDraft.test.ts` | 57 state → 64 push; 100 gets → 118 push; 101 saves → 125 push; 106 confirms → 133 push | 72 page.said push; 76 page.said push; 141 registry set; 145 registry set; 222 t.registry set; 394 t.registry set; 422 t.registry set |
| `packages/catalog/web/test/Review/Dimensions.form.test.ts` | 104 registry → 105 set; 152 saved → 157 push; 153 registry → 157 set |  |
| `packages/catalog/web/test/Upload/UploadRetries.test.ts` | 106 attempts → 111 ++; 107 ended → 137 push; 108 discards → 127 push | 134 registry set |
| `packages/client/src/SayError.runtime.ts` | 73 refusals → 94 = | 94 A append |
| `packages/client/test/SayError.test.ts` |  | 383 toasted push |
| `packages/foundation/modeling/csv/src/internal/machine.ts` | 351 cells → 527 push; 572 i → 577 +=, 583 = | 430 MutableList append; 443 this.offset.current +=; 444 this.character.current +=; 449 this.offset.current +=; 450 this.line.current +=; 463 MutableList append; 486 this.record.current +=; 534 this.emitted.current +=; 540 MutableList append; 563 this.offset.current +=; 639 this.field.current +=; 660 j +=; 662 this.field.current +=; 684 this.line.current +=; 686 this.offset.current +=; 690 this.line.current +=; 693 this.offset.current +=; 699 j +=; 701 this.field.current +=; 714 this.field.current +=; 737 this.field.current +=; 751 this.spaces.current +=; 770 this.field.current +=; 812 run push |
| `packages/foundation/modeling/xlsx/src/internal/writer.ts` | 62 out → 66 +=, 67 +=, 68 +=, 69 +=, 77 +=, 78 +=, 79 +=, 80 +=, 81 +=; 63 i → 63 +=; 154 formats → 160 push | 155 MutableHashMap set; 161 MutableHashMap set |
| `packages/foundation/ui-system/form/src/Form.rules.ts` |  | 73 R set |
| `packages/review/test/Region/HeldDownload.test.ts` | 33 lines → 35 push, 46 =, 72 =, 129 = |  |
| `packages/review/test/fixtures/cycle.ts` | 10 at → 13 += |  |
| `packages/tooling/tool/agent-record/src/Outcomes.task.ts` | 186 written → 198 ++; 210 written → 211 += |  |
| `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyRepin.task.ts` | 139 fetched → 151 push | 152 waiting push; 484 Ref set |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identitySyntax.ts` | 218 scopes → 263 =; 219 picked → 247 =; 280 visited → 282 = | 230 MutableHashMap set; 246 MutableHashMap set; 247 HashMap set; 253 MutableHashMap set; 261 MutableHashMap set; 263 HashMap set; 282 HashSet add |
| `packages/tooling/tool/cli/src/commands/Laws/internal/literalCaseCode.ts` | 259 all → 264 push | 274 left push; 384 A append; 387 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/ontologyTermsCode.ts` | 430 helpers → 444 =; 431 namespaces → 439 =; 450 constants → 459 =; 521 uses → 563 push, 588 push, 609 push, 622 push; 522 handKeys → 655 push, 664 push, 676 push; 523 imports → 547 push, 601 push; 524 declarations → 700 push; 526 named → 652 push, 672 push; 527 second → 653 push, 673 push; 534 names → 628 push; 537 skipped → 617 push, 681 push, 682 push | 464 everything push; 465 everything push; 686 left push; 687 left push |
| `packages/tooling/tool/cli/src/commands/Leftovers/Leftovers.rules.ts` | 82 steps → 86 += |  |
| `packages/tooling/tool/cli/src/commands/Pr/PrMerge.task.ts` | 85 rounds → 119 +=; 86 waits → 98 += |  |
| `scratchpad/experiments/data-table/DataTable.screen.tsx` |  | 939 MutableHashMap set |
| `scratchpad/experiments/data-table/table/Group.rules.ts` |  | 85 A append; 196 A append; 199 A append |

## Effect Graph

Compared the reference checkout at `0b60d24d11` with the installed `effect` 4.2.0. Both mark the module unstable. Line numbers below point to `packages/effect/src/Graph.ts` in the reference and `node_modules/effect/src/Graph.ts` in the worktree, respectively. The files differ, so the installed column governs this migration.

| Use | Reference line | Installed line | Behavior to preserve |
| --- | --- | --- | --- |
| `NodeIndex`, `EdgeIndex`, `Edge<E>`, `Kind`, `Snapshot<N, E, T>`, `Graph<N, E, T>`, `MutableGraph<N, E, T>` | 50, 71, 85, 103, 151, 176, 225 | 50, 71, 85, 103, 151, 176, 225 | Node and edge identities are graph-local numeric indexes. The directed and undirected aliases retain the graph kind. Payloads can repeat. A snapshot carries indexes, endpoints and payloads. |
| `fromSnapshot`, `toSnapshot`, `directed`, `undirected` | 461, 552, 642, 679 | 461, 552, 642, 679 | Snapshot input requires strictly increasing nonnegative safe indexes and valid endpoints. Constructors can populate a graph inside a scoped mutation callback. |
| `beginMutation`, `endMutation`, `mutate`, `addNode`, `addEdge` | 718, 755, 827, 1741, 2614 | 718, 755, 827, 2501, 3627 | A mutation over an existing graph copies structure and shares payloads. Finalization closes the mutable handle. Invalid endpoints throw `GraphError`. |
| `getNode`, `getEdge`, `mapNodes`, `filterMapNodes`, `filterMapEdges` | 1783, 2964, 2182, 2352, 2412 | 2543, 3977, 3195, 3365, 3425 | Lookups return `Option`. Mapping and filtering here update a mutable handle. Removing a node removes its incident edges. |
| `Walker`, `indices`, `values`, `entries`, `nodes`, `edges` | 7603, 7745, 7769, 7793, 8512, 8566 | 10057, 10199, 10223, 10247, 11311, 11365 | Walkers expose iterable entries and support lazy projections. Node and edge walkers emit indexes and payloads. |
| `dfs`, `bfs`, `topo`, `dfsPostOrder` | 7876, 8054, 8228, 8369 | 10330, 10595, 10858, 11079 | DFS and BFS need explicit starts. They validate start indexes and radius, follow a direction and visit reachable nodes once. Topological traversal requires a directed acyclic graph and can change sibling order. Mutable traversal takes a snapshot at iteration start. |
| `findCycle`, `unweightedDistances`, `stronglyConnectedComponents`, `dijkstra` | 4212, 4840, 5747, 6412 | 5869, 6497, 7662, 8377 | Use these when the output actually asks about cycles, reachability, components or weighted paths. Dijkstra requires nonnegative weights and reports invalid graph inputs with a thrown `GraphError`. |

`Graph` fits dependencies whose identities and edges are already available and whose result is a graph or a graph analysis. The Alchemy dependency walk learns edges only after each fetch and must keep LIFO discovery, one fetch per package, and the first address disagreement where it occurs. Building a graph up front would change when requests and failures occur. The syntax readers follow source-specific order and carry lexical or annotation context for each visit. Installing numeric graph identities and adjacency would add an index and change duplicate or visitation behavior. The process ancestry and alias walks need bounded or guarded searches through existing lookup tables. None of these sites needs to construct a `Graph`.

## Site dispositions

The baseline table above remains the location key. A site can contain both traversal output and state needed to perform the traversal.

| Source | Disposition |
| --- | --- |
| `Publish.task.ts` | The `published` ref journals successful writes for rollback after an interrupted or failed publication. Publication and validation already use ordered `Effect.forEach`. |
| `theme-init.js` | Class-list and language writes act on the document. The language loop returns the first supported preference. |
| `Shell.atoms.ts` | Registry writes manage confirmation and session refresh across callbacks. |
| `uploadProgress.test.ts` | `chosen` records mock render callbacks across prerendering. The test uses the first captured handler. |
| `AccessOpenApi.test.ts` | `HttpApi.add` composes two declared endpoints with the fixture API. |
| `memoryConfirms.ts` | Activity append extends the persisted catalog snapshot. The separate effectful result already uses `Effect.forEach`. |
| `memorySteps.ts` | Appends and reductions start from stored items, replacements, changes, confirms or activity. The restore passes thread the persisted snapshot. |
| `importTakeBack.ts` | The `set` calls populate database update statements in the take-back transaction. |
| `StorageLogging.test.ts` | `lines` captures logger callbacks while the effect runs. |
| `ConfirmDraft.test.ts` | Navigation and toast arrays record callbacks. Request arrays expose deferred requests and their lifetimes to the test. Registry writes drive the fixture. |
| `Dimensions.form.test.ts` | The registry drives UI state. `saved` captures submit completion callbacks. |
| `UploadRetries.test.ts` | Per-stage counts feed the retry mock. End and discard arrays record callbacks and service calls. |
| `SayError.runtime.ts` | The refusal array is a registry extended by other packages over the module's lifetime. |
| `SayError.test.ts` | `toasted` captures calls to the toast test double. |
| CSV `machine.ts` | `A.separate` collects ordered emissions after each transition into the two output arrays. The small emission buffer bridges parser methods to the iterator and drains at each transition. Cells, field chunks, cursor advances and limits remain parser state. Ragged padding uses `A.makeBy` only for a positive width difference. |
| XLSX `writer.ts` | Escape one UTF-16 unit at a time with `Iterable.makeBy` and fold directly into text. Empty text bypasses the nonempty constructor. A lazy sheet/row traversal and `A.filterMap` collect the first nonzero format for each ID. The seen set tracks admission and the style lookup uses the resulting order. |
| `Form.rules.ts` | `boxPath` and `problemsOf` already use pure reductions. Path rendering depends on the previous text and field refusals keep the first value per key. |
| `HeldDownload.test.ts` | The logger captures warning/error callbacks. The test resets its recorder between scenarios. |
| `cycle.ts` | The index is a cursor for early return. The invalid remainder falls back to the first fixture member. |
| `Outcomes.task.ts` | Two sequential `Effect.reduce` folds sum acknowledged new outcomes. The inner fold threads the previous commit and advances it only after the write succeeds. Inputs are already materialized arrays, so `Effect.reduce` does not eagerly consume a new iterator ahead of I/O. |
| `AlchemyRepin.task.ts` | `Stream.unfold` emits each fetched package in LIFO discovery order, and `Stream.runCollect` returns the array. The worklist and address cache support traversal. The install ref is rollback state. |
| `identitySyntax.ts` | An iterative walk emits scope and destructuring entries to one `Iterable.reduce` into persistent maps. Mutable frame contents support seeing declarations later in the same scope. The visited set prevents alias cycles during lookup. |
| `literalCaseCode.ts` | The held-node walker yields in the old LIFO order and filters without a separate complete node array. A `HashSet` threads used marks through `A.mapAccum`. The flattened findings keep source order and the same one-use rule. |
| `ontologyTermsCode.ts` | Record constructors index import bindings and constants in their original order, with the last own binding winning. The generator emits each import, use, key and name in visit order. `A.partition` separates reads from other findings per declaration. The LIFO worklists and annotation-start indexes carry traversal state. |
| `Leftovers.rules.ts` | The steps counter bounds a parent lookup through a possibly cyclic process table. Numeric and byte totals already use reducers. |
| `PrMerge.task.ts` | Round and wait counts bound retries and control when the command stops. |
| `DataTable.screen.tsx` | The draw cache memoizes React elements by visible line for subsequent draw requests. |
| `Group.rules.ts` | Group keys extend their parent path. The bucket result already uses a pure reduction. It keeps first-match custom equality on value and unit, including the special absent-value rule, and keeps row order. |

## Focused proof

- Installed Graph 4.2.0 runtime assertions passed for duplicate payloads with distinct indexes, empty DFS without a start, BFS from a specified start, snapshot round-trip, invalid start rejection, and mutation finalization.
- CSV passed 64 tests across behavior, property, and hostile-input suites. These cover ragged padding, quote diagnostics, mixed terminators, held CR/LF across chunks, chunk invariance, end-of-input flushing, and parser caps.
- XLSX passed 77 tests across read, round-trip property, and hostile-input suites. Round trips include literal Excel escapes, lone and paired surrogates, and formatted workbooks.
- The outcome sweep passed its focused test. The CLI passed 169 tests across the identity, literal-case, ontology-terms, and Alchemy selections. The CLI run used the worktree's formatter on `PATH` so temporary fixture repositories could resolve it.
- An in-memory comparison of the old and new `fetchAll` bodies with fake registry and fetch services matched both results and request traces in four cases. These covered LIFO discovery and a shared dependency, conflicting addresses, typed fetch failure with a pending sibling, and a cycle back to an already discovered package.
- CSV and agent-record package type checks passed. XLSX and the repository CLI reported diagnostics in files outside this assignment at the final type-check snapshot. The compiler reported no diagnostics in the seven changed source files. Formatting and whitespace checks were limited to the assigned source changes.
