---
type: Research
title: Record review sites
description: Baseline seed and write locations assigned to the Record module reviewer.
---

# Record review sites

Baseline locations refer to the commit in the [plan](../PLAN.md). Each row names one file. Seed coordinates use line, binding and writes. Additional write coordinates may refer to unseeded state or unrelated APIs.

| File | Seeds and writes | Additional writes |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/I18n/Catalog.task.ts` | 111 entries → 117 =; 219 rows → 289 push; 250 sources → 267 push |  |
| `apps/inventory/test/server/SuggestionRecorded.slow.test.ts` |  | 60 MutableRef set; 76 MutableRef set |
| `packages/drivers/agent-record-ingest/src/internal/bucket.ts` | 48 difference → 49 |= |  |
| `packages/drivers/agent-record-ingest/src/internal/erase.ts` | 88 stamp → 100 =; 118 keys → 125 push; 141 deleted → 145 push; 151 matches → 156 push, 165 push; 240 index → 243 ++ |  |
| `packages/drivers/agent-record-ingest/src/internal/loop.ts` | 68 keys → 75 push |  |
| `packages/drivers/agent-record-ingest/src/internal/quietBucket.ts` | 53 kept → 65 push; 105 found → 129 push; 205 grants → 210 push |  |
| `packages/drivers/agent-record-ingest/src/internal/quietRules.ts` | 22 clocks → 32 =, 44 = | 32 HashMap set; 44 HashMap set |
| `packages/drivers/agent-record-ingest/src/internal/worker.ts` |  | 55 store append |
| `packages/foundation/modeling/agent-record-model/src/CandidateStore.ts` |  | 91 MutableHashMap set |
| `packages/foundation/modeling/agent-record-model/src/EraseApi.ts` |  | 92 HttpApiGroup.make("erase") add |
| `packages/foundation/modeling/agent-record-model/src/IngestApi.ts` |  | 26 HttpApi.make("agentRecord") add; 27 HttpApiGroup.make("ingest") add |
| `packages/foundation/modeling/agent-record-model/src/LoopApi.ts` |  | 26 HttpApiGroup.make("loop") add |
| `packages/foundation/modeling/agent-record-model/src/RebuildApi.ts` |  | 76 HttpApiGroup.make("rebuild") add |
| `packages/foundation/modeling/agent-record-model/src/WitnessReadApi.ts` |  | 72 HttpApiGroup.make("witness") add |
| `packages/tooling/tool/agent-record/src/Capture.task.ts` | 219 segments → 228 push; 220 redactions → 229 push | 297 HashMap set |
| `packages/tooling/tool/agent-record/src/CaptureLedger.schema.ts` |  | 104 HashMap set |
| `packages/tooling/tool/agent-record/src/Claims.rules.ts` | 157 claims → 159 push; 161 unmatched → 164 += |  |
| `packages/tooling/tool/agent-record/src/CodexBriefingReads.task.ts` | 89 next → 97 = |  |
| `packages/tooling/tool/agent-record/src/CodexWitness.task.ts` |  | 44 MutableList append; 60 MutableList append |
| `packages/tooling/tool/agent-record/src/Fingerprint.task.ts` | 28 matches → 46 =; 35 position → 38 +=; 41 offset → 41 ++; 43 start → 47 = | 37 bytes set; 46 HashSet add |
| `packages/tooling/tool/agent-record/src/GrokWitness.task.ts` |  | 58 MutableList append; 78 MutableList append |
| `packages/tooling/tool/agent-record/src/MergeLinks.rules.ts` | 48 evidence → 50 push, 57 push; 85 links → 99 push; 86 witnessed → 100 ++; 87 claimedOnly → 101 ++ |  |
| `packages/tooling/tool/agent-record/src/Rebuild.task.ts` | 310 witnessedHarnesses → 326 =, 330 =; 353 observations → 385 push; 354 sessionDays → 394 = | 189 MutableList append; 289 MutableList append; 326 HashSet add; 330 HashSet add; 348 counts[table] +=; 394 HashMap set; 396 MutableList append |
| `packages/tooling/tool/agent-record/src/ReplayCut.task.ts` | 141 parts → 149 push; 169 written → 197 ++; 170 alreadyStored → 198 ++; 171 uncut → 173 push; 216 runs → 220 push; 253 pairs → 258 push; 287 judged → 298 ++, 320 ++; 288 unjudged → 317 ++; 289 failed → 299 push, 323 push |  |
| `packages/tooling/tool/agent-record/src/SharedRebuild.task.ts` | 92 senders → 111 =; 119 unreadByRepository → 124 = | 111 HashMap set; 125 HashSet add |
| `packages/tooling/tool/agent-record/src/Transfer.task.ts` | 104 runs → 137 ++; 105 objects → 132 ++; 106 bytes → 133 += | 116 A append; 123 A append; 128 client.ingest append |
| `packages/tooling/tool/cli/src/commands/Check/CheckRecorder.service.ts` |  | 393 A append |
| `packages/tooling/tool/cli/src/commands/Docs/DocBlock.rules.ts` | 225 tags → 277 =; 226 nodes → 228 push; 310 problems → 312 =, 325 =, 334 =; 355 problems → 357 =, 367 =, 400 =, 407 =, 414 =, 417 =, 424 =; 458 problems → 469 =, 477 =, 491 =, 501 =, 509 =, 518 =, 523 =, 535 =, 540 =, 548 =, 550 =, 559 =, 561 =, 563 =, 573 =, 588 =; 459 index → 466 +=, 495 +=, 497 +=, 505 +=, 530 =, 555 =, 568 +=, 569 +=, 570 +=, 578 +=; 483 examples → 528 =; 484 exampleFences → 519 =; 485 whenToUseIndex → 553 =; 629 fences → 633 =; 723 ranges → 730 push; 766 text → 772 +=, 775 +=, 778 +=; 767 cursor → 776 =; 833 problems → 842 =, 851 =, 856 = | 277 A append; 312 A append; 325 A append; 330 index +=; 334 A append; 357 A append; 367 A append; 383 index +=; 390 A append; 400 A append; 407 A append; 411 index +=; 414 A append; 417 A append; 419 index +=; 424 A append; 469 A append; 477 A append; 491 A append; 501 A append; 509 A append; 519 A append; 523 A append; 528 A append; 535 A append; 540 A append; 550 A append; 559 A append; 561 A append; 563 A append; 573 A append; 588 A append; 633 A append; 639 A append; 706 replacement +=; 829 A append; 842 A append; 851 A append; 856 A append |

## Effect Record

The local reference is `/home/elpresidank/YeeBois/references/effect/effect` at `0b60d24d11`. The installed package reports version `4.2.0`. Both have the APIs below in `Record.ts`. Reference coordinates precede the installed coordinates.

| API | Reference / installed | Fit |
| --- | --- | --- |
| `ReadonlyRecord<K, A>`, `ReadonlyRecord.NonLiteralKey<K>` | 49, 73 / 49, 73 | Homogeneous own properties keyed by string or symbol. Constructors widen finite literal keys because an iterable can omit them. |
| `empty`, `singleton`, `fromIterableWith`, `fromIterableBy`, `fromEntries` | 201, 1498, 261, 307, 343 / 201, 2341, 261, 334, 411 | Project an iterable once to a fresh record. The last value for a duplicate key wins. `fromEntries` directly uses `Object.fromEntries`. The catalog constructs once after checking duplicates in encounter order. Replay builds the revert dictionary from effectfully collected pairs. |
| `keys`, `values`, `toEntries`, `collect` | 1020, 1038, 393, 363 / 1555, 1573, 493, 431 | Iterate own enumerable string keys in JavaScript object order. `collect` supplies key first. It lets the catalog emit rows in the same order as `toEntries` did. |
| `map`, `mapKeys`, `mapEntries` | 652, 681, 719 / 970, 1041, 1104 | Project values, keys, or both. `map` and `mapEntries` supply value first. `mapKeys` supplies key first. Key collisions replace the older value. Rebuild uses `map` on the fixed set of table names to add each written batch's counts. |
| `filter`, `filterMap`, `getSomes`, `partition`, `separate` | 801, 760, 849, 955, 1001 / 1242, 1170, 1343, 1449, 1536 | Preserve keys while selecting values. `filterMap` collects successful Results, and `getSomes` extracts Options. Use explicit partitioning when both outcomes are needed. |
| `has`, `get`, `set`, `modify`, `replace` | 431, 465, 1056, 495, 539 / 531, 592, 1591, 658, 737 | Own-key lookup keeps an own undefined value distinct from an absent key. Single-key updates copy the record. Use them for small fixed vocabularies such as the harness counts. Repeated updates to a growing record copy all preceding entries. |
| `reduce`, `some`, `every`, `findFirst` | 1214, 1292, 1251, 1583 / 1816, 2018, 1918, 2426 | Fold a record's values and keys or stop at the first applicable entry. `reduce` takes accumulator, value, key. |
| `union`, `intersection`, `difference`, `makeReducerUnion`, `makeReducerIntersection` | 1323, 1379, 1425, 1525, 1554 / 2081, 2166, 2241, 2368, 2397 | Union keeps keys from either side and calls the supplied combiner on shared keys. Intersection keeps only shared keys. Difference keeps keys exclusive to either side. Folding intersection from its empty seed yields an empty record, and repeated union can copy a growing result. |

Construction accepts symbols, but the ordinary enumeration APIs visit string keys. Numeric-looking string keys follow JavaScript's property ordering. Constructors define an own property for `__proto__`. The catalog still explicitly rejects that name, just as it rejects duplicate assignments before reading their values. A growing record with a duplicate policy needs a key index and ordered entries, or a constructor with an explicitly compatible collision policy. A spread-based lookup fold is a poor fit for the grant clocks and sender index, which preserve their persistent HashMap representation.

## Site dispositions

| Assigned file | Disposition and behavior |
| --- | --- |
| `Catalog.task.ts` | Migrated entries, rows, and optional source data. The parse walks properties in source order, checks recognized property form and duplicate names before reading an initializer, and constructs the record once from ordered entries. Files and books run sequentially, stop on the same first failure, and produce stale or missing entries in the existing key order. The in-memory ts-morph project still owns source-file identity and AST writes. |
| `SuggestionRecorded.slow.test.ts` | Retained the one-shot fault injector. Arming and consuming it are separate operations across an RPC callback. |
| `bucket.ts` | Folded the digest difference through the typed array. The fold visits all digest bytes, preserving the aggregate XOR/OR calculation and both refusal conditions. Credential issue, revoke, and append write to the store. |
| `erase.ts` | Migrated page keys, revision stamp, deleted segment selection, candidate matches, and retained-segment index. Every page contributes one hash step, even an empty page. Candidate reads and decodes remain sequential, and the session suffix selects keys without reading candidate bodies. Ordered marks, journal writes, progress updates, and page-by-page pruning continue to operate on the bucket. |
| `loop.ts` | Collected paginated keys in page and entry order. The erasure check still stops on the first marker. |
| `quietBucket.ts` | Collected matching objects through pagination and grants through sequential reads. The arrival scan visits newest objects first, removes a harness from its missing set after its first accepted receipt, and stops making reads once the missing set empties. Notice leases and send status remain persistent lifecycle state. |
| `quietRules.ts` | Folded the persistent clock map over grants and then receipts. Keeps the oldest enrollment and the last receipt at or after that clock, with the same equality and final cutoff rules. |
| `worker.ts` | Retained the store append. The handler writes evidence across requests, and returns the operation outcome. |
| `CandidateStore.ts` | Retained the in-memory candidate store. A service instance shares the encoded objects across put, get, and keys calls. |
| `EraseApi.ts`, `IngestApi.ts`, `LoopApi.ts`, `RebuildApi.ts`, `WitnessReadApi.ts` | API builders declare static endpoints and groups. Each `add` is construction of a fixed declaration. |
| `Capture.task.ts` | Collected chunk results sequentially, then projected segments, redactions, and the last ledger entry. A whole-file duplicate stops without writing and the whole-file cursor ends the read. The keyed redaction totals already used a pure HashMap fold. Staging writes and the final capture rename retain their existing effect order. |
| `CaptureLedger.schema.ts` | Already folds the ledger's persistent keyed index with last-value wins and its existing canonical sorting. |
| `Claims.rules.ts` | Migrated the callback sink and the unresolved count. Companion claims precede same-run claims, group and pair iteration order stays the same, and a companion claim precedes its associated spawn claim. |
| `CodexBriefingReads.task.ts` | Scans offsets and completeness with immutable state and flattens entries in segment and line order. Non-byte cursors leave the expected byte offset alone and every later invalid record keeps completeness false. |
| `CodexWitness.task.ts` | The owning integration agent is updating the shared session-page helper with the Codex and T3 call sites. Codex diagnostics and rollout parts are both bounded to a single parse, so they are included in that migration. |
| `Fingerprint.task.ts` | Folded window matches into the same persistent HashSet through bounded, sequential stream chunks. The pinned `Bytes.concat` preallocates one typed buffer and uses bulk `set` into disjoint offsets. It avoids boxed per-byte intermediate storage. A single input chunk still uses its existing bytes. |
| `GrokWitness.task.ts` | Classified each part once. The latest summary wins with the original strict timestamp comparison, diagnostics retain their input order, and the no-summary diagnostic appears only when there is no other failure. |
| `MergeLinks.rules.ts` | Constructs optional evidence in Git-fact then footer order, collects links per observation, and counts once per observation. Witnessed wins over claimed-only if any link for the observation contains a Git fact. |
| `Rebuild.task.ts` | Migrated run diagnostics and evidence, session days, observations, unread files and per-table and per-harness tallies. Writes still happen in notice, session, unread, and claim order. A run moved between queues is retried under the existing conditions. The unread observer, publisher, scoped filesystem resources and generation swap remain effect boundaries. |
| `ReplayCut.task.ts` | The transcript read stops at the first missing, mismatched or undecodable part. Merge judgment, candidate puts and local run enumeration remain sequential. Revert pairs keep their original order and last duplicate wins. Counts and uncut rows use the per-operation outcomes. |
| `SharedRebuild.task.ts` | Folds downloaded files into the sender index. A page's files are read and written before pulling the next page. Unread sources remain a deduplicated callback history shared across rebuild and briefing publication. |
| `Transfer.task.ts` | Sequentially folds acknowledged objects and completed runs. A Conflict still counts as an acknowledged upload. Manifest remains last, and the run contributes to the run total only after its rename. |
| `CheckRecorder.service.ts` | Retained the scoped note recorder. Independent service callbacks append notes during the recorded effect, and completion reads one snapshot. |
| `DocBlock.rules.ts` | Migrated tag rows, section and example diagnostics, description state, fence lists, CommonMark walker ranges, category rewrite, and refused-tag edits. The TypeScript AST visitor still uses a fresh buffer for its synchronous callback API. Its typed traversal controls which children the parser sees. The remaining scalar indices, fence detection, and lookahead navigate syntax boundaries. |

## Trait details

- Preserve the exact point where an effect can refuse. Plain entry collection cannot replace the catalog's early duplicate check, nor can a post-filter recover the transcript's first failed read.
- Inspect what an API materializes. The pinned `Effect.reduce` consumes an iterable into an array first. A lazy stream fold keeps fingerprint offsets bounded in memory.
- Separate the cursor's termination from the page's data. A page can be empty and still carry a continuation, and the revision hashes the empty page too.
- A callback can be an adapter for one owned traversal or an independently called recorder. Review its consumer, lifetime and result, then decide what can be expressed as a transform.
- Preserve collection complexity, including copies hidden in object spread or immutable append. A keyed persistent accumulator or an ordered Chunk keeps incremental growth separate from final representation.

## Verification

- `bun run --filter '@beep/agent-record*' check` passed for the model, ingest driver, and tooling package.
- `bun run --filter '@beep/agent-record' test` passed 36 tests across 18 files. This includes the Worker erase tests and the local capture, rebuild, and Witness parsing cases.
- `bun run --filter '@beep/agent-record-ingest' test` passed 2 tests across 2 files.
- `bun run --filter '@beep/repo-cli' test test/DocBlock.test.ts` passed 14 tests.
- `bun run --filter '@inventory/app' test test/server/I18nFill.test.ts test/server/I18nPublish.test.ts` passed 17 tests.
- The concurrent app and repo CLI workspace checks returned errors in files assigned elsewhere. Their output had no diagnostics in the Record lane's Catalog or DocBlock files.
- Pagination through an empty truncated page and stopping arrival lookups when all harnesses have receipts were checked against the installed Stream source and the call sequence. These cases lack a dedicated fixture.
