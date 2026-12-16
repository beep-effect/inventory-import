---
type: Research
title: JsonPointer review sites
description: Baseline seed and write locations assigned to the JsonPointer module reviewer.
---

# JsonPointer review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/Db/Migrations.service.ts` |  | 106 MutableHashSet add; 216 MutableHashSet add; 217 MutableHashSet add |
| `apps/inventory/cli/src/commands/I18n/Translation.rules.ts` | 21 structure → 26 push, 32 push; 22 expressions → 27 =, 29 = |  |
| `apps/inventory/src/server/Security.rules.ts` |  | 131 page.headers set |
| `apps/model/test/Spans.slow.test.ts` |  | 102 spans push |
| `packages/access/domain/src/People/PeopleStore.port.ts` |  | 264 A append; 265 A append; 290 A append; 315 A append |
| `packages/catalog/contract/test/ItemFields.arbitrary.test.ts` |  | 182 DateTime add |
| `packages/catalog/domain/src/Confirm/ConfirmPlanStore.memory.ts` |  | 98 HashMap set; 100 HashMap set |
| `packages/catalog/domain/test/instrumentedImports.ts` |  | 125 MutableRef set; 129 MutableRef set; 133 MutableRef set |
| `packages/catalog/web/src/Items/ItemEditor.atoms.ts` |  | 85 ctx set; 87 HashMap set; 90 ctx set; 104 registry set; 145 registry set; 163 HashMap set; 209 HashMap set; 248 ctx set; 254 ctx set |
| `packages/catalog/web/src/Items/Items.atoms.ts` | 61 next → 63 delete, 67 delete, 68 set |  |
| `packages/catalog/web/test/Review/CellFormsFocus.test.ts` | 50 focused → 68 push; 51 saved → 56 push; 52 registry → 56 set, 71 set; 80 focused → 100 push; 81 saved → 86 push; 82 registry → 86 set, 103 set |  |
| `packages/client/test/Answer.atoms.test.ts` | 48 registry → 51 set, 53 set; 62 asked → 66 ++; 76 fromAnswer → 79 ++; 77 fromRead → 83 ++ |  |
| `packages/client/test/SignOut.atoms.test.ts` | 124 seen → 127 push; 126 i → 126 ++ | 93 registry set |
| `packages/drivers/better-auth/test/BetterAuth.layer.test.ts` | 79 generatedKeys → 103 push | 56 target push |
| `packages/drivers/d1/src/D1.test-layer.ts` |  | 135 MutableRef set |
| `packages/foundation/ui-system/ui/test/support/History.twin.ts` |  | 48 MutableRef set |
| `packages/ontology/src/Pointers.rules.ts` |  | 816 found push; 828 found push |
| `packages/ontology/test/Pointers.test.ts` |  | 661 A append |
| `packages/review/test/Kept/KeptStore.test.ts` |  | 42 registry set; 46 registry set; 126 registry set; 127 registry set; 138 registry set |
| `packages/tooling/tool/agent-record/src/FingerprintErase.task.ts` | 53 standalone → 57 =; 59 referenced → 65 =; 60 ranges → 86 push; 98 joined → 115 =; 101 suffix → 117 push, 126 =; 119 keep → 123 push; 130 edits → 133 =, 156 =, 162 = | 65 HashSet add; 115 HashSet add; 133 HashMap set; 156 HashMap set; 162 HashMap set |
| `packages/tooling/tool/cli/src/Sync.rules.ts` | 30 blanked → 37 +=, 41 +=, 47 +=, 50 +=; 31 i → 38 =, 42 +=, 48 =, 51 +=; 68 kept → 75 +=, 80 +=, 83 +=; 69 i → 76 =, 81 +=, 84 +=; 178 depth → 186 +=, 188 -=; 218 depth → 226 +=, 228 -= | 36 j +=; 74 j +=; 79 next +=; 183 i +=; 184 i +=; 190 cuts push; 192 i +=; 194 A append; 223 i +=; 224 i +=; 231 i += |
| `packages/tooling/tool/cli/src/commands/Check/ProcessMeter.service.ts` |  | 186 HashMap set; 315 MutableHashMap set; 320 MutableHashMap set; 343 Ref set; 359 Ref set; 361 HashMap set; 416 HashMap set; 421 Ref set |
| `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.check.ts` |  | 118 A append; 122 A append; 124 A append |
| `packages/tooling/tool/cli/src/commands/Docs/Examples.task.ts` |  | 257 R set |
| `packages/tooling/tool/cli/src/commands/Laws/internal/localeCode.ts` | 161 places → 173 push; 218 places → 261 push, 263 push, 270 push, 282 push, 305 push; 220 roots → 233 push, 242 push; 525 places → 531 push; 542 depth → 545 ++, 546 --; 543 start → 547 =; 544 i → 544 ++ | 73 MutableHashSet add; 74 MutableHashMap set; 100 MutableHashSet add; 102 MutableHashSet add; 105 MutableHashSet add; 165 MutableHashSet add; 241 MutableHashMap set; 257 MutableHashSet add; 264 pending push; 295 MutableHashSet add; 299 MutableHashSet add; 344 MutableHashSet add; 493 MutableHashSet add; 494 MutableHashSet add; 529 MutableHashSet add; 532 pending push |
| `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdiomsRender.rules.ts` |  | 234 A append |
| `packages/tooling/tool/cli/test/Steps.test.ts` | 575 offset → 575 += | 572 A append |
| `scratchpad/experiments/data-table/DataTableMenus.component.tsx` |  | 198 A append |

