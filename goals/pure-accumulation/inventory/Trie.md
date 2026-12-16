---
type: Research
title: Trie review sites
description: Baseline seed and write locations assigned to the Trie module reviewer.
---

# Trie review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/src/server/Model.route.ts` |  | 153 router add; 154 router add |
| `apps/inventory/test/server/ConfirmRefusedAfterModel.slow.test.ts` |  | 49 MutableRef set; 50 MutableRef set; 67 MutableRef set; 161 MutableRef set; 230 MutableRef set; 234 MutableRef set |
| `apps/inventory/test/server/Crashes.test.ts` | 38 written → 44 push |  |
| `apps/inventory/test/server/FailedWrites.slow.test.ts` |  | 96 MutableRef set; 98 MutableRef set; 99 MutableRef set; 117 A append; 136 MutableRef set; 168 MutableRef set; 169 MutableRef set |
| `apps/inventory/test/server/ModelRoute.test.ts` |  | 133 MutableRef set; 134 MutableRef set; 267 MutableRef set; 271 MutableRef set |
| `packages/access/contract/src/Access.contract.ts` |  | 43 HttpApiGroup.make("identity") add; 93 HttpApiGroup.make("people") add; 156 HttpApiGroup.make("activity") add |
| `packages/access/web/src/Session/Language.atoms.ts` |  | 37 get set |
| `packages/catalog/domain/test/ReopenRemove.api.test.ts` |  | 87 HashMap set |
| `packages/catalog/host/src/internal/pieces.ts` | 71 pieces → 77 push, 84 push; 72 current → 78 =, 82 push | 81 weight += |
| `packages/catalog/host/test/UploadTiming.slow.test.ts` |  | 55 Context add; 86 MutableRef set |
| `packages/catalog/web/test/Upload/FileOverPage.test.ts` | 49 transfer → 50 append |  |
| `packages/catalog/web/test/Upload/UploadOwner.test.ts` | 72 readers → 86 push; 159 sent → 171 push, 183 push, 188 push; 162 discarded → 189 push; 165 named → 172 push; 215 ended → 221 push; 285 observed → 288 push | 91 this.terminations.current +=; 119 browser.lines push; 123 browser.said push; 125 browser.said push; 126 browser.described push; 137 browser.asked push; 218 registry set; 408 t.registry set; 652 t.registry set; 653 t.registry set; 656 t.registry set; 677 t.registry set; 707 t.registry set |
| `packages/drivers/openrouter/test/OpenRouter.test.ts` |  | 697 MutableRef set |
| `packages/foundation/modeling/xlsx/test/Xlsx.read.test.ts` | 920 spans → 924 push; 950 seen → 954 push |  |
| `packages/foundation/primitive/observability/test/Span.test.ts` | 33 ended → 37 push; 155 ended → 159 push; 186 ended → 190 push |  |
| `packages/foundation/ui-system/ui/src/Route.browser.ts` | 20 followers → 24 =, 26 = |  |
| `packages/foundation/ui-system/ui/test/Route.test.ts` | 57 said → 59 push, 61 push |  |
| `packages/review/src/Region/ReviewRegion.runtime.ts` |  | 305 MutableHashSet add; 307 MutableHashMap set; 314 MutableHashMap set; 398 HashSet add; 500 A append; 501 registry set; 501 R set; 553 registry set; 555 registry set; 559 registry set; 608 registry set; 624 registry set |
| `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts` |  | 367 A append; 392 A append; 437 A append; 438 A append |
| `packages/tooling/tool/cli/src/commands/Laws/Switch.check.ts` | 44 found → 57 push |  |
| `packages/tooling/tool/cli/src/commands/Laws/internal/commentsCode.ts` |  | 104 A append; 396 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/effectImportsCode.ts` | 152 dynamic → 163 =; 350 written → 360 =; 389 shadowed → 399 =; 390 references → 400 = | 163 A append; 321 A append; 324 A append; 360 A append; 399 A append; 400 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityChains.ts` |  | 151 A append; 392 A append; 428 A append |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityCode.ts` | 180 reachable → 216 =; 252 declarationNames → 318 =; 253 annotationRecords → 255 =; 257 identifierRecords → 1027 =; 258 idPositions → 327 push; 259 sharedWireNames → 725 push; 319 findings → 335 push, 353 push, 434 push, 455 push; 988 found → 999 push, 1010 push, 1020 push, 1034 push, 1047 push, 1061 push, 1065 push, 1086 push, 1107 push, 1125 push, 1141 push, 1155 push, 1167 push, 1206 push, 1221 push, 1245 push, 1261 push; 1423 twice → 1427 push | 188 HashSet add; 216 HashMap set; 255 HashSet add; 318 HashMap set; 751 A append; 970 A append; 1027 HashMap set; 1302 own push; 1330 own push; 1410 loose push; 1436 HashMap set |
| `packages/tooling/tool/cli/test/CreatePackageCommand.test.ts` |  | 96 A append |
| `packages/tooling/tool/cli/test/support/hookIO.ts` |  | 36 Ref set; 37 Ref set; 38 Ref set; 50 A append; 56 Context add; 57 Context add |
| `scratchpad/experiments/data-table/primitives/RowWindow.runtime.ts` |  | 79 registry set; 85 registry set |
| `scratchpad/experiments/data-table/table/RowWindow.rules.ts` | 79 low → 83 = |  |

## Effect Trie in 4.2.0

The repository catalog and the installed `effect/package.json` both read 4.2.0. The reference checkout is
`~/YeeBois/references/effect/effect` at `0b60d24d11`. Its `packages/effect/src/internal/trie.ts` is byte-for-byte
identical to the installed implementation. The public `src/Trie.ts` declarations also match after removing
comments and whitespace. The installed file repeats documentation on the dual overloads, which shifts its lines.

| API | Reference `src/Trie.ts` | Installed `src/Trie.ts` | Behavior |
| --- | --- | --- | --- |
| `Trie<Value>`, `empty`, `fromIterable`, `make` | 62–135 | 62–135 | Invariant in `Value`. Iterable of `[string, Value]`, with Effect equality, piping and inspection. The constructors accept read-only input pairs. An entry repeated in the input keeps its last value. |
| `insert`, `remove`, `modify`, `insertMany`, `removeMany` | 160, 586, 782–837 | 160, 1048, 1580–end | Persistent updates copy the visited path. `modify` only updates an existing key. Bulk operations consume their input once and apply edits in input order. The public `insertMany` signature expects mutable pairs, unlike `fromIterable`. |
| `keys`, `values`, `entries`, `toEntries` | 190–268 | 240–318 | A fresh iterator per call for the first three, an eager array for the last. Traversal is in UTF-16 code-unit order, with a key before its longer continuations. |
| `keysWithPrefix`, `valuesWithPrefix`, `entriesWithPrefix`, `toEntriesWithPrefix`, `longestPrefixOf` | 293–408 | 343–690 | Prefix traversal includes the exact prefix if present. The empty prefix enumerates everything. Longest-prefix lookup returns `Option<[string, Value]>` and uses the empty key as the fallback if stored. |
| `get`, `getUnsafe`, `has`, `size`, `isEmpty` | 430–557 | 710–1004 | `get` returns `Option<Value>`, including `Some(undefined)` for a stored undefined value. `getUnsafe` throws on absence. Size includes the empty key and is cached on the trie. |
| `reduce`, `map`, `filter`, `filterMap`, `compact`, `forEach` | 614–758 | 1130–1555 | The callback receives value and key in traversal order. `map`, `filter`, `filterMap` and `compact` create new tries. `filterMap` retains `Result.Success` values, and `compact` retains `Option.Some` values. `forEach` returns void. |

The implementation uses a ternary search tree over individual UTF-16 code units. Lookup follows the search path
(`internal/trie.ts:81`), and insertion copies its path (`:191`). Tree shape depends on insertion order and there is
no balancing guarantee. Prefix iteration starts from the matching node and walks that subtree (`:101–161`,
`:381–417`). The longest-prefix search considers progressively longer stored keys without enumerating the subtree
(`:705`). The empty entry has separate storage (`:72–78`, `:420–430`). Hashing combines key and value hashes and
equality compares the ordered entries with Effect equality (`:35–55`). The transformations reinsert the retained
entries (`:324–373`), so their cost includes rebuilding the search paths. Trie applies no case folding, Unicode
normalization, locale collation or path-segment boundary rule.

None of the assigned results queries arbitrary prefixes of an indexed set of raw strings. Import paths are exact keys
and emitted in source order. The identity law uses AST nodes and offsets. Review facets use exact normalized keys,
retain first-seen values and break label ties in first-seen order. Trie would impose a different display order, replace
duplicates and add per-character search paths. Route registrations go through the HTTP router that owns matching.

## Site dispositions

| File | Disposition |
| --- | --- |
| `apps/inventory/src/server/Model.route.ts` | The two awaited `router.add` effects install routes in the supplied router. They run in registration order and return no collected result. |
| `apps/inventory/test/server/ConfirmRefusedAfterModel.slow.test.ts` | `beforeCommit` is an armed one-shot test hook and `itemsKeepChanging` controls simulated interference across calls. Setup, consumption and cleanup stay on the refs. |
| `apps/inventory/test/server/Crashes.test.ts` | `written` records independently emitted messages in a logger callback. |
| `apps/inventory/test/server/FailedWrites.slow.test.ts` | `armed` and `nextBatch` drive one-shot failure injection across separate effects. The append composes the already supplied batch around a failing statement. |
| `apps/inventory/test/server/ModelRoute.test.ts` | `forwarded` also collects through a helper receiver. It is a request recorder alongside a lookup counter and simulated sign-in state, reset and read across requests. |
| `packages/access/contract/src/Access.contract.ts` | API group `add` calls compose declarations from explicitly named endpoints without an empty-seeded traversal. |
| `packages/access/web/src/Session/Language.atoms.ts` | `get.set` requests a session refresh after changing language. |
| `packages/catalog/domain/test/ReopenRemove.api.test.ts` | `HashMap.set` updates the fake service's stored comparisons under an import ID. |
| `packages/catalog/host/src/internal/pieces.ts` | `A.unfold` emits one bounded nonempty piece at a time after the same codec effect. Each encoded text's bytes are measured once and carried across a byte-limit cut when needed. Every value is copied once into its output piece. Oversize singletons, count and byte limits, order and typed codec failures are preserved. |
| `packages/catalog/host/test/UploadTiming.slow.test.ts` | `Context.add` installs the failure control and the test toggles it between operations. |
| `packages/catalog/web/test/Upload/FileOverPage.test.ts` | `DataTransfer.items.add` is the browser-shaped fixture for file drop behavior. |
| `packages/catalog/web/test/Upload/UploadOwner.test.ts` | Readers, requests, notices, logs, upload sends and discards, endings and observed state are test recorders attached to worker, network, UI and subscription callbacks. The registry calls start or cancel uploads. |
| `packages/drivers/openrouter/test/OpenRouter.test.ts` | Request body, headers and call order are recorded by the fake HTTP callback for assertions after requests. |
| `packages/foundation/modeling/xlsx/test/Xlsx.read.test.ts` | Tracer spans remain externally recorded. The capped row stream now uses `Stream.result` and `Stream.runCollect` to consume it once, with the success and typed failure kept in emission order. The test asserts row 1 comes before the limit failure. |
| `packages/foundation/primitive/observability/test/Span.test.ts` | All three `ended` arrays are span lifecycle recorders driven by tracer callbacks. |
| `packages/foundation/ui-system/ui/src/Route.browser.ts` | `followers` is a subscription registry with explicit add and cleanup. |
| `packages/foundation/ui-system/ui/test/Route.test.ts` | `said` records event and browser assignment callbacks so the test can check sequencing. |
| `packages/review/src/Region/ReviewRegion.runtime.ts` | Two folds build the facet tally and then count the visible rows against it. A persistent set and reverse chain retain each distinct raw value once, in first-seen order. The final label sort uses the first facet occurrence to break collation ties. Region history, selections, toasts, attachment and downloading are registry or lifecycle state. |
| `packages/review/src/Region/ReviewRegion.rules.ts` | Companion assignment. `tallySpelling` returns a persistent `HashMap` with counts and first-occurrence ranks. `mostSpelled` finds the highest count in one fold and uses rank for ties and the supplied fallback for an empty tally. |
| `packages/review/test/Region/ReservedKeys.test.ts` | Companion assignment. The fixture folds the same tally API and covers duplicate reserved spellings tied on count. The atom suite also checks duplicate facet values and visible counts. |
| `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts` | The appends insert a pattern, path or stylesheet line into an existing document at a determined position. |
| `packages/tooling/tool/cli/src/commands/Laws/Switch.check.ts` | The syntax-tree branch already consumes `nodesIn`. The malformed-fragment branch is a synchronous result builder and remains pending. Its only token input is the void-callback `scanWords` from the Array lane's `tryCode.ts`; consuming that scanner's private `wordsOf` iterable would remove the sink without duplicating the lexer or changing fallback behavior. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/commentsCode.ts` | `A.mapAccum` threads fence and example flags while emitting one line per input line, avoiding repeated appends. Adding the default export name to a computed declaration list is a single append. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/effectImportsCode.ts` | A pre-order iterator supplies dynamic imports and rename candidates. The pending-node stack is traversal control. Grouping module uses retains first-occurrence order for non-index paths. Edits deduplicate paths at each module's first declaration, and a partition produces shadowed names and references in visit order. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityChains.ts` | Path normalization walks backward once to pair each parent segment with the preceding retained segment, then reverses the emitted parts. The annotation-chain appends extend an existing chain. |
| `packages/tooling/tool/cli/src/commands/Laws/internal/identityCode.ts` | Export reachability threads the same first-visit map through recursive folds. Declaration and general findings are yielded in the old rule order. The handwritten-identifier findings use filter-map and duplicates use map-accum with the incoming package names. Declaration names, annotation and identifier records, and the two offset sets are lookup indexes shared between declaration readers and the pre-order walk. Their population remains timed to discovery, and the offset sets replace membership scans. |
| `packages/tooling/tool/cli/test/CreatePackageCommand.test.ts` | Appends one refusal to mapped fixture diagnostics for an assertion. The test registration loop returns no list. |
| `packages/tooling/tool/cli/test/support/hookIO.ts` | Stdout sink updates the per-test recorder across separate writes, readable through the fixture service and cleared by reset. Input and configuration are also fixture state. |
| `scratchpad/experiments/data-table/primitives/RowWindow.runtime.ts` | The registry values track scroll and resize observations for the current viewport. |
| `scratchpad/experiments/data-table/table/RowWindow.rules.ts` | The lower and upper offsets are binary-search bounds. |

## Focused verification

- CLI tests for Identity, IdentityFix, IdentityBypass, EffectImports, Comments, Switch and CreatePackageCommand passed (121 tests).
- Review tests for ReservedKeys, FacetFilter and ReviewRegion atoms passed (45 tests), including the facet showing unique raw values and counting duplicate rows.
- Catalog host ItemRows property tests passed (10 tests), including encoded-byte and piece-size constraints.
- XLSX read tests passed (40 tests), including the ordered success then failure of the capped stream.
- The four package test TypeScript projects reported no diagnostics in the edited files. The review and catalog host projects reported none overall. The CLI and XLSX projects still reported diagnostics elsewhere in the shared worktree.

The combined change exports the lexical iterator and uses it in the switch fallback, closing the cross-file dependency above.
