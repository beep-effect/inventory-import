---
type: Research
title: "Peer lane 14, Grok 4.7: ambient capture and prior Beep ground-truth distillation"
description: "Five ambient-capture checkouts and Beep's measured memory history, scored for Plane 0."
---

# Peer lane 14, Grok 4.7: ambient capture and prior Beep ground-truth distillation

Checked 2026-12-09 against the five local checkouts named in the lane brief and against the
Beep files the knowledge index lists for prior memory work. Archived Beep paths that are
gone from the working tree are cited as `beep-effect@5ed33caf4fbd:<path>:<line>`, the
revision the index pins. Working-tree Beep files are cited as `beep-effect/<path>:<line>`.
Capture checkouts are cited as `<repo>@<sha>:<path>:<line>`.

## Verdict

Federated knowledge inherits one measured rule. An immutable log of admitted records is
the authority, and every index, embedding, and model extraction is a projection that can
be rebuilt or deleted. The 2026-11-08 scoreboard killed CRDT admission, prevalence
ranking, hash-as-stale, a separate relevance stage, and the 120-competitor budget. The
2026-11-09 decision recorded those three rulings. Graphiti's runtime was retired on
2026-07-25 after the bitemporal port. Cognee lost the operator role on 2026-08-06.
basic-memory and codegraph were removed on 2026-08-29. Graft's 2026-10-28 A/B found no
correctness gain and 27% higher wall time. Semantica C0 through C2 proved
content-addressed live and replay identity. The live TrustGraph round-trip stayed
untested. Ambient capture teaches Plane 0 a storage rule. omi and screenpipe record
continuously and then let a model, or a lagging redactor, touch that store.
`agent-record` replaces secrets before a segment is written, and this design cites the
scrubbed segment by pointer.

## Ambient capture census and Role A / Role B scorecard

Role A is the product runtime: Workers, TypeScript, Effect, D1, Durable Objects, and
PostgreSQL Better Auth. A candidate passes only with an OSI license that is not a
copyleft or commercial trap, a source build one can self-host, a TypeScript or clean
HTTP or MCP fit, and no path where a model mutates an accepted claim. Role B is an
operator or coding-agent tool. A heavy local daemon can teach Role B and still fail
Role A. The four verdicts are Adopt, Vendor/Fork, Port pattern, and Leave / Anti-pattern.

| Project (@sha) | License | Runtime | Storage | Role A | Role B | Why |
| --- | --- | --- | --- | --- | --- | --- |
| omi@53940ec4de | MIT | FastAPI, Firestore | Cloud memories | Leave | Port pattern | Auto-store default |
| screenpipe@f9144333a | Commercial | Rust, SQLite | db.sqlite | Leave | Port pattern | License, redact lags |
| meetily@2166bc6 | MIT | Tauri, Rust | Meeting sqlite | Leave | Port pattern | Cloud summary path |
| anarlog@4a4a63637 | MIT plus paid | Rust, stdio | Local app.db | Leave | Port pattern | Cloud sync opt-in |
| yogurt@fdbe3d2 | MIT | Electron | Local yogurt.db | Leave | Port pattern | MCP writes off |

License lines: `omi@53940ec4de:LICENSE:1`, `screenpipe@f9144333a:LICENSE.md:1`,
`meetily@2166bc6:LICENSE.md:1`, `anarlog@4a4a63637:LICENSE:1`,
`anarlog@4a4a63637:LICENSE.enterprise:6`, `yogurt@fdbe3d2:LICENSE:1`.

Every Role A cell is Leave / Anti-pattern, shortened to Leave in the table.
No row is Adopt or Vendor/Fork. None of the five is a Workers service, and four of the
five let a model write text that a person may later treat as the note. screenpipe's
license fails the OSI gate before its architecture is considered. The Port pattern cells
are ideas to copy in our own code, under our license, at a later gate. They are not a
grant to vendor the upstream tree.

## Deep source dives (ambient capture: omi, screenpipe)

### What this design already requires of a capture