## Effect 4.2.0 source review

The reference checkout was `0b60d24d11` at `~/YeeBois/references/effect/effect/packages/effect/src/JsonPointer.ts`. The worktree resolves Effect `4.2.0`. Its installed `dist/JsonPointer.d.ts` declares the four public functions, and its JavaScript matches the reference implementations. The module exports no public data type, path evaluator, or traversal combinator.

| API | Reference source | Installed declaration | Semantics and fit |
| --- | --- | --- | --- |
| `escapeToken(token: string): string` | 44–46 | 43 | Escapes one decoded token. Replaces tilde before slash. Empty tokens are valid. Use for literal member names when composing a JSON Pointer. |
| `unescapeToken(token: string): string` | 81–83 | 77 | Decodes `~1` before `~0`, so `~01` becomes `~1`. Unknown escapes survive this helper. Use the fragment parser when validating externally supplied fragments. |
| `parseUriFragment(fragment: string): ReadonlyArray<string> \| undefined` | 91–102, 139–142 | 113 | Accepts `""` and `"#"` as root and `"#/"` as one empty token. Requires the hash prefix for other inputs. Percent-decodes before splitting, so `#/a%2Fb` yields two tokens and `#/a~1b` yields one. Rejects bad escapes, malformed percent encodings, and raw characters that require percent encoding. Leaves numeric tokens as strings. |
| `formatUriFragment(path: ReadonlyArray<string>): string` | 86–88, 173–178 | 143 | Uses `#` for root. Escapes each decoded token before calling `encodeURI`, then escapes literal hashes. An unpaired surrogate throws `URIError`. Passing pre-escaped tokens encodes their tildes again. |
| `formatUriFragmentToken`, `decodeUriFragment` | 85–102 | Internal | Present in installed JavaScript and omitted from its public declarations. The decoder returns the validated, percent-decoded pointer before token splitting. |

The scanner spans in `Sync.rules.ts` and `localeCode.ts` represent source offsets. The pointers in `Pointers.rules.ts` link ontology terms, and the provenance keys in `FingerprintErase.task.ts` describe evidence paths and byte ranges. None of these sites consumes RFC 6901 tokens or fragments. JsonPointer would change their representation and escaping semantics.

## Site reconciliation

