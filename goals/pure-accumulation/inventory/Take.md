---
type: Research
title: Take review sites
description: Baseline seed and write locations assigned to the Take module reviewer.
---

# Take review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/test/Telemetry.test.ts` |  | 30 A append; 41 A append |
| `apps/inventory/src/server/Models.service.ts` |  | 261 forwarded.headers set; 346 Headers set; 913 Headers set |
| `apps/inventory/src/server/RequestTelemetry.service.ts` | 67 open → 72 +=, 80 -= | 161 Context add |
| `apps/inventory/src/server/Telemetry.layer.ts` |  | 321 Ref set; 348 router add; 365 router add |
| `apps/inventory/src/web/Telemetry/Failures.layer.ts` | 114 written → 117 add |  |
| `apps/inventory/src/web/Telemetry/Telemetry.layer.ts` | 28 loggers → 36 = |  |
| `apps/inventory/test/server/RequestTelemetry.test.ts` | 96 exports → 112 push; 100 spans → 122 push | 116 MutableRef set; 319 MutableRef set; 369 MutableRef set |
| `apps/inventory/test/server/Telemetry.slow.test.ts` | 43 attempts → 47 push |  |
| `apps/inventory/test/server/Telemetry.test.ts` | 84 collectorSeen → 101 push, 102 push, 103 push, 231 =, 289 =, 296 =, 334 =, 338 =; 352 sent → 359 push | 126 HttpRouter add; 392 HttpRouter add |
| `apps/inventory/test/web/Telemetry/modelTrace.test.ts` | 50 spans → 54 push | 98 received push |
| `apps/model/test/Telemetry.test.ts` |  | 85 HashMap set |
| `packages/drivers/d1/test/Drizzle.test.ts` |  | 57 MutableHashSet add |
| `packages/foundation/modeling/csv/src/internal/sniff.ts` | 38 widths → 43 push, 49 push, 50 push; 39 at → 44 +=; 70 delta → 72 += |  |
| `packages/foundation/modeling/xlsx/src/internal/numberFormat.ts` | 123 i → 126 +=, 128 +=, 129 +=, 130 +=, 131 +=, 132 +=, 136 =, 138 +=, 139 +=, 143 +=, 146 +=; 160 text → 168 +=, 171 +=, 176 +=, 179 +=; 311 i → 317 +=, 318 +=, 319 +=, 320 =, 325 +=; 388 after → 393 =; 399 tokens → 417 push, 425 push; 400 last → 418 =; 401 i → 405 +=, 411 =, 419 =, 426 =; 475 text → 479 += | 114 i +=; 166 j +=; 172 i +=; 180 i +=; 193 end +=; 240 i +=; 240 groups push; 323 sections +=; 337 end +=; 380 end += |
| `packages/foundation/modeling/xlsx/src/internal/workbookPart.ts` | 146 codes → 153 =; 196 strings → 226 push; 197 depth → 206 +=, 228 -=; 201 text → 211 =, 232 +=; 403 sheets → 428 push; 455 dropped → 459 push, 462 push | 153 HashMap set; 168 MutableHashMap set; 425 MutableHashSet add; 436 MutableHashSet add |
| `packages/review/src/Draft/Standing.rules.ts` | 69 untouched → 85 set | 187 open push; 200 MutableHashMap set; 201 MutableHashMap set; 218 MutableHashMap set; 219 MutableHashMap set; 262 MutableHashMap set; 263 MutableHashMap set; 282 MutableHashMap set; 379 MutableHashMap set; 380 MutableHashSet add; 390 MutableHashSet add |
| `packages/review/src/Grid/GridWidths.rules.ts` | 127 top → 129 push, 141 =; 131 at → 136 =; 132 shortest → 137 =; 133 index → 139 +=; 178 widest → 187 =, 209 =; 241 widest → 280 = |  |
| `packages/review/src/Region/ReviewRegion.component.tsx` |  | 1097 HashSet add |
| `packages/review/test/fixtures/fabrication.ts` | 542 rows → 666 push; 547 position → 547 +=; 587 applied → 653 =, 657 =, 663 =; 676 tally → 683 += |  |
| `packages/tooling/tool/cli/src/Repo.service.ts` | 113 whole → 115 set |  |
| `packages/tooling/tool/cli/src/commands/Docs/Okf.check.ts` |  | 543 A append; 555 A append; 620 A append |
| `packages/tooling/tool/cli/src/commands/Docs/RuleChecks.rules.ts` |  | 62 A append; 63 A append |
| `packages/tooling/tool/cli/src/commands/Laws/Identity.check.ts` | 47 lines → 141 push, 146 push, 165 push, 167 push, 172 push, 181 push, 191 push; 57 changed → 156 +=; 91 sources → 98 push; 92 conflicts → 117 =; 93 edited → 149 push; 158 fresh → 169 push | 117 HashMap set; 200 A append |
| `packages/tooling/tool/cli/src/commands/Laws/ModelInputs.check.ts` | 531 unresolved → 534 = |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/tagsCode.ts` | 368 found → 371 push; 401 links → 404 push; 810 loopHeads → 816 add; 842 known → 861 set; 844 path → 851 push; 946 index → 946 +=; 968 found → 989 push, 1005 push, 1010 push, 1025 push, 1030 push, 1035 push, 1040 push; 970 left → 975 push, 978 pop | 283 env.judged set; 372 left push; 442 env.judged set; 538 env.judged set; 589 env.judged set; 690 pass.assumed add; 693 pass.assumed add; 698 start.declared set; 700 start.declared set; 702 pass.readers add; 775 outer.inside set; 794 MutableHashMap set; 795 MutableHashMap set |
| `packages/tooling/tool/cli/test/Ci.test.ts` |  | 52 A append |
| `scratchpad/experiments/data-table/primitives/DataTableSortMenu.component.tsx` |  | 93 registry set; 170 A append |
| `scratchpad/experiments/data-table/table/Metadata.test.ts` |  | 407 ValueTypes add |

## Effect 4.2.0

The repository installs Effect 4.2.0. A byte comparison of the 49-line reference
`~/YeeBois/references/effect/effect/packages/effect/src/Take.ts` and the worktree's
`node_modules/effect/src/Take.ts` produced an empty diff.

- Line 31 defines `Take<A, E = never, Done = void>` as `NonEmptyReadonlyArray<A> | Exit.Exit<Done, E>`. One value represents one previously obtained pull result. An empty batch cannot represent completion.
- Lines 46–49 define `toPull(take): Pull.Pull<NonEmptyReadonlyArray<A>, E, Done>`, the sole runtime export. A batch succeeds with the original non-empty array. A failure exit propagates the original cause. A successful exit becomes `Cause.done(take.value)`, which carries completion through the pull protocol.
- `Take` fits a producer/consumer boundary that stores one ordered batch, failure or completion for later interpretation. Each assigned traversal already has its input or consumes an existing stream. There is no stored pull boundary to add. Use `Stream.runCollect` for an ordered stream result and `Effect.forEach` or `Effect.filterMapEffect` at concurrency one for independent sequential effects. The 4.2.0 source documents completion-order collection for concurrent `Effect.filterMapEffect`. `A.unfold` collects in step order, `Iterable.unfold` is lazy, and `A.mapAccum` emits one ordered output per input and returns the final state.

## Dispositions

| Assigned file | Disposition |
| --- | --- |
| `apps/inventory/cli/test/Telemetry.test.ts` | Retain `asked` and `ran` callback recorders. Test doubles append each request or tool invocation when it happens. |
| `apps/inventory/src/server/Models.service.ts` | Retain the forwarded request's header mutation and the two explicit header updates. They decorate existing headers on individual requests. |
| `apps/inventory/src/server/RequestTelemetry.service.ts` | Retain `open` as a live gauge paired across acquisition and release. `Context.add` installs the counting tracer in the request scope. |
| `apps/inventory/src/server/Telemetry.layer.ts` | Retain the per-request refusal ref shared with the collector HTTP callback, the collector cooldown timestamp and the route registrations. The route traversal registers routes for their side effects. |
| `apps/inventory/src/web/Telemetry/Failures.layer.ts` | Retain the weak set that deduplicates failure objects across events. |
| `apps/inventory/src/web/Telemetry/Telemetry.layer.ts` | Retain the live list of installed loggers. The logger callback invokes them against each incoming log event. |
| `apps/inventory/test/server/RequestTelemetry.test.ts` | Retain export and span callback recorders and the close flags. The request loop drives the test and the export loop asserts against the captured calls. |
| `apps/inventory/test/server/Telemetry.slow.test.ts` | Retain the HTTP attempt recorder used to assert relay lifecycle. |
| `apps/inventory/test/server/Telemetry.test.ts` | Retain the collector and sender callback recorders, their test resets and the router setup effects. |
| `apps/inventory/test/web/Telemetry/modelTrace.test.ts` | Retain span and model-request recorders written by independent test doubles. |
| `apps/model/test/Telemetry.test.ts` | Retain `RuntimeContext.set`'s binding recorder during layer construction. The resolution step already traverses the resulting entries sequentially and constructs a HashMap from the resolved pairs. |
| `packages/drivers/d1/test/Drizzle.test.ts` | Retain `reads` as a property-access recorder populated by the fake driver. |
| `packages/foundation/modeling/csv/src/internal/sniff.ts` | Replaced width collection with a bounded unfold. It keeps the same parser slice boundaries and preview cap, including the synthetic trailing record. Sequential reductions score adjacent widths and retain the first candidate on an exact tie. The offset and parser state are unfold state. |
| `packages/foundation/modeling/xlsx/src/internal/numberFormat.ts` | Replaced literal-prefix text, digit groups, token collection, reverse minute resolution and rendered text collection. The date-token iterable yields a failure marker at the first unsupported token and `O.all` short-circuits. Quoted runs, format sections and date detection still use scanner cursors and first-hit exits. |
| `packages/foundation/modeling/xlsx/src/internal/workbookPart.ts` | Replaced style-code indexing, shared-string outputs, worksheet outputs and dropped-part outputs. Style ID duplicates still use the last valid declaration. Shared strings keep the SAX state, count, limit flag and original take-while position. Worksheet validation remains sequential, with the name set and count consulted before emitting an accepted worksheet. The consumed-part set is constructed from validated worksheet paths and the metadata paths. Retain `formats` as a lazy style cache. |
| `packages/review/src/Draft/Standing.rules.ts` | Retain `untouched` and the lazy `byId` index as caches. The initial review identified the initial/reverted problem list, the marks and writes assembled across phases, and the `keptOver`/`keeping` query results. Preserve phase order, first keeper wins, duplicate column precedence, sparse cell representation and lazy indexing. |
| `packages/review/src/Grid/GridWidths.rules.ts` | The initial review found that `longest` is a bounded top-40 traversal that keeps slot order and chooses the first shortest value when replacing it. A full sort changes complexity and tie behavior. Status, cell and action maxima are fold candidates, with measurement and callback order preserved. Indices and shortest-slot position are running state. |
| `packages/review/src/Region/ReviewRegion.component.tsx` | Retain the split-group update in the user action callback. It updates existing review state. |
| `packages/review/test/fixtures/fabrication.ts` | Replaced the row builder with indexed iterable mapping and the two counters with a fold. Retain per-family cycling and row-local construction state, including role-specific `applied` selections. |
| `packages/tooling/tool/cli/src/Repo.service.ts` | Replaced the exact-size byte builder with `effect/Bytes.concat`. Its 4.2.0 implementation measures and then copies each chunk into a new Uint8Array, even with zero or one chunk. The subprocess readers and scope retain their original ownership. |
| `packages/tooling/tool/cli/src/commands/Docs/Okf.check.ts` | Replaced repeated appends in the log date walk with `A.mapAccum` and Option collection. Invalid headings leave the last valid day in place. The final single append of a missing-index report combines completed results. |
| `packages/tooling/tool/cli/src/commands/Docs/RuleChecks.rules.ts` | Replaced repeated appends with `A.mapAccum`, carrying fence state while emitting line numbers and code-block flags. |
| `packages/tooling/tool/cli/src/commands/Laws/Identity.check.ts` | Replaced sources, conflicts, fixes, rereads, reports and the count with sequential traversals and value transforms. The workspace stream stops at the first formatter refusal and returns that refusal alone. RepoError remains in the Effect error channel. |
| `packages/tooling/tool/cli/src/commands/Laws/ModelInputs.check.ts` | The initial review identified the `unresolved` wave results. The `seen` set and frontier participate in the breadth-first traversal and need to preserve discovery and read order. The candidate probe returns at the first existing target. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/tagsCode.ts` | The initial review identified the `ownNodes`, `linksUnder` and `placesIn` results. Retain the explicit traversal stacks, the declaration memo and recursion guards, environment cache, binding index and cache backfill path. Preserve the first-pass binding and budget order when constructing the loop-head index. Keep per-node findings in operator, argument, callee, method, key and literal order. |
| `packages/tooling/tool/cli/test/Ci.test.ts` | Retain the output-write recorder. The setup traversal creates fixture files by effect and discards the write results. |
| `scratchpad/experiments/data-table/primitives/DataTableSortMenu.component.tsx` | Retain registry UI state and the append to existing sorting in a user action. |
| `scratchpad/experiments/data-table/table/Metadata.test.ts` | The `ValueTypes.add` call is the singleton API operation under test. |

## Verification

The reference and installed Take sources matched. The implementation review used the installed source for the listed APIs, including the sequential traversal behavior and byte-copy representation. The parent stopped local verification for workstation contention before any checks or tests were launched. The code changes still need formatting, type-checking and focused tests in the hosted lane. The four files identified in this review were subsequently migrated in the [review projections](../history/2026-12-05-facet-widths.md) and [tag and model-input traversals](../history/2026-12-05-tag-traversal.md). Their integrated verification belongs to hosted CI.