The pilot reaches git, GitHub, plan rows, and `agent-record` segments only through
ports, and only by pointer (`design/01-architecture.md` "Outside it, reached only
through ports"). A `SessionSegment` is `session` plus `span`. The publication stores
that pointer. It does not copy the segment (`design/04-entity-model-and-data-dictionary.md`
section "Pointer case", the `SessionSegment` row). `Span` names its unit, `Line` or
`CodePoint`, and `end` is after `start`. `agent-record` step 3 plants a secret, finds
no canary left in the segment, and counts the replacement by kind
(`goals/agent-record/history/2026-12-04-closed.md` step 3). Step 7's tombstone stores a
fingerprint of an erased secret, and the value stays out of the tombstone (same file,
step 7).

### omi@53940ec4de

omi is MIT, copyright 2024 Based Hardware (`omi@53940ec4de:LICENSE:1`). The published
architecture sends wearable audio, the macOS app, and the mobile app into one Python
backend whose database box is Firestore and whose AI box is "LLMs"
(`omi@53940ec4de:README.md:123`). The memory authority returns the canonical system for
every valid uid (`omi@53940ec4de:backend/utils/memory/memory_authority.py:31`).

A memory evidence span is a model object with `evidence_id`, `source_event_id`,
`source_ref`, and optional `quote`, `char_start`, and `char_end`
(`omi@53940ec4de:backend/utils/memory_ingestion/models.py:552`). Optional offsets mean a
span can be stored with no range. The sensitivity flag `auto_store_allowed` defaults to
true on that model (`omi@53940ec4de:backend/utils/memory_ingestion/models.py:540`). The
pipeline sets it false when a redaction record classifies the frame as a blocked secret
(`omi@53940ec4de:backend/utils/memory_ingestion/pipeline.py:858`). Ordinary extracted
memories take the default and can be stored without a person accepting them.

There is a stricter local object beside that path. `EvidenceUnit` requires a nonempty
half-open span and a lowercase SHA-256 payload digest
(`omi@53940ec4de:backend/utils/capture_evidence.py:63` and `:79`). That object is the
part worth porting: identity is a digest over bytes, and a span that fails the range
check is refused. It is not what the memory product stores as the person's facts.

The desktop tree also has a local SQLite cache. The repo's own Mac-parity note says
Mac insight history is re-read from `GET /v3/memories`, and the Windows history reads
only its local SQLite
(`omi@53940ec4de:desktop/windows/docs/mac-parity-audit/track3-ground-truth/gt-insight.md:72`).
A local cache under a cloud memory API is still a cloud authority.

Role A is Leave / Anti-pattern. Firestore plus default auto-store is a model writing
the memory the product then serves. Role B is Port pattern, limited to the evidence-unit
digest and the blocked-secret refusal. The wearable daemon, the Firestore schema, and
the memory extractor stay out of both the product runtime and the coding-agent toolchain.

### screenpipe@f9144333a

The license is the Screenpipe Commercial License, copyright 2024-2026 Negentropy Labs
(`screenpipe@f9144333a:LICENSE.md:1`). Free use covers personal, non-commercial,
nonprofit, educational, and research use, plus a seven-day evaluation
(`screenpipe@f9144333a:LICENSE.md:20`). Commercial use needs a commercial license
(`screenpipe@f9144333a:LICENSE.md:15` and `README.md:334`). That is a commercial trap
under the Role A gate. Source is public. The license is not OSI. Vendor/Fork is closed.

Capture is continuous. The README lists the accessibility tree, OCR, transcription,
speakers, keyboard input, and app switches (`screenpipe@f9144333a:README.md:143`).
Frames land in SQLite with `full_text`, `browser_url`, `app_name`, `window_name`, and
`full_text_redacted_at` on the same row
(`screenpipe@f9144333a:crates/screenpipe-db/src/write_queue.rs:3142`). The data
directory defaults to a `.screenpipe` folder under the user home, unless
`SCREENPIPE_DATA_DIR` is set
(`screenpipe@f9144333a:crates/screenpipe-core/src/paths.rs:10`). Pipes look for
`db.sqlite` in that directory
(`screenpipe@f9144333a:crates/screenpipe-core/src/pipes/mod.rs:1731`).

Window filters always drop `loginwindow` and `logonui`, then apply ignore and include
lists, and a URL policy can block a host
(`screenpipe@f9144333a:crates/screenpipe-screen/src/capture_screenshot_by_window.rs:274`
and `:327`). An empty filter set is a no-op
(`screenpipe@f9144333a:crates/screenpipe-screen/src/capture_screenshot_by_window.rs:316`).
So privacy at capture time is whatever list the person configured. The built-in list is
the lock screen.

Redaction is a second pass, and it is off until the person opts in
(`screenpipe@f9144333a:crates/screenpipe-redact/src/lib.rs:66`). The crate states why:
inline redaction would cost 200 to 500 ms per row and would stall when a remote
provider is down, so a background worker trails capture
(`screenpipe@f9144333a:crates/screenpipe-redact/src/lib.rs:14`). The worker overwrites
the source column and stamps `redacted_at`. After the update, the source is the
redacted text, and the original is gone
(`screenpipe@f9144333a:crates/screenpipe-redact/src/worker/tables.rs:6`). Regex runs
first. A remote Tinfoil enclave and an optional ONNX model are the AI fallback
(`screenpipe@f9144333a:crates/screenpipe-redact/src/lib.rs:34`). The README names the
same stack as "proprietary AI PII model"
(`screenpipe@f9144333a:README.md:147`).

The local query surface is real and wide. REST listens on localhost port 3030 and can
expose raw SQL (`screenpipe@f9144333a:README.md:301`). MCP is `npx screenpipe-mcp`
(`screenpipe@f9144333a:README.md:298`). Pipes are scheduled agents. Per-pipe YAML can
deny raw SQL and frames, enforced in code rather than in a prompt
(`screenpipe@f9144333a:README.md:290`). Cloud AI, sync, and team storage are separate
paths that can leave the machine (`screenpipe@f9144333a:README.md:305`).

Role A is Leave / Anti-pattern on the license alone, and the capture shape would still
fail: a queryable store holds raw screen text until an opt-in worker destroys the
original in place. Role B is Port pattern for three ideas only. Filter before the row
is inserted. Keep a redaction watermark that a reader can see. Deny raw SQL to an agent
with a server check. The daemon, the MCP package, and the commercial tree stay out.

### The other three, full census

meetily@2166bc6 is MIT (`meetily@2166bc6:LICENSE.md:1`). It is a Tauri desktop app. The
supported path is Rust plus a Next.js UI. The Python and FastAPI tree under `backend/`
is an unsupported legacy archive (`meetily@2166bc6:docs/architecture.md:45`). Audio is
mixed locally, Whisper or Parakeet transcribes locally, and SQLite holds metadata,
transcripts, and summaries (`meetily@2166bc6:docs/architecture.md:40`). The file is
`meeting_minutes.sqlite` in the app data directory
(`meetily@2166bc6:frontend/src-tauri/src/database/manager.rs:56`). The privacy policy
says audio is not transmitted, analytics are off until enabled, and a summary uses a
local model or a provider the person chose (`meetily@2166bc6:PRIVACY_POLICY.md:11` and
`:27`). The provider enum includes OpenAI, Claude, Groq, Ollama, OpenRouter, a built-in
model, and a custom OpenAI-compatible endpoint
(`meetily@2166bc6:frontend/src-tauri/src/summary/llm_client.rs:215`). Role A is Leave /
Anti-pattern: a desktop meeting app, and a cloud model can write the summary. Role B is
Port pattern: a meeting is a bounded session, the transcript stays in a local file, and
telemetry stays off until a person turns it on. The summary text is still model output.
It is not an accepted claim.

anarlog@4a4a63637 is MIT for the community tree (`anarlog@4a4a63637:LICENSE:1`). The
`enterprise/` directory is excluded from that grant and needs a commercial agreement
(`anarlog@4a4a63637:LICENSE.enterprise:5`). The app listens on the device, stores notes
and transcripts in local SQLite, and keeps recordings as local files
(`anarlog@4a4a63637:README.md:40` and `:104`). The database file is `app.db` under the
platform data directory, in a folder named `anarlog`, or `hyprnote` when only the legacy
folder exists (`anarlog@4a4a63637:crates/storage/src/global.rs:6` and `:23`).
Transcription can be on-device or a provider. Summaries can be a local model, the
person's own key, or optional Anarlog Cloud in the US
(`anarlog@4a4a63637:README.md:115`). CloudSync is on by default for Pro and can be
turned off (`anarlog@4a4a63637:README.md:95`). The `anarlog` binary is a CLI and a local
MCP server. It reads the desktop database, opens no port, and sends no meeting data to
Anarlog's servers (`anarlog@4a4a63637:README.md:122` and `:142`). Role A is Leave /
Anti-pattern. The enterprise tree is not MIT, the cloud path can hold summaries, and
the app is a desktop daemon. Role B is Port pattern: stdio MCP over a local database,
with the network path explicit and optional. A share sends the title, time,
participants, and summary, and the recording only if the person turns on sharing audio
(`anarlog@4a4a63637:README.md:107`).

yogurt@fdbe3d2 is MIT, copyright 2026 Frigade (`yogurt@fdbe3d2:LICENSE:1`). It records
microphone and call audio, transcribes with whisper.cpp or Apple SpeechAnalyzer, and
summarizes with a local model through llama.cpp (`yogurt@fdbe3d2:README.md:59`). The
store is `yogurt.db` in the Electron app-data directory joined with `Yogurt`
(`yogurt@fdbe3d2:app/src/main/paths.ts:7` and `app/src/main/index.ts:826`). Meetings,
timed segments, and notes are SQLite tables, with FTS5 over segment text and notes
(`yogurt@fdbe3d2:app/src/main/store.ts:250` and `:263`). The app goes online to download
models and to check for updates (`yogurt@fdbe3d2:README.md:21`). MCP access is off
until the person turns it on. Writes (filing, renaming, notes, recording, a few
settings) need a second toggle, "Let AI apps make changes", which defaults off. The
server cannot delete a meeting for good and cannot change privacy settings
(`yogurt@fdbe3d2:docs/README.md:67`). A connected agent may still send what it reads to
that agent's own model (`yogurt@fdbe3d2:docs/README.md:69`). Role A is Leave /
Anti-pattern: Electron, a local model writing the summary, no Workers fit. Role B is
Port pattern: default-deny for agent writes, a local file the person can back up, and a
meeting boundary rather than an always-on screen recorder.

### The boundary, stated as storage facts

`agent-record` writes a segment only after redaction, and a publication in this design
stores the pointer. omi can auto-store a memory whose character range is absent.
screenpipe inserts `full_text` first, and the redactor, when enabled, overwrites that
column later. meetily, anarlog, and yogurt bound capture to a meeting and keep a local
database, and each one still has a path where a model writes the summary or a cloud
copy. Plane 0 for this packet stays the scrubbed segment and the git objects we already
have. It does not become a continuous screen or wearable store.

## Prior Beep ground-truth ledger

### What survived and what failed in `goals/agent-memory-store`

The scoreboard is the imported Day 1 and Day 2 record. Every number below is the
scoreboard's own table. The spike code stayed in a throwaway repository and was not
imported (`beep-effect/goals/agent-memory-store/research/SOURCES.md:9`). The
plan that named the pass and kill bars was imported beside it
(`beep-effect/goals/agent-memory-store/research/2026-11-07-validation-spike-plan.md:1`).

What passed, and what the design kept:

- S1. Raw-slice projection held byte identity in 5168 of 5168 replays. Concurrent
  insertions read as deletions were 0 of 2618. mdast stringify was identical on 13.1%
  of `goals/**`. The write boundary stayed the raw slice
  (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:13`).
- S2. Tiered identity with abstention passed on a bounded false-continuation claim.
  The similarity tier may mint a candidate edge. It may not transfer a claim (same
  row).
- S10. Exact-hash dedupe removed 73.0 points of a 75.3% duplicate removal, with 1.78%
  false suppression (18 of 1010) at simhash threshold 2. Near-duplicate filters flag.
  They do not merge (same file, the S10 row).
- S15, partial. A sequenced Loro log committed 100000 of 100000. A shallow snapshot
  kept 1 of 18001 pre-frontier commit messages. Provenance stayed in the fact log
  (same file, the S15 row).

What the pre-registered bars killed:

- S5 killed the number 120. With truncation, 238 of 250 succeeded at n=100 and 3 of
  250 at n=200. Without truncation, 175 of 180 and 171 of 180 succeeded at n=1000.
  The paper's overlap score passed 83 of 120 with the target removed (same file, the
  S5 row).
- S7 killed a separate relevance stage. The admissibility gate took superseded lures
  from 36 of 41 to 0 of 41. A typed identity lookup inside the gate took the renamed
  residual from 10 of 57 to 0 of 57. Adding a relevance stage moved macro lure from
  26.3% to 26.8%. Qualifier near-miss was accepted 16 of 16 by every arm (same file,
  the S7 row).
- S9 killed counts in rank or gate. 823 of 1265 nodes with count at least 2 lost at
  least half their count once reads were excluded (65.06%). Count in rank cost 53.33
  points of update adoption at N=8. Count in the gate cost 61.67 (same file, the S9
  row).
- S14 killed the 95% auto-merge bar, and killed the plan's Loro fallback. Auto-merge
  was 125 of 159 (78.6%). Silent loss was 0 of 100, with 70 of 70 contested nodes
  held. Loro mashed 48 of 70 of those nodes. Real two-sided merges in history were 2
  of 70 (same file, the S14 row).
- S14b killed the 5% held-write bar. Held writes moved from 42 of 279 to 34 of 279.
  Writes with an actually held node were 26 of 279 (9.3%). Removing every same-node
  conflict by hand still left 16 of 279. Typed status fields resolved 10 of 10 with 0
  of 14 wrong. Per-op admission landed 1938 of 1977 operations (98.0%) (same file,
  the S14b row).
- S35 killed hash-as-stale. The hash caught 12 of 15 drifts that `lat` missed, and
  109 of 129 flags (84.5%) landed on claims that were still true. SCIP resolved 372
  of 373 `@beep/*` imports (same file, the S35 row).

The decision that landed from this, grilled and merged 2026-11-09 as `1e0b8c107c`,
states three rulings. The store's authority is a set-union log of immutable node
events. Markdown files, any CRDT document, and every index are projections. There is
no CRDT merge on agent write paths. Prevalence is an observation log and never a rank
or a gate (`beep-effect/standards/memory-architecture/04-decision-log.md:592` and
`:612`). Retrieval order, near-duplicate policy, and symbol liveness were left as
goal-packet criteria, not as decision-log law (same file, `:618`).

The checked-in replay of that admission bar reads a frozen fixture, not git. It pins
commit `3f0261b37a0`, expects 200 sessions, 275 writes, 275 captured, and 3364
operations, and asserts zero silent losses across history order and three seeds
(`beep-effect/packages/tooling/library/agent-memory-store/test/Admission.history-replay.test.ts:37`,
`:256`, and `:272`). The resolver budget it codes is the S14b figure, 26 held of
279 writes (same file, `:40`).

One limit is in the scoreboard itself. Every lane labelled its own fixtures. The
bounds say what n was. They do not report labeller agreement
(`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:53`).
Cross-encoder cost on that hardware was 3.4 s p50 per query for a 50-candidate pool
on 20 CPU threads (same file, `:54`).

### What survived and what failed in the memory standard

The 2026-07-08 research run scored six products for two roles and told later readers
that a product is a donor, a cache, or a projection, and is not the system of record
(`beep-effect/docs/agent-memory-infra/README.md:10`). The recommendation's hard-gate
table marked Graphiti, Cognee, TrustGraph, and Mem0 as donor or cache, and flagged
FalkorDB as SSPLv1 (`beep-effect/docs/agent-memory-infra/00-recommendation.md:37`).
All thirteen lanes, including the oracle, agreed that every candidate stored
model-derived content without source-span evidence or an acceptance lifecycle
(same file, `:78`).

The verified donor list, as that file wrote it:

1. Graphiti's edge contract: `valid_at`, `invalid_at`, `expired_at`, episode ids, and
   supersede-don't-delete (`beep-effect/docs/agent-memory-infra/00-recommendation.md:93`).
2. TrustGraph's provenance shell: three named graphs, PROV-O traces, and bounded
   retrieval knobs (same file, `:101`).
3. Cognee's projection ergonomics: a relational rollback ledger and an all-Postgres
   shape (same file, `:108`).
4. Mem0's extraction discipline: ADD-only automatic extraction, hash dedupe before
   insert, and no model-decided update or delete (same file, `:114`).
5. Smaller donors. Supermemory's document, chunk, and memory split. OriginTrail's
   lifecycle envelopes and fail-closed private-graph gates (same file, `:118`).

The oracle, GPT-5.5 Pro on 2026-07-08, picked TrustGraph as the Role A shape and
Cognee over Graphiti for Role B
(`beep-effect/docs/agent-memory-infra/oracle-deep-research.md:19`). The
recommendation refused to deploy TrustGraph. It kept the provenance model and dropped
the Cassandra and Pulsar footprint
(`beep-effect/docs/agent-memory-infra/00-recommendation.md:81`). It also corrected the
oracle on Cognee's weight: the full compose reserved 4 CPU and 8 GB for the API plus
2 CPU and 4 GB for MCP, and a lighter embedded stack existed only if that compose was
avoided (same file, `:175`). The doctrine sentence both sides kept is "No uncited LLM
output may cross the authority boundary" (same file, `:226`, and
`beep-effect/docs/agent-memory-infra/oracle-deep-research.md:25`).

The decision log then retired the runtimes in this order:

- 2026-04-15. Semantic memory, including Graphiti, is a managed cache. The landscape
  note says Graphiti degrades at scale, from first-party use
  (`beep-effect/standards/memory-architecture/03-saas-landscape-assessment.md:28` and
  `beep-effect/standards/memory-architecture/04-decision-log.md:347`).
- 2026-06-17. The code-intelligence body of work was a learning vehicle and had
  already been pruned. The standard is a framework. It is not a shipping roadmap for
  repo-memory (`beep-effect/standards/memory-architecture/04-decision-log.md:202`).
- 2026-07-08. No external memory service enters the product authority path. Cognee,
  bounded, is the sole always-on operator memory. Graphiti is read-only until the
  bitemporal port lands (`beep-effect/standards/memory-architecture/04-decision-log.md:156`).
- 2026-07-25. `goals/epistemic-bitemporal-edge-core` landed half-open valid and
  recorded intervals and `asOf(validAt, knownAt)`. Graphiti's operator deployment was
  retired. Product tables stay product authority. Operator memory stays operator
  tooling (`beep-effect/standards/memory-architecture/04-decision-log.md:111`
and `:116`).
- 2026-08-01. A Cognee projection of a product ledger is allowed only with a rebuild
  path, so Cognee being down loses the read and keeps the truth
  (`beep-effect/standards/memory-architecture/04-decision-log.md:98`).
- 2026-08-06. Cognee failed a shared-store bake-off: agent-scoped fragments,
  process-local locks, and a phone-home id. The operator role moved to basic-memory
  (AGPL-3.0, internal tooling only) and codegraph (MIT). Graphiti stayed retired
  because its ingestion requires a model, which breaks the keyless rule
  (`beep-effect/standards/memory-architecture/04-decision-log.md:30`).
- 2026-08-29. basic-memory and codegraph were removed. One Codex app-server held 32
  plus 32 live stdio frontends, about 8.1 GiB. File memory became the memory layer.
  Any successor starts as a fresh exploration with its own decision
  (`beep-effect/standards/memory-architecture/04-decision-log.md:371`
and `:378`).
- 2026-09-08 through 2026-10-28. Graft was wired as a regenerable code-graph cache,
  then hardened by removing its MCP server, then retired. The A/B was 54 headless
  runs over 9 read-only tasks in two matched worktrees. No correctness, cost, or
  token difference. Wall time was 27% higher (p=0.016). The agent chose graft in 13
  of 27 runs. The nightly deep refresh spent about three hours of model time per
  night (`beep-effect/standards/memory-architecture/04-decision-log.md:540`
and `:541`).

The 2026-07-08 "Cognee is the incumbent" sentence is history. The binding later
entries are file memory as the layer each agent reads, and the 2026-11-09 fact log
as the only sanctioned store shape if a store is built again.

### Archived measurements that later retirements already spent

These files are in git at `5ed33caf4fbd` and are not in the working tree. They are
included because the index points at them, and because their numbers are easy to
misread as a reason to bring a graph back.

- Effect v4 ingestion, 2026-02-22. Graphiti took 2,156 episodes (250 docs and 1,906
  functions) with 0 failures. The functions batch was 1,906 episodes in 3,854 s
  (`beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/effect-v4-knowledge-graph/outputs/p6-verification/report.md:5`
  and `:20`). That is a successful cache fill. It is not an authority result. The
  2026-07-25 retirement closed the runtime.
- FalkorDB publication. Direct `GRAPH.QUERY` saw 67 nodes and 151 edges, of which 5
  were episodic. MCP reads (`get_episodes`, `search_nodes`, `search_memory_facts`)
  returned empty while the database held the rows
  (`beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/agentic-codebase-ast-kg-enriched-with-jsdoc/`
  `outputs/p5-falkordb-ingestion/graphiti-publication-verification.md:7`
  and `:13`). A read MCP that is empty while the store is full is a paid lesson for
  any later graph projection.
- Ablation, 2026-02-28. One task, `apps_web_p4_token_01`, two runs per condition,
  eight runs total. Hybrid AST and JSDoc succeeded 2 of 2. Baseline, semantic-only,
  and AST-only succeeded 0 of 2. Median cost rose from 0.4246 to 0.5787 USD. The
  rollout marked G03 task-success delta as +100.00 percentage points and G06 cost as
  a failing monitor-only gate at +36.30%
  (`beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/jsdoc-ast-kg-agent-impact-readiness/outputs/p4-ablation-benchmark.md:42`
  and `:53`, and `beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/jsdoc-ast-kg-agent-impact-readiness/outputs/p5-rollout-decision.md:9`
  and `:34`). The GO was one task and a waived cost gate. The 2026-06-17 and
  2026-08-29 entries closed that track.
- Palantir ontology verification, 2026-02-20. Data-source coverage was 202 of 416
  episodes (49%), which the report attributes to Graphiti's model deduplicating
  during async processing. Deep queries were useful on 6 of 8
  (`beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/reverse-engineering-palantir-ontology/outputs/p7-verification/report.md:15`
  and `:17`). A model that drops episodes while ingesting is mutating the record.

### What the other named packets proved, and what they left open

Semantica canary, C0, C1, and C2, all passed a full-manifest live run and a
cache-only replay with equal report digests. The packet is `completed-retained`
(`beep-effect/goals/semantica-canary/README.md:53`).

- C0, 2026-08-30. 25 W1 papers and 9 F1 fixtures, 34 documents, 0 unexpected
  degradations, 0 failed anchors. Live and replay digest
  `7d1918096fc2ae893b9257a0a84aeb7def1cad7bf8f4d5c8add13c660faf210a`. The three frozen
  relation papers emitted 10, 9, and 9 hosted relation claims. Input and Extraction
  verdicts were written after that gate
  (`beep-effect/goals/semantica-canary/history/p2-c0-r2.md:16` and `:52`).
- C1, 2026-08-31. The same 34 documents projected to 4,837 embedded chunks and 44,406
  RDF quads. Full live and replay digest
  `90bf21c551bb764c2e07a1985929a54c7e185ce01e7933436cc2b65c63551510`. Embeddings were
  frozen at 1,536 dimensions, model `text-embedding-3-small`, revision
  `text-embedding-3-small@2024-01-25`. A cache miss offline fails typed. Dropping and
  rebuilding the projections reproduced the ordered neighbours and the SPARQL rows
  (`beep-effect/goals/semantica-canary/history/p3-c1-r2.md:22` and `:55`).
- C2, 2026-08-31. Six RDFS rules and one SKOS rule. 44,416 asserted statements,
  44,424 in the closure, 8 derived events. Live and replay digest
  `2a2089eacaa7f341649b6e1d86991fda526f5d9708e9eaa1f4e9d06e0533b5d1`. Cold start 1,183
  ms live, interactive p95 7 ms, both inside the bars (under 5,000 ms and under 100
  ms). A crash probe killed the process after the ledger commit and rebuilt the same
  projection digest `a56ba96c539095c3dcccfa883b736aac4ddceaf5caf7c03fcb29420476b7db1b`
  (`beep-effect/goals/semantica-canary/history/p4-c2-r2.md:24` and `:77`). EYE checked
  the committed oracle and is absent from the runtime layer (same file, `:56`).

What C2 did not do: it did not start the storage-inversion or reasoning-spike
successors (`beep-effect/goals/semantica-canary/history/p4-c2-r2.md:90`). The canary
proved replay identity of a lab projection. It did not prove a product retrieval
stack.

TrustGraph documentation ontology. Local structural verification recorded 641 quads
and SHACL conformance. The live TrustGraph put, get, and delete round-trip is
won't-do, because no TrustGraph instance was running
(`beep-effect/goals/trustgraph-doc-ontology/README.md:14` and
`beep-effect/goals/trustgraph-doc-ontology/SPEC.md:18`). The provenance shell remains
a donor shape. The server was not shown to round-trip.

Text-knowledge stack rebuild, 2026-11-08. The diagnosis that still binds a later
evidence span: the live extraction path can drop the source digest at the first
handoff, invent a confidence of 1 where none was supplied, and project a claim to RDF
without the evidence
(`beep-effect/goals/text-knowledge-stack-rebuild/research/2026-11-08-rebuild-report.md:68`).
The identity rule the report adopts is occurrence-first. A quote checks that a string
is present. A range says which occurrence it is (same file, `:189`). The 2026-11-09
agent-memory decision points span anchoring at that occurrence preimage
(`beep-effect/standards/memory-architecture/04-decision-log.md:623`).

Knowledge workspace, capture dated 2026-07-14. The picture is an append-only event
journal, with every visible graph as a rebuildable projection
(`beep-effect/explorations/knowledge-workspace/CAPTURE.md:9`). The same note says the
old package names, file paths, and database layout are not carried (same file, `:50`).
This packet already dropped a hand-built journal because the domain library gives one
per instance (`design/01-architecture.md` section 10). That matches the capture's
"do not revive the old layout" line.

Knowledge endgame, 2026-10-09, with an editor's note of 2026-10-21. The note says the
file is raw research, not a decision, and that a SQLite plus FTS5 code index over
stdio MCP is the codegraph design removed on 2026-08-29. A new code index needs a
decision-log entry first
(`beep-effect/explorations/knowledge-endgame/research/2026-10-09-agent-native-documentation-endgame.md:3`
and `:32`). The body's preferred split, TypeScript and Markdown as the source and
HTML, Markdown, and JSON-LD as generated projections (same file, `:48`), is compatible
with this packet's later export gate. It is not a pilot deliverable. The body's
request for a hand-written Turtle T-box is the thing the editor's note flags as a
second writer (same file, `:31`).

Agent-memory tiers brief. The scope line separates product memory from operator
memory (`beep-effect/explorations/agent-memory-tiers-bitemporal-edges/BRIEF.md:3`).
The job is two answers for one fact: what was valid at a time, and what the system
knew at a time (same file, `:21`). `asOf(validAt, knownAt)` is the read (same file,
`:64`). Rejected gate verdicts stay as durable dispositions (same file, `:55`). The
brief's storage sketch uses a half-open `validTo`. This packet's D09 uses a start and
no end, with Changed or Refuted as the correction. Both keep the two clocks. The
interval representation is a recorded difference, and D09 already says an end date
waits for a new decision. This lane does not reopen it.

Auto-ontology comparison, snapshot 2026-11-03, scope settled 2026-11-06. Status is
research complete and experiments unstarted
(`beep-effect/explorations/auto-ontology-comparison/RESEARCH.md:4`). The decision in
that file is to keep Beep's architecture and to refuse both a wholesale adoption and
an Ossie bridge as the next commitment (same file, `:8`). Nine proposed experiments
are listed with acceptance criteria and were not run (same file, `:57`). Kimi produced
no assessment. Muse was skipped (same file, `:18`). Nothing in that file licenses an
ontology import in the pilot.

### Cross-check against D01 through D32 and `design/01` through `design/06`

Aligned, and strengthened by a measurement:

- D01 and `design/06` already leave Graphiti, Zep, Mem0, CRDTs, sync engines,
  vectors, and DuckDB until a gate. The scoreboard and the retirement dates are the
  measurements behind that leave list (`design/06-build-vendor-and-phased-plan.md`
  section 1, the leave row).
- D08. The publication is the state, and a disagreeing plan raises a challenge. That
  matches the 2026-07-25 boundary: product tables are the authority, and a projection
  is not (`beep-effect/standards/memory-architecture/04-decision-log.md:124`).
- D09. Two clocks, `validFrom` and `recordedAt`, match `asOf(validAt, knownAt)` in
  the tiers brief. The pilot's open-ended versions are the representation D09 chose.
  Beep's landed epistemic port used half-open ends. Both answer the same two
  questions. This lane does not treat the half-open form as a defect in D09.
- D10. A publication holds fields and a closed reason, and the model's sentence stays
  out. That is the 2026-07-08 authority sentence, applied to a goal step. S35 adds a
  sharpening: a hash mismatch marks "re-verify", and it does not by itself drop the
  claim. `FileDigestAtHead` failing should raise a challenge, which the design
  already does, and should leave the published version in place until a person
  accepts the challenge.
- D11. One support set of labelled pointers matches occurrence-first identity. A
  quote is a check. The range is the identity. omi's optional `char_start` is the
  shape D11 already refuses, because a pointer without a span is not in the closed
  `Pointer` union.
- D12 and D13. A Cleared or a Refuted from an agent carries a probe that holds. That
  is the admissibility gate from S7: a typed check removes a stale rival, and a
  second relevance model is not required for the pilot.
- D14. Propose on the CLI, MCP stays read-only. The 2026-08-29 removal and the
  2026-09-09 graft hardening both followed stdio MCP processes that outlived the
  conversation. A read-only MCP that is invoked when an agent asks is the smaller
  surface those entries ended on.
- D15. Agents read a work item when they ask. Nothing is injected at session start.
  The 2026-07-08 recommendation recorded that the Cognee auto-recall hook injected
  zero relevant memories for prompts about this very stack
  (`beep-effect/docs/agent-memory-infra/00-recommendation.md:187`). The graft A/B is
  the later paired measurement: wiring a helper in did not improve correctness.
- D18 and D19. Queue age and minutes are recorded, and a cap waits. Per-agent numbers
  stay off the pulse. S9 says a count that enters a rank or a gate changes which
  update survives. `GetReviewMeasures` can display counts. Those counts stay off the
  as-of fold and off any retrieval score.
- D20. The pilot has no offline queue. The meeting apps' local SQLite files are the
  evidence that a disconnected store is a product of its own, with its own sync and
  share switches. That is the later gate D20 already names.
- `design/01` section 10. Instances are the store of record, and D1 tables rebuild.
  S1's 5168 of 5168 byte-identical replays, and C1's drop-and-rebuild, are the same
  rule measured on two earlier corpora.

Where a Beep measurement changes the later gate, and does not change a decision:

- Keyword or vector retrieval waits on a measured miss rate (`design/01-architecture.md`
  section 11). S7's near-miss stratum, 16 of 16 accepted, is the miss the gate has
  to be able to see. A vector index that cannot tell a qualifier change from a match
  does not pass that gate. C1 shows an embedding projection can be rebuilt. It does
  not show that the projection should rank claims.
- The February 2026 hybrid-graph GO does not strengthen a retrieval gate. Two runs of
  one task, with the cost gate waived, were followed by removal of the graph tooling.
- Auto-ontology's unstarted experiments do not strengthen the ontology export gate.
  PROV-O and JSON-LD stay behind the "a non-model reader admits it" gate already in
  section 11.
- D11's open fact, whether `agent-record` can name the session that wrote a commit,
  is still open in `design/01` section 12. None of the five capture tools names a git
  commit's agent session. They do not close that fact.

No D01 through D32 reversal follows from this lane. The decisions already match the
retirements. The work that remains is to measure Goal 3 the way the scoreboard was
measured, and to keep Plane 0 on the pointer boundary the capture tools do not keep.

## Donor blueprints (Pilot vs Later Gates)

### 5a. Candidate pilot changes (Goal 1-3)

No `supersedes:` reversal. The thirty-two decisions stand. The half-open intervals in
the epistemic port, the February graph GO, and the meeting apps' local databases are
not reasons to reopen D09, D14, D15, or D20.

Non-reversing refinements:

- Goal 3's paired run should copy the scoreboard's method, and the graft A/B's
  shape. Write the rescue definition, the regression definition, and the kill bar
  before the twenty tasks run. One arm is memory-off. One arm is read-on-request, the
  D15 surface, and not a session-start injection. Record correctness and time. The
  kill is the one D15 already states: the run counts more rescues than regressions,
  or the session-start list stays off. The scoreboard's one-labeller limit means the
  labels for those twenty tasks are fixed in the history note before anyone scores
  the arm (`design/06-build-vendor-and-phased-plan.md` Goal 3, "twenty task
  outcomes").
- Goal 2's `EvidenceReader` for `SessionSegment` reads the scrubbed segment and
  returns `EvidenceNotFound` when the segment is absent. It does not open a raw
  harness database. That is the pointer rule already in the entity model. The host
  test should use a planted secret the way `agent-record` step 3 does, and show the
  excerpt the person opens has the replacement, not the secret.
- Goal 1 stays in memory, with the fifty-four tests already ordered. Nothing from
  omi, screenpipe, or the retired graph runtimes adds a package, a service, or a
  test to Goal 1.
- `GetReviewMeasures` displays counts. No probe, fold, or queue ordering reads those
  counts. That keeps S9's kill inside D18 and D19 without a new decision.

### 5b. Later-gate blueprints (Planes 0-5)

Plane 0, when a gate opens it. Bytes are content-addressed. A span names its unit and
has a start before its end. Redaction finishes before any reader, including the
proposer, can see the row. A claim stores the pointer and the digest. omi's optional
character offsets, and screenpipe's insert-then-overwrite, are the two shapes the
gate refuses. The meeting tools show the only ambient shape that stayed local by
default: one meeting, one database, capture stops when the call stops. Even that
shape keeps model summaries on the far side of the authority line.

Plane 1 and Plane 2. Deterministic projections rebuild from the log. C1's
drop-and-rebuild, S1's byte identity, and the admission replay's
`exportMatchesDisk` check are the three proofs already paid for. A code graph, if
anyone proposes one, starts with a new decision-log entry, which is what the
knowledge-endgame editor's note requires after the 2026-08-29 removal. The graft A/B
is the baseline that proposal has to beat.

Plane 3. Bitemporal claims stay the publication versions. Graphiti's edge fields are
the donor the 2026-07-25 port already absorbed. FalkorDB stays flagged SSPLv1. A
projection may cache a version. It does not accept one.

Plane 4. Reads stay on demand. The empty MCP read during the FalkorDB publication,
and the Cognee hook that injected nothing, are the two reasons a governed read is a
query the agent asks, with the server filling labels and probe answers.

Plane 5. Background improvement stays outside the accept path. Mem0's ADD-only
discipline is the donor if a later extractor proposes candidates: the model may add a
candidate, and it may not update or delete an accepted version. screenpipe's PII
model is a remote or local classifier over text that is already stored. It is not a
pattern for Plane 5, because the text should not be stored raw in the first place.

Local-capture plugins, Role B only. If an operator tool is ever wired, the yogurt
rule is the one to copy: the server is local, reads are a separate switch from
writes, and writes default off. anarlog's stdio MCP, which opens no port, is the
transport. screenpipe's per-pipe denial of raw SQL is the capability check. None of
that enters `apps/model`.

Admission replay, for any later memory store, and as the method for Goal 3. Freeze
the corpus. Pin the construction rule before scoring. Assert zero silent loss.
Publish the held rate. Say who labelled. The checked-in replay at
`beep-effect/packages/tooling/library/agent-memory-store/test/Admission.history-replay.test.ts:263`
is the template.

## Anti-patterns and already-paid lessons from Beep history

A later design refuses each of these, because Beep already paid for the lesson or
because the capture source shows the failure mode.

1. Running Graphiti, Cognee, basic-memory, or codegraph as an always-on memory
   service. Each was installed, and each was removed or retired on the dates in
   section 4.
2. A CRDT merge on an agent write. Loro mashed 48 of 70 contested nodes while
   compare-and-set held all 70, with zero silent loss.
3. A prevalence count inside a rank or a gate. S9 measured 53.33 and 61.67 points of
   update-adoption loss.
4. Treating a span-hash mismatch as "this claim is stale" and dropping it. S35 found
   84.5% of such flags still true. The signal is "re-verify".
5. A relevance stage stacked on a cross-encoder plus an admissibility gate. S7
   measured no gain, and a worse macro lure.
6. A 120-item competitor budget taken from the truncation paper. S5 reproduced the
   cliff only when the question was cut.
7. Injecting memories at session start. The Cognee hook returned nothing relevant on
   the memory-stack prompts, and D15 already waits for a paired run.
8. One stdio MCP process per conversation with no reaping. That was 32 plus 32
   frontends and about 8.1 GiB, and it is why basic-memory and codegraph left.
9. A code graph as a memory layer after the graft A/B. No correctness gain, 27%
   slower, retired 2026-10-28.
10. Auto-storing a model extraction as the accepted memory. omi's
    `auto_store_allowed` defaults true. Mem0's donor pattern is ADD of a candidate,
    and this packet's accept path is a passkey ruling.
11. Inserting raw capture text and redacting it later by overwriting the source.
    screenpipe's worker is off by default, trails the insert, and then destroys the
    original. `agent-record` replaces the secret before the segment exists.
12. An evidence span whose start and end are optional. omi's `EvidenceSpan` allows
    that. This packet's `Span` does not.
13. Vendoring screenpipe. The commercial license blocks it. Porting a filter idea is
    the furthest Role B goes.
14. Treating anarlog's `enterprise/` tree as MIT. The enterprise notice says it is
    not.
15. Inventing a confidence of 1 when the extractor supplied none. The text-knowledge
    rebuild found that on the lab extraction boundary. Publications in this packet
    have no confidence field.
16. Promoting a projection to authority. Cognee, embeddings, D1 read models, and a
    graph cache are in this class. The 2026-08-01 entry and C1's rebuild are the
    paired statements: lose the projection, keep the ledger.
17. Citing the February 2026 hybrid GO as evidence that a knowledge graph helps
    coding agents. The cohort was one task, two runs, and a waived cost gate, and
    the tooling was later removed.
18. Trusting an MCP read as proof the store is empty. FalkorDB held 67 nodes and 151
    edges while the MCP reads returned empty.
19. Letting a model dedupe the episode log. The Palantir verification recorded 202 of
    416 episodes after Graphiti's async dedupe, and called the loss a cleaner graph.
20. Starting the auto-ontology experiments, or an Ossie bridge, as if that dossier
    had run them. It says they are unstarted.
21. Reviving the deleted knowledge-workspace package layout, or a hand-written Turtle
    file as a second writer of the ontology. Both notes say the generated projection
    is the copy.
22. Copying a meeting summary into a publication. meetily, anarlog, and yogurt all
    store model summaries next to the transcript. D10 keeps that prose off the
    accepted version.

## Sceptic claim ledger (L14-01 .. L14-20)

Each claim is falsifiable from the cited line. A miss on the line, or a different
number there, drops the claim.

- L14-01. S1 held byte identity on 5168 of 5168 replays and read 0 of 2618 concurrent
  insertions as deletions.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:13`
- L14-02. S14 held 70 of 70 contested nodes with 0 silent losses in 100 runs, and
  Loro mashed 48 of 70 of the same nodes. Real two-sided merges were 2 of 70.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:17`
- L14-03. S14b left 26 of 279 writes with a held node (9.3%). The 5% bar was
  unreachable on that trace, and per-op admission landed 1938 of 1977.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:21`
- L14-04. S9: 823 of 1265 nodes lost at least half their count without reads. Count
  in rank cost 53.33 points, and count in the gate cost 61.67, at N=8.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:19`
- L14-05. S10 exact-hash removal was 73.0 points inside a 75.3% duplicate removal,
  with false suppression 18 of 1010 (1.78%) at simhash threshold 2.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:20`
- L14-06. S5: with truncation, success fell from 238 of 250 at n=100 to 3 of 250 at
  n=200. Without truncation, 175 of 180 succeeded at n=1000. The 120 figure did not
  survive.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:15`
- L14-07. S7's added relevance stage moved macro lure from 26.3% to 26.8%. Qualifier
  near-miss was accepted 16 of 16 by every arm.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:16`
- L14-08. S35: 109 of 129 hash flags (84.5%) landed on claims still true. The hash is
  a re-verify signal.
  `beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:22`
- L14-09. On 2026-11-09 the decision log made the fact log the sole authority, barred
  CRDT merge on agent writes, and barred prevalence from rank and gate.
  `beep-effect/standards/memory-architecture/04-decision-log.md:592`
  and `:612`
- L14-10. Graphiti's operator deployment was retired on 2026-07-25 because the
  bitemporal port had landed, and product tables were kept off the operator-memory
  path.
  `beep-effect/standards/memory-architecture/04-decision-log.md:116`
- L14-11. On 2026-08-06 Cognee lost the operator role. basic-memory was recorded as
  AGPL-3.0, and Graphiti stayed retired because ingestion requires a model.
  `beep-effect/standards/memory-architecture/04-decision-log.md:30`
- L14-12. On 2026-08-29 basic-memory and codegraph were removed after 32 plus 32
  stdio frontends, about 8.1 GiB, under one Codex app-server.
  `beep-effect/standards/memory-architecture/04-decision-log.md:371`
  and `:378`
- L14-13. Graft was retired on 2026-10-28 after 54 runs, no correctness gain, and
  wall time 27% higher at p=0.016.
  `beep-effect/standards/memory-architecture/04-decision-log.md:540`
  and `:541`
- L14-14. The checked-in history replay expects 200 sessions, 275 writes, and 3364
  operations on commit `3f0261b37a0`, and asserts an empty loss list.
  `beep-effect/packages/tooling/library/agent-memory-store/test/Admission.history-replay.test.ts:256`
  and `:272`
- L14-15. Semantica C2 live and replay shared digest
  `2a2089eacaa7f341649b6e1d86991fda526f5d9708e9eaa1f4e9d06e0533b5d1`, with 44,416
  asserted statements, 8 derived events, cold start 1,183 ms, and interactive p95
  7 ms.
  `beep-effect/goals/semantica-canary/history/p4-c2-r2.md:24`
- L14-16. The TrustGraph documentation ontology recorded 641 quads and SHACL
  conformance. The live config round-trip is won't-do.
  `beep-effect/goals/trustgraph-doc-ontology/README.md:14`
- L14-17. omi is MIT. Its backend diagram names Firestore as the database. Memory
  `auto_store_allowed` defaults true, and `EvidenceSpan.char_start` is optional.
  `omi@53940ec4de:LICENSE:1` and
  `omi@53940ec4de:backend/utils/memory_ingestion/models.py:540` and `:557`
- L14-18. screenpipe's license is commercial. The default data directory is a
  `.screenpipe` folder under the user home. Redaction defaults off, and the worker
  overwrites the source column.
  `screenpipe@f9144333a:LICENSE.md:1` and
  `screenpipe@f9144333a:crates/screenpipe-redact/src/lib.rs:68` and
  `screenpipe@f9144333a:crates/screenpipe-redact/src/worker/tables.rs:6`
- L14-19. meetily is MIT and stores `meeting_minutes.sqlite` in the app data
  directory. Its summary providers include OpenAI and Claude. anarlog's community
  license is MIT, and `enterprise/` is not.
  `meetily@2166bc6:frontend/src-tauri/src/database/manager.rs:56` and
  `meetily@2166bc6:frontend/src-tauri/src/summary/llm_client.rs:216` and
  `anarlog@4a4a63637:LICENSE.enterprise:6`
- L14-20. yogurt is MIT, opens `yogurt.db` under its app-data directory, and keeps
  MCP writes off until a second settings toggle. The February 2026 hybrid-graph GO
  rested on 2 of 2 successes for one task, with median cost up 36.30% and that cost
  gate monitor-only.
  `yogurt@fdbe3d2:app/src/main/index.ts:826` and
  `yogurt@fdbe3d2:docs/README.md:67` and
  `beep-effect@5ed33caf4fbd:`
  `specs/completed/completed/jsdoc-ast-kg-agent-impact-readiness/outputs/p5-rollout-decision.md:34`

Nothing in this lane was executed. The figures are the files' figures. The five
checkouts were read at the revisions in the scorecard. No package was built, and no
decision file was edited.