| File | Disposition |
| --- | --- |
| `Migrations.service.ts` | Fold snapshot history with `Effect.reduce`, updating immutable sets for known IDs and graph leaves plus the latest snapshot. Remove only the current snapshot's parents, in order. Keep the column-name set as short-circuit validation state. The DDL and physical-table sets are consumed by comparison to detect the first extra entry. |
| `Translation.rules.ts` | Derive markup boundaries and assemble the expression-count bags between them, including the empty bags around consecutive tags and at the ends. Reduce disjoint slices with the original Effect HashMap key equality and counting. |
| `Security.rules.ts` | Header writes update a response. Hash collection already uses `Effect.forEach`. |
| `Spans.slow.test.ts` | Keep the tracer's event sinks, including arrays passed by alias to `recordInto`. They record spans as effects run and finish. |
| `PeopleStore.port.ts` | Membership and audit appends are atomic updates against existing state in `Ref.modify`. |
| `ItemFields.arbitrary.test.ts` | `DateTime.add` constructs a date; the loops apply assertions. |
| `ConfirmPlanStore.memory.ts` | Nested HashMap writes update the organization and command plan store atomically. Row conversion already uses sequential `Effect.forEach`. |
| `instrumentedImports.ts` | Keep the refs that install replacement ports/readers for subsequent test operations. |
| `ItemEditor.atoms.ts` | Registry/context sets and the editor, saved-item, and save-count maps are lifecycle state observed across callbacks. |
| `Items.atoms.ts` | Clone the current URL parameters, update/remove selected entries, then reconcile the browser address if it changed. The seed contains the current query and URLSearchParams semantics matter. |
| `CellFormsFocus.test.ts` | Focus and save arrays are event sinks supplied to callbacks in two form harnesses. Registry sets enact submitted form transitions. |
| `Answer.atoms.test.ts` | Registry writes drive the lifecycle under test; request counters track executions across callbacks. |
| `SignOut.atoms.test.ts` | Collect ten observations with sequential `Effect.forEach`. Each observation still reads the registry before its 10 ms clock advance, including the last advance. Session and registry state belong to the fixture. |
| `BetterAuth.layer.test.ts` | Tracer arrays reach the append via `recording(target)`; generated keys reach their sink via the key-generation callback. Both record runtime events. |
| `D1.test-layer.ts` | Preserve the statement transformer’s last-use clock ref, which controls whether the next query yields for socket cleanup. Per-index and per-file effect traversals already use collection APIs. |
| `History.twin.ts` | The ref records history across calls. |
| `Pointers.rules.ts` | Emit lineage through a DFS iterator with a visited set, and stop at the requested ancestor. Keep local-parent-before-category-parent order and cycle handling. Compose record findings in retired, per-field, P4, P6 order. |
| `Pointers.test.ts` | The append extends an existing fixture for a single assertion. |
| `KeptStore.test.ts` | Registry writes and fixture flags model store availability and state transitions across calls. |
| `FingerprintErase.task.ts` | Stream object scans in HashMap iteration order and combine matching sets. Derive referenced keys and byte ranges from replayable capture arrays, keeping byte-range failures sequential. Fold sorted range groups and edits with `Effect.reduce`. Unfold each bounded suffix from the end and reverse it for the next crossing scan. Preserve physical-replica keys, contiguous-range failures, first missing-manifest/blob errors, and prior order of HashMap writes. |
| `Sync.rules.ts` | Unfold text chunks and reduce them to strings. Preserve UTF-16 offsets, newline handling, escaped quotes, trailing-comma lookahead, and unterminated input. Unfold cut positions using the existing scanner; cursor, depth, and lookahead are local parsing state. `blockOf` still searches for one matching close and stops there. |
| `ProcessMeter.service.ts` | Build the next program cache from the completed sample members. The tree has one entry per PID, so the former callback writes cannot collide. Keep cache reads, memory filtering, concurrency 8, and publication via the ref. The program-statistics fold already returns an immutable HashMap, while sampling windows and peak updates persist across samples. |
| `CommandsPage.check.ts` | Existing pure appends add a terminal status to the already collected placement findings. |
| `Examples.task.ts` | Combine wanted files with one ordered entries pass and refused findings with `A.flatMap`; later sources still replace earlier values at the same path. Reduce the three numeric counts. Adding an assertion module with `R.set` is a single pure update. |
| `localeCode.ts` | Build constant, Intl, and import lookup results with immutable HashMap/HashSet transforms. Collect catalogue roots, annotations, language keys, and findings in order. Replace the synchronous MF2 visitor sink with a traversal of declarations and patterns, preserving declaration-local alias visibility. The spread walkers yield findings with their original LIFO worklists and seen sets. Vite format exclusions depend on the preorder callback, and nesting depth and index are scanner state. |
| `SchemaIdiomsRender.rules.ts` | Existing pure append places the README after generated slices. |
| `Steps.test.ts` | Use `A.scan` for cumulative line offsets, including the initial zero. The remaining loop checks each offset. |
| `DataTableMenus.component.tsx` | The append creates a row in an event-driven state update. |

## Focused proof

- The installed JsonPointer smoke run passed 15 assertions covering escape order, root and empty tokens, percent decoding, malformed fragments, Unicode, and the formatter's surrogate failure.
- Compared both JSONC string transforms with the baseline on 4,000 deterministic strings, including malformed input and isolated UTF-16 surrogates. All 8,000 comparisons matched.
- All 304 focused tests passed across `LocaleLaws`, `Sync`, `Steps`, `ProcessMeter`, `Examples`, `Erase`, `EraseWorker`, `EraseWorkerOrder`, `Pointers`, `SignOut.atoms`, `I18nFill`, and `Migrate`. The final erase run includes refusal of an orphan segment before writes and successful erasure of a split UTF-8 fingerprint.
- `bun run db:check` confirmed that the declared tables match the committed snapshot and migrated local database. Agent-record, client, and ontology package type checks passed. Formatting passed on the ten edited TypeScript files.
- The last app CLI and tooling CLI type checks reported diagnostics outside these assignments. The app CLI reported `Fill.task.ts` and XLSX `numberFormat.ts`. The tooling CLI reported `DocSource.rules.ts`, `DocLaw.task.ts`, and `Identity.check.ts`. Neither reported a diagnostic in the assigned files.
