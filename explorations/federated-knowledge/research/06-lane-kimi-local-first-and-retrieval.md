---
type: Research
title: "Lane report, Kimi K3.1 Pro: local-first and retrieval"
description: "Offline and sync, local stores, capture from agent sessions, retrieval and a build, vendor or drive table. The lane's own report, unedited and unchecked here; report 07 says which of its claims held."
---

# KIMI lane: local-first operation, capture, retrieval, and vendoring

## Verdict

Build the pilot around authoritative commands, not replicated knowledge state. Personal drafts and queued intents belong in SQLite; accepted proposals, decisions, publication heads, receipts, and outbox entries belong in one transaction per team scope. CRDTs solve a different problem from choosing which reviewed assertion may be published. DuckDB and Parquet should remain disposable analytical projections, not the journal. Agent sessions should call an explicit, typed `propose_claim` MCP tool; hooks and native transcripts supply evidence, not silent publication. The pilot needs scoped reads, exact anchors, and current-policy checks, not embeddings, graph retrieval, or background extraction. Markdown and JSON-LD are exports; an edit becomes a new proposal only through an authenticated action against a base revision. Offline encryption can protect controlled copies at rest and make future decryption harder, but cannot revoke plaintext already viewed or exported. The largest unresolved risk is the real cross-stream commit boundary, not retrieval quality. Reuse the owned text/epistemics ports when they land; do not make the pilot wait for 36 packages and their connector estate.

## Answers A to E

### A. The single most damaging flaw

The documents make the right invariant—one authoritative commit for acceptance, publication, receipt, and outbox—but allow a host whose actual Alchemy/Durable Object arrangement has not been shown to provide it. A per-work-item actor cannot atomically advance the proposal stream, publication stream, scope position, and both events. A failed experiment here produces competing accepted truths and corrupt history, not a slower prototype. Make the real transaction and suppression fence the first host qualification, before UI or retrieval work (`capture/03-Module-Design.md:49-62`, `capture/08-Architecture-Reference.md:55-57`).

### B. What I would delete from the pilot

Delete dense and graph retrieval, automatic fact extraction, full PROV-O, editable Obsidian round-tripping, organization rollups, and dreaming. Also delete lexical search until a named user question cannot be answered by `GetWorkItemHistory`, `ListOpenBlockers`, and `OpenEvidence`. Keep only read-only Markdown and JSON-LD parity as a small goal-three projection. The fixed `0.4 graph + 0.4 BM25 + 0.2 dense` formula is a paper-specific implementation detail, not an architecture requirement (`capture/federated-agent-knowledge-architecture.md:98-101`).

### C. What the pilot cannot ship without

A real path from an enrolled agent session or PR to a **separately released, team-readable `SourceRevision`**, with an authenticated principal, exact bytes/digest, selectors, and a working evidence open. The schemas already describe this boundary, but the first implementation must actually cross it. Without that path, T-17 is only an in-memory event-sourcing demonstration. A second write MCP service must own it; the existing briefing MCP is intentionally read-only (`goals/agent-briefings/SPEC.md:25-31`, `packages/agent-briefings/host/src/Witness.mcp.ts:18-36`).

### D. Product requirements when Benjamin is contributor, reviewer, and lead

Self-acceptance is a correctness checkpoint, not independent social proof. Replace “second person accepts” with “Benjamin inspects the exact released wording and evidence before publishing”; preserve two identities only in fixtures to prove authorization. Do not measure team adoption, unassigned reviews, or an 80%-in-two-days reviewer SLA as though a team existed. Measure repeated time to a correct evidenced answer, agent proposals accepted or corrected per review minute, stale/wrong publications caught, and whether the pulse changes an action. Show one queue labeled **Needs review**, **Queued offline**, **Conflict**, and **Published**, rather than contributor/reviewer/lead personas. Do not silently downgrade the rule to agent self-ratification: an agent proposes, Benjamin decides.

### E. First three goals and definitions of done

1. **Domain and in-memory contract.** Write schema-first values, events, commands, pure projections, and named reads. Done when hosted CI proves T-17’s four time cases, UTF-16/code-point anchors, duplicate command IDs, stale bases, terminal withdrawal, alternative support sets, and two-scope/two-identity denial. No host, search, app, RDF, or extraction.
2. **Real authority, local outbox, CLI, and write MCP.** Implement one-scope Durable Object transaction, SQLite local queue, source release, and explicit agent proposal. Done when hosted integration tests kill and restart the host, race two accepts, replay after a lost reply, redrive duplicate outbox entries, expire offline intents, and prove revoked evidence is absent from reads. One synthetic released session becomes a pending proposal through MCP and a human publishes its correction through the CLI.
3. **`apps/knowledge` review queue and pulse plus exports.** Done when one real scrubbed agent/PR case completes propose → review → publish → backdated correction; the app shows queued versus accepted state, distinct item counts, coverage and last sync; denied identities cannot open evidence; Markdown and JSON-LD agree at a checkpoint; cold replay equals incremental output; and the named-laptop p95 target is measured. Editable Obsidian, search, and more scopes remain gated.

## Findings on the documents

### 1. The local engine is split by authority, not by fashion

**Claim:** the seed recommends “Unified embedded DuckDB local snapshot” for bitemporal facts and hybrid search (`capture/federated-agent-knowledge-architecture.md:289-296`), while the review correctly makes SQLite only a candidate (`capture/federated-agent-knowledge-architecture-review.md:94-100`). **Checked:** DuckDB permits one read-write process, with writer threads inside it, not independent laptop processes; SQLite WAL permits readers with one writer and short atomic commits ([DuckDB concurrency](https://duckdb.org/docs/stable/connect/concurrency), [SQLite WAL](https://www.sqlite.org/wal.html)). **Do:** use SQLite for local journal/outbox and one scope DO for shared commits; retain DuckDB/Parquet for rebuildable reads. Do not split one logical commit across SQLite and DuckDB.

### 2. Alchemy supports the desired intent model, not generic local-first sync

**Claim:** the vault says offline ratifications can queue with forever receipts and local optimistic rendering (`capture/agent-knowledge-vault.md:779-790`). **Checked:** Alchemy’s own local-first example persists unacknowledged intents, replays them in order, and treats rejection as conflict; repository research explicitly says it has no aggregate sync engine, device-authoritative merge, or generic pending helper (`explorations/alchemy-domain/research/concepts/local-first.md:91-115`, [Alchemy local-first](https://alchemy.run/domain/local-first/)). **Do:** retain the outbox, but add a declared maximum offline/retry age, expired-outcome UX, and server recheck. “Forever” is not a queue-retention policy.

### 3. The scope of “100% offline” is too broad

**Claim:** “Reads, Search & Coding Context … 100% offline” (`capture/agent-knowledge-vault.md:548-553` and `:779-788`). **Checked:** the existing Witness adapter downloads a complete authorized generation over HTTP before constructing its DuckDB file (`packages/agent-briefings/host/src/WitnessRead.adapter.ts:45-95`), and DuckDB FTS/VSS extensions may need installation, while persistent HNSW has crash-recovery warnings ([FTS](https://duckdb.org/docs/2.0/core_extensions/full_text_search), [VSS](https://duckdb.org/docs/2.0/core_extensions/vss)). **Do:** promise only pre-materialized scopes with `generation`, `policyEpoch`, and `lastVerifiedAt`, with essential assets prestaged. Anything else is unavailable, not silently current.

### 4. Frontmatter is not an authenticated approval

**Claim:** changing `status: proposed` to `status: ratified` emits a human-attributed ratification (`capture/agent-knowledge-vault.md:236-244` and `:751-757`). **Checked:** the architecture elsewhere correctly says filename, actor labels, and YAML confer no authority (`capture/08-Architecture-Reference.md:61-64`). Obsidian Sync may duplicate text or formatting during automatic merges ([Obsidian conflicts](https://obsidian.md/help/Obsidian%20Sync/Troubleshoot%20Obsidian%20Sync)). **Do:** never map a watched status field directly to `AcceptProposal`. An explicit CLI/UI action must bind actor, exact file bytes, base cursor, and a fresh review.

### 5. The Witness snapshot is useful evidence infrastructure, not an offline authority

**Claim:** reuse Witness/DuckDB and briefing surfaces when scope-safe (`capture/08-Architecture-Reference.md:31-35`). **Checked:** the host supplies exactly two read-only tools (`witness_sql`, `get_briefing`), downloads an authorized generation into a private temporary directory, and requires restart when the generation changes (`packages/agent-briefings/host/src/Witness.mcp.ts:18-56`, `WitnessRead.adapter.ts:33-39,93-110`). The goal expressly excludes writes and agent-authored notes (`goals/agent-briefings/SPEC.md:25-31`). **Do:** reuse native evidence and read patterns, but create a separate proposal service and never expose privileged ad hoc SQL as the new knowledge API.

### 6. Native agent capture already covers several harnesses, but not Kimi and not claim admission

**Claim:** connect existing source/agent-record conventions and add harnesses one at a time (`capture/01-Package-Proposal.md:71-76`). **Checked:** repository history documents native Codex SQLite stores and rollout ordinals, Grok `updates.jsonl`, and T3 SQLite change sequences (`goals/agent-record/history/2026-12-03-codex-capture.md:8-20`, `grok-capture.md:8-17`, `t3-code-capture.md:8-22`). Kimi stores `agents/*/wire.jsonl` plus request traces ([Kimi data locations](https://www.kimi.com/code/docs/en/kimi-code-cli/configuration/data-locations.html)). **Do:** add a Kimi source adapter later through the same enrollment/redaction/receipt contract; do not make a neutral transcript or turn completion the admission rule.

### 7. A Stop/SessionEnd hook is not a reliable fact boundary

**Claim:** out-of-band distillation should detect a resolved non-trivial problem and extract it (`capture/agent-knowledge-vault.md:108-116`). **Checked:** Codex `SessionEnd` can be delayed until idle and does not run for subagents; Kimi has unload cases that do not emit SessionEnd; Claude transcript format is internal and can change ([Codex hooks](https://developers.openai.com/codex/hooks), [Kimi hooks](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/hooks.html), [Claude sessions](https://code.claude.com/docs/en/sessions)). **Do:** capture continuously and require an intentional typed tool call with evidence. A stop is only a candidate-processing hint.

### 8. The fixed retrieval recipe is not justified for the pilot

**Claim:** strong graph/BM25 and weak dense weights, temporal bonuses, and intent gates belong in Plane 4 (`capture/federated-agent-knowledge-architecture.md:98-101`). **Checked:** SodaMem reports those weights with best-of-three, self-graded results and excludes ingest/judge cost ([SodaMem](https://arxiv.org/html/2608.08055v1)); PULSE shows explicit state raises F1 from 66.9 to 78.1 over the same gold evidence ([PULSE](https://arxiv.org/html/2611.28374v1)). **Do:** implement deterministic state and scoped reads first. Tune retrieval only on a held-out repository workload, not borrowed coefficients.

### 9. Event sourcing does not “directly resolve” semantic-memory failure

**Claim:** “Why Event Sourcing Directly Resolves The Price of Meaning” (`capture/agent-knowledge-vault.md:246-254`). **Checked:** the paper’s theorem concerns semantically continuous kernel-threshold memories under explicit assumptions; exact episodic records are outside that class, but event history says nothing about whether a passage entails a claim or remains applicable ([The Price of Meaning](https://arxiv.org/html/2603.27116v1)). STALE shows that models can accept outdated premises even when newer evidence exists ([STALE](https://arxiv.org/html/2605.06527v1)). **Do:** preserve exact records, then test support, polarity, temporal validity, and stale-premise behavior independently.

### 10. Citation membership is necessary, not sufficient

**Claim:** `C ⊆ O` is a structural citation lock (`capture/federated-agent-knowledge-architecture.md:56-57,227`). **Checked:** Agent Zero defines citation lock, but its own architecture does not turn any cited sentence into support for every proposition ([Agent Zero Memory](https://arxiv.org/html/2608.29606v1)). Empty citations also satisfy subset inclusion. **Do:** bind each material proposition to nonempty, exact spans and evaluate negation, speaker, condition, and support. Do not label an answer “verified” solely because its citations were opened.

### 11. Current coding-memory benchmarks warn against adding memory before proving value

**Claim:** the PRD cites MemDev-Bench and VibeMemBench to motivate matched task comparisons (`capture/07-Product-Requirements.md:79-82`). **Checked:** both papers exist. VibeMemBench reports 11 of 12 solver/system pairings at or below memory-off; MemDev-Bench finds both rescues and regressions, often from reuse without reassessing applicability ([VibeMemBench](https://arxiv.org/html/2609.23570v1), [MemDev-Bench](https://arxiv.org/html/2610.27524v1)). **Do:** retain the PRD’s memory-off and plausible-stale controls and count regressions in the assigned denominator. Do not quote only headline accuracy.

### 12. Offline authorization and encryption need narrower promises

**Claim:** personal or exportable material may be cached, and leases cannot claw back plaintext (`capture/08-Architecture-Reference.md:106-111`). This is right, but P-01 also asks for “authorized offline reading” (`capture/07-Product-Requirements.md:36-39`). **Checked:** SQLCipher can encrypt SQLite pages and rekey them, while NIST CE requires no prior plaintext, strong crypto, and key zeroization ([SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/), [NIST FAQ Q9](https://csrc.nist.gov/files/pubs/sp/800/88/r2/final/docs/sp800-88r2-faq.pdf)). **Do:** classify each cache, encrypt it from creation, lease it, and describe reconnection/deletion as cooperative cleanup. Never imply remote revocation of viewed plaintext.

### 13. The port effort is substrate, not a pilot prerequisite

**Claim:** use the owned ports when contracts land (`capture/01-Package-Proposal.md:73-75`). **Checked:** the pinned goal plans 36 packages, about 180k source lines and 109k test lines, no callers, six waves, and a modeling-ports blocker. Wave A contains text/epistemics; extraction is Wave B; large connectors come later (`goals/knowledge-substrate-ports/SPEC.md` and `PLAN.md` at `6534b28`). **Do:** depend on Wave A only when its landed API is exercised. Keep CLI/MCP/domain moving behind small test doubles. Do not duplicate or wait for SaaS, OCR, or media drivers.

### 14. The product roles and measurement plan need a solo-pilot variant

**Claim:** contributor, teammate, reviewer, and lead roles plus 20 representative handoffs and reviewer SLA (`capture/07-Product-Requirements.md:17-24,50-60`). **Checked:** the binding decision names Benjamin and agents as pilot people and two-person permission checks as fixtures (`decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md:20-30`). **Do:** use the solo workflow in Answer D. Preserve authorization fixtures without pretending an independent reviewer exists.

## Lane research

### 1. Offline and sync: commands where authority matters, CRDTs where concurrent text matters

Ink & Switch’s local-first essay makes the local copy primary to gain offline work, ownership, speed, and longevity; it does not say every shared fact must be decided on every device ([Local-first software](https://www.inkandswitch.com/essay/local-first/)). This pilot has two different authorities. A personal note is device-local and can be edited freely. A team publication is an authorization decision with a single valid head. Treating those as one replicated object is the core category error.

Automerge and Yjs replicate document changes and converge after concurrent offline edits ([Automerge](https://automerge.org/docs/hello/), [Yjs offline persistence](https://docs.yjs.dev/getting-started/allowing-offline-editing)). They are appropriate for a future shared rich-text draft. They do not answer whether two humans may approve the same proposal, whether a stale base is legal, or whether a revoked source may be read. A CRDT can preserve both `Accept` and `Reject`; the domain needs one authorized outcome. Even a last-write-wins winner is not necessarily an authorized winner.

The 2025–2026 tools reinforce this distinction:

| Tool | What its primary documentation actually says | Disposition here |
| --- | --- | --- |
| ElectricSQL | Read-path sync from Postgres; write path is application-defined, including persistent optimistic shadow state and rejection handling ([writes](https://electric-sql.com/docs/guides/writes)) | Useful pattern, no platform dependency. Its warning about rollback complexity favors an explicit intent record. |
| PowerSync | Local SQLite plus a blocking FIFO upload queue; the application endpoint applies business rules and authorization ([client architecture](https://docs.powersync.com/architecture/client-architecture), [conflicts](https://docs.powersync.com/handling-writes/custom-conflict-resolution)) | Closest managed analogue. Do not add a service for a queue I can implement narrowly. |
| Zero | Reads continue offline; writes are rejected once disconnected. It explicitly says offline writes are unsupported ([offline](https://zero.rocicorp.dev/docs/offline)) | Not a fit for required offline proposals. Its constraints/authorization argument supports my design. |
| LiveStore | Local event log materializes SQLite; a central backend orders events and clients rebase pending events. Its sync page says merge conflict handling is unimplemented ([how it works](https://docs.livestore.dev/overview/how-livestore-works/, [syncing](https://docs.livestore.dev/building-with-livestore/syncing/)) | Architecturally adjacent and has a Cloudflare DO provider, but premature to adopt for this narrow command contract. |
| Jazz 2 | Mergeable transactions commit offline; serializable transactions require authority acceptance and reject conflicting reads ([transactions](https://jazz.tools/docs/writing/transactions)). Current quickstart says beta and Cloudflare support is experimental ([quickstart](https://jazz.tools/docs/quickstart) | Validates the two-mode distinction, but too much new platform for the pilot. |
| Alchemy | Offline intents persist and replay stable commands; server decides, rejection is the conflict, and no generic device-authoritative CRDT exists ([guide](https://alchemy.run/domain/local-first/, `explorations/alchemy-domain/research/concepts/local-first.md:91-115`) | Best semantic fit and already pinned. Build only the queue and host proof I need. |

LiveStore’s Cloudflare provider stores event logs in DO SQLite, but Cloudflare itself already offers the essential primitive: private, strongly consistent, transactional storage with `transactionSync` and output gates ([DO SQLite API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)). Route one **team scope**, not one work item, to one DO. If Alchemy’s current pin cannot atomically commit both logical streams plus scope position/receipt/outbox there, implement that small commit directly in the DO rather than distributing it.

The ideal outbox is an intent, not an optimistic fact:

```text
Draft → Queued → Sending → Accepted | Rejected | Conflict | Expired
                  └────── UnknownAfterTimeout (retry same commandId)
```

The command contains `commandId`, schema version, scope, actor/delegation reference, work item, exact statement, valid interval, base publication revision, released evidence IDs/spans, and request digest. The authority supplies commit time and position. A timeout is unknown, never failure or success. A rejected intent stays as a local draft. A conflict shows the new accepted head and requires a new reviewed proposal; it never silently rebases.

**Encrypted caches and revocation.** Use three classes: personal, approved-for-offline, and online-only. Each offline snapshot carries `{scope, principal, generation, policyEpoch, sourceWatermark, lastVerifiedAt, expiresAt, keyId}`. Encrypt from first write; SQLCipher is one later option, and its `rekey` re-encrypts pages ([SQLCipher](https://www.zetetic.net/sqlcipher/sqlcipher-api/)). A master key belongs in the OS keychain/1Password, not in source, command arguments, or Markdown. NIST’s CE rules make the limitations explicit: no prior plaintext, strong crypto, and actual key zeroization ([NIST FAQ](https://csrc.nist.gov/files/pubs/sp/800/88/r2/final/docs/sp800-88r2-faq.pdf)). Erasing a key can deny later access to ciphertext the operator still controls. It cannot erase screen memories, user exports, unmanaged devices, or backups, and it does not prove every copy is gone. Restricted content stays online; offline content displays age and lease state and revalidates before renewed serving.

### 2. Local stores: SQLite for commands, DuckDB/Parquet for analysis

The 2022 VLDB comparison is old but uniquely direct: SQLite-WAL beat DuckDB on its transactional TATP workload by 10×/500× on cloud small/large databases and 2×/60× on Raspberry Pi, while DuckDB was 3–50× faster on SSB analytical flights ([Gaffney et al., §4.1–4.2](https://www.vldb.org/pvldb/vol15/p3535-gaffney.pdf)). These numbers are not a 2026 laptop latency promise. They support workload separation, not a universal engine ranking. I found no published 2025–2026 benchmark for this exact short-journal/outbox workload, so the design must publish its own cold/warm p50/p95, durability, disk, and restart measurements.

| Concern | SQLite | DuckDB/Parquet |
| --- | --- | --- |
| Local journal/outbox | Short atomic writes, mature WAL, one writer at a time, concurrent readers ([WAL](https://www.sqlite.org/wal.html)) | Not the choice: one read-write process and OLAP-oriented optimistic concurrency ([concurrency](https://duckdb.org/docs/stable/connect/concurrency)) |
| Shared authority | Native SQLite inside one scope DO; synchronous transaction callback and output gating ([DO API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)) | Disposable D1/Parquet projections only; no second write owner |
| Durability | `journal_mode=WAL`, `synchronous=FULL` when acknowledged writes must survive power loss; bounded transactions and checkpoint policy ([WAL §2.3](https://www.sqlite.org/wal.html)) | Suitable for immutable generation files, not command acknowledgement. Persistent HNSW is explicitly not recommended for production because WAL recovery is incomplete ([VSS persistence](https://duckdb.org/docs/2.0/core_extensions/vss)) |
| Scoped reads | Exact indexes and named queries; FTS5/BM25 when needed ([FTS5](https://www.sqlite.org/fts5.html)) | Excellent rebuildable scans, joins, aggregations, and partitioned Parquet ([partitioned writes](https://duckdb.org/docs/2.0/data/partitioning/partitioned_writes)) |
| Dense retrieval later | `sqlite-vec` is small and portable but pre-v1; use after filtering and measure exact-scan cost ([sqlite-vec](https://github.com/asg017/sqlite-vec)) | VSS is experimental and memory-resident; do not put it in the authority or revocation path |
| Security | Parameterized named reads and per-scope files | Embedded SQL has host-process powers; untrusted SQL requires OS isolation ([DuckDB security](https://duckdb.org/security)) |

Use `bun:sqlite` for local writes: it is built in, synchronous, supports transactions and extension loading, and avoids a new ORM ([Bun SQLite](https://bun.sh/docs/runtime/sqlite)). Set FULL for acknowledged local intents, not NORMAL merely for speed. One process owner and a bounded busy timeout are simpler than pretending multiple agents need concurrent writers on one laptop file. Do not rely on atomic commits across ATTACHed SQLite databases; WAL documents that these are atomic per database, not across the set ([WAL overview](https://www.sqlite.org/wal.html)). Keep command state, receipt, and local outbox in one file.

### 3. Capture from coding agents: evidence and intent through different doors

The repository’s existing design is sound: keep harness-native bytes after local redaction, record coverage, and rebuild parser-versioned Witness rows. `agent-record` explicitly makes evidence the record and does not merge observations (`goals/agent-record/SPEC.md:18-35,50-63`). `agent-briefings` then supplies a read-only local MCP, not a place for self-authored memory (`goals/agent-briefings/SPEC.md:25-31`). The new proposal surface must preserve that separation.

| Harness | Native record and lifecycle surface | Proposal integration |
| --- | --- | --- |
| Claude Code | `<home>/.claude/projects/<project>/<session-id>.jsonl`; hooks receive `transcript_path`, SDK streams messages. The native format is explicitly unstable ([sessions](https://code.claude.com/docs/en/sessions), [hooks](https://code.claude.com/docs/en/hooks)) | Existing byte-offset capture is appropriate. Use an explicit MCP tool or SDK authored tool; do not infer claims from SessionEnd. |
| Codex | Hook input carries `session_id`, `transcript_path`, `cwd`, model and turn fields; SessionEnd does not cover subagents and can follow idle timeout ([hooks](https://developers.openai.com/codex/hooks)) | Existing read-only `state_5.sqlite` and `thread_history_1.sqlite` capture preserves native rows and ordinals (`goals/agent-record/history/2026-12-03-codex-capture.md:8-20`). Prefer documented schemas where sufficient; call MCP directly for proposals. |
| Cursor | Agents Window hooks expose `transcript_path`, tool inputs/outputs, conversation and generation IDs; SDK streams typed assistant/tool/lifecycle events ([hooks](https://cursor.com/docs/agent/hooks), [eval streaming](https://cursor.com/docs/evals)) | Prefer SDK streams for new integrations. Cloud MCP post-hooks can be redacted and cloud SessionEnd is unavailable, so do not promise equivalent cloud coverage. |
| Grok | `updates.jsonl` is the authoritative ACP event stream; `chat_history.jsonl` holds raw model messages and `summary.json` metadata ([sessions](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md)). Native hooks and stdio/HTTP MCP exist ([hooks](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md, [MCP](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md)) | Existing enrolled capture already matches. Append/resume by update offset; use a direct typed MCP call, not title or recap as proof. |
| Kimi | `agents/main/wire.jsonl` and child equivalents are complete replay records with request traces; Stop carries `transcript_path`, and MCP supports project stdio/HTTP ([data](https://www.kimi.com/code/docs/en/kimi-code-cli/configuration/data-locations.html, [hooks](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/hooks.html, [MCP](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp.html)) | Add a native adapter with workspace enrollment. Hooks fail open and are not a security boundary; proposal authorization belongs in the MCP host. |

A good proposal has two separate records:

1. **Private evidence receipt:** enrolled repository, harness, native session identity and revision, parser version, capture cursor, redaction manifest, and permitted local selector.
2. **Released proposal intent:** new random public ID, scope, work item, exact statement, valid time, base publication revision, released excerpt bytes/digest and selectors, repository commit/worktree state or PR URL, and a host-generated stable command ID.

The MCP host authenticates the enrolled principal and creates the command ID; the model does not get to choose its authority. It validates and stores the intent locally, previews exactly what would be released, and only then sends it. The source adapter decides whether a private-to-public reverse mapping may be retained. It never ships the private transcript path, title, raw prompt, or hidden URL to team readers. HTTP MCP uses OAuth resource validation; stdio instead uses environment credentials, per the MCP authorization specification ([MCP auth](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)).

### 4. Retrieval: state first, then lexical, dense, or graph only after measured need

LongMemEval’s 500 questions separate information extraction, multi-session reasoning, temporal reasoning, knowledge updates, and abstention, and report roughly 30% degradation over sustained histories ([LongMemEval](https://arxiv.org/html/2410.10813)). Its knowledge-update questions make recency necessary, not sufficient: the reading stage needs correct evidence and correct interpretation.

The later literature is more useful as a set of falsifiers than as a product shopping list:

| Evidence | What it actually shows | Consequence |
| --- | --- | --- |
| Zep (2025) | Temporal graph memory reports 71.2% vs 60.2% full context on LongMemEval-S with gpt-4o and much shorter context, but some categories regress ([Zep](https://arxiv.org/html/2501.13956)) | Graph/time can help, but does not dominate every question or justify a graph service here. |
| STALE (2026) | 400 implicit-conflict scenarios; best general model 55.2%, with large state-recognition/premise-resistance and Type I/II gaps ([STALE](https://arxiv.org/html/2605.06527v1)) | Test whether stale premises change behavior, not only whether current evidence was retrieved. |
| VibeMemBench (2026) | 111 executable coding targets; 11/12 memory-system/solver pairings fail to beat memory-off ([paper](https://arxiv.org/html/2609.23570v1)) | Useful history does not imply useful constructed memory. Gate on executable outcomes. |
| MemDev-Bench (2026) | Memory rescues tasks but also breaks already solvable ones; unrelated history increases harm and raw trajectories preserve process information ([paper](https://arxiv.org/html/2610.27524v1)) | Keep raw evidence and report paired wins/regressions. Compression is not free. |
| PULSE (2026) | 1,573 enterprise questions; state oracle beats citation oracle (78.1 vs 66.9 F1) over identical evidence ([paper](https://arxiv.org/html/2611.28374v1)) | Deterministic blocker state belongs before better ranking. |
| LongMemEval-V2 (2026) | 451 questions over web-agent histories up to 115M tokens; file/coding-agent evidence gathering reaches 72.5% but costs latency ([paper](https://arxiv.org/html/2605.12493v1)) | Scoped file/tool navigation is a strong later baseline, not a pilot requirement. |
| DISCERN (2026) | Synthetic ENT-310 emphasizes entity resolution and abstention; navigation lifts performance but only 15 entity-resolution questions and multi-second read loops ([paper](https://arxiv.org/html/2611.15729v1)) | Useful later fixtures for twins and unanswerables, not evidence for an agentic retrieval loop now. |

The pilot’s three reads are exact, scoped operations. It needs no retrieval stage beyond indexed lookups and permission filtering. Add capabilities in this order:

1. **Scoped exact SQL:** scope, work item, publication, valid/known cutoff, current grant, checkpoint.
2. **FTS5 lexical:** when a labelled set shows users cannot locate known wording or identifiers through those reads.
3. **Exact dense or hybrid:** only if paraphrase recall remains materially below target after FTS5. Start with `sqlite-vec` exact scans on prefiltered candidates; ANN only when latency, not quality, requires it.
4. **Graph traversal:** only for recurring multi-hop questions that named joins cannot answer correctly or cheaply. RDF/SPARQL is an interchange choice, not proof that graph retrieval wins.

A defensible gate is a held-out set of at least 100 real questions split by work item and time, including updates, unanswerables, near-name twins, and stale-premise traps. Require a baseline miss that matters to the user, a candidate improvement without a regression in supported correctness or unauthorized disclosure, and acceptable cold/warm latency and review cost. Compare scoped reads, FTS5, exact dense, hybrid, human-selected evidence, and plausible stale evidence. Record permitted evidence recall, support correctness, stale answers, abstentions, paired task wins/losses, ingest lag, disk, p50/p95, and reviewer minutes. Public benchmark scores are not portable across readers, judges, or cost exclusions.

### 5. Markdown and Obsidian: projection, proposal, never ambient authority

Obsidian’s vault is ordinary plaintext Markdown on the local filesystem and refreshes on external changes ([storage](https://obsidian.md/help/data-storage)). Its Sync merges Markdown using diff-match-patch but can create duplicate text or formatting; a conflict-file mode preserves alternatives ([Sync conflicts](https://obsidian.md/help/Obsidian%20Sync/Troubleshoot%20Obsidian%20Sync)). Obsidian Git provides diffs and conflict resolution, which is useful transport and review prior art, not domain authority ([Obsidian Git](https://github.com/Vinzent03/obsidian-git)). Foam demonstrates wikilink identifiers and rename handling; Logseq’s current DB beta warns of possible data loss and recommends backups ([Foam](https://github.com/foambubble/foam), [Logseq](https://github.com/logseq/logseq)). These argue for durable IDs and backups, not for turning frontmatter into commands.

Generate one file per publication version, outside public Git, with `publicationId`, `versionNo`, `contentDigest`, `basePublicationRevision`, `projectionCursor`, `generation`, and stable source links. Atomic-write then rename. Preserve unexpected edits in a copy-on-write local draft; never overwrite them on the next projection. Use IDs in frontmatter, not title paths, as identity.

An edit follows this flow:

```mermaid
flowchart LR
  A[Generated file + cursor] --> B[Human saves edit]
  B --> C[Copy-on-write local diff]
  C --> D[Explicit propose action]
  D --> E[Authenticate actor and recompute digest]
  E --> F{Base head unchanged?}
  F -->|No| G[Conflict; preserve both views]
  F -->|Yes| H[New proposal, not a mutation]
  H --> I[Human review and authoritative commit]
  I --> J[Fresh projection]
```

Deletion is not `WithdrawPublication`; moving or renaming a file is not identity; changing status is not acceptance. The proposal command comes from an explicit CLI/UI action, and acceptance binds the newly reviewed bytes. Text spans retain native coordinates and revision identity; Web Annotation exchange uses Unicode code points, so the existing `A😀B` conversion test belongs in the port contract ([Web Annotation](https://www.w3.org/TR/annotation-model/#text-position-selector), `capture/05-Taxonomy.md:109-115`). Reuse the OKF document graph for checked authoring decisions, not as the runtime publication database (`goals/documents-graph/SPEC.md:18-29`).

## The design I would build

```mermaid
flowchart TD
  S[Native session/PR evidence] --> R[Private release builder]
  R --> P[Released SourceRevision]
  A[Agent propose_claim MCP] --> Q[(SQLite intent outbox)]
  P --> Q
  Q -->|reconnect, same commandId| D[One scope Durable Object]
  D --> J[(Proposal + publication + receipt + outbox)]
  J --> V[Authorized read generations]
  V --> C[CLI / MCP / apps-knowledge]
  V --> M[Read-only Markdown / JSON-LD]
  V --> W[DuckDB analytics, disposable]
```

The critical additions to the documents are a concrete cache lease and a single-writer physical mapping. These are **unchecked sketches**, not Effect Schema to paste:

```ts
// SKETCH ONLY
const OfflineIntent = S.Struct({
  commandId: S.String,
  schemaVersion: S.Positive,
  scopeId: S.String,
  workItemRef: S.String,
  statement: S.NonEmptyString,
  validFrom: S.DateTimeUtc,
  basePublicationRevision: S.NonNegativeInteger,
  releasedSupport: S.NonEmptyArray(ReleasedSpan),
  requestDigest: S.String,
  createdOnDeviceAt: S.DateTimeUtc,
  expiresAt: S.DateTimeUtc,
  localState: S.Literals(["Queued", "Sending", "Unknown", "Rejected", "Conflict", "Expired"])
})

const OfflineCacheLease = S.Struct({
  principalRef: S.String,
  scopeId: S.String,
  generation: S.Positive,
  policyEpoch: S.Positive,
  sourceWatermark: S.String,
  lastVerifiedAt: S.DateTimeUtc,
  expiresAt: S.DateTimeUtc,
  keyId: S.String,
  retentionClass: S.Literals(["Personal", "ApprovedOffline"])
})
```

Acceptance must check current actor, source release, exact digest, proposal revision and base publication head in one DO transaction. It writes the accepted decision, new publication version, receipt, ordered events, and outbox together. The read gateway independently checks the suppression fence so a lagging projection cannot resurrect withdrawn evidence. A separate read-only MCP can serve `get_work_item_history`, `list_open_blockers`, and `open_evidence`; the write MCP gets only `propose_claim` and `get_intent_status`.

## Build and vendor before the core

The port goal is binding, but it has no callers and is blocked behind modeling-ports. The right preparation is small: prove adapter contracts and test doubles, land only the required owned source when available, and avoid adding overlapping packages.

| Capability | Best existing choice and licence | Maturity/evidence | Depend, vendor, or write |
| --- | --- | --- | --- |
| Local journal and outbox | `bun:sqlite`; SQLite public domain, Bun MIT ([Bun](https://bun.sh/docs/runtime/sqlite), [SQLite](https://www.sqlite.org/copyright.html)) | Built-in synchronous transactions, WAL and FTS5; mature core | **Depend** on runtime; **write** the narrow schema/state machine. No ORM or LiveStore now. |
| Shared journal | `@alchemy.run/domain` Apache-2.0 plus DO SQLite; pinned beta.88 (`node_modules/@alchemy.run/domain/package.json:1-16`, [DO API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)) | Semantically aligned, but cross-stream commit is unproven here | **Depend conditionally** after contract tests; **write** one-scope DO commit adapter if needed. |
| Anchors and text spans | Owned `@beep/text`, Apache-2.0; Wave A of port goal ([beep-effect licence](https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/LICENSE)) | Upstream verified-anchor semantics; landing blocked | **Vendor as owned source** through existing goal; use test double meanwhile. |
| Claims/admission | Owned `@beep/epistemics`, Apache-2.0 | Upstream claim/admission primitives; product lifecycle remains ours | **Vendor** Wave A; **write** work-item/reviewer/publication rules in context. |
| Analytics | Existing `@beep/duckdb` MIT plus DuckDB MIT and Parquet Apache-2.0 (beep-effect `packages/drivers/duckdb/package.json:1-29`, [DuckDB](https://github.com/duckdb/duckdb/blob/main/LICENSE), [Parquet](https://parquet.apache.org/docs/asf/license/)) | Already materializes authorized Witness generations | **Depend** for disposable snapshots only; no journal or serving authority. |
| RDF and JSON-LD | Owned `@beep/rdf`; N3.js MIT; Oxigraph MIT/Apache-2.0 ([N3](https://github.com/rdfjs/N3.js/blob/main/package.json), [Oxigraph](https://github.com/oxigraph/oxigraph)) | N3 is streaming RDF tooling; Oxigraph covers SPARQL/RDF canonicalization | **Write** the small projection; **depend/vendor** N3 when needed. Defer Oxigraph until a named SPARQL consumer. |
| Extraction | Owned `@beep/langextract`, Apache-2.0; Google LangExtract Apache-2.0 ([upstream](https://github.com/google/langextract)) | Wave B, not landed; source alignment exists but entailment still needs evaluation | **Vendor later**, no Python sidecar. Pilot uses explicit human/agent proposals and deterministic selectors. |
| Search | SQLite FTS5 public domain; `sqlite-vec` MIT/Apache-2.0 pre-v1 ([FTS5](https://www.sqlite.org/fts5.html), [vec licence](https://github.com/asg017/sqlite-vec/blob/main/LICENSE-MIT)) | FTS5 mature; vec is portable exact vector search with breaking-change warning | **Write** exact reads now; **depend** on FTS5 when gated; **evaluate** vec only after lexical/paraphrase gate. |
| MCP server | `effect/ai/McpServer`, MIT; existing host pattern (`packages/agent-briefings/host/src/Witness.mcp.ts:7-56`, [Effect licence](https://github.com/effect-ts/effect/blob/main/LICENSE)) | Existing stdio tools are tested and intentionally read-only | **Depend** on Effect; **write** separate read and proposal services, do not widen briefing authority. |
| CLI | `effect/cli`, MIT and repo command conventions | Existing agents capture/rebuild commands establish the pattern | **Depend**; **write** propose/review/sync/export commands. |
| Offline encryption | SQLCipher Community, BSD-style attribution ([licence](https://www.zetetic.net/sqlcipher/license/), [API](https://www.zetetic.net/sqlcipher/sqlcipher-api/)) | Mature encrypted SQLite fork; native integration and key handling still need a spike | **Defer/evaluate** only for approved offline classes. Start with least data and OS-protected keys; never plaintext restricted Markdown. |
| Collaborative text later | Automerge or Yjs (only after a named multi-device editing need) | Proven CRDT convergence, not publication authority | **Do not adopt now**. Re-evaluate alongside the outbox when concurrent co-editing is required. |

### Test-first order before implementation

1. **Ports and fixtures:** failing tests for canonical intent/digest, expiry, Unicode anchors, scope denial, release redaction, and exact source revision.
2. **Pure domain:** failing T-17, stale-base, terminal-withdrawal, support-set and current-policy tests.
3. **Local outbox:** failing restart, lost response, unknown outcome, duplicate ID/different digest, FIFO blocking, and expired-intent tests against real SQLite.
4. **Shared commit:** failing concurrent accept, atomic two-event visibility, receipt replay, crash, and suppression-fence tests against the actual DO adapter.
5. **Capture:** failing enrolled-workspace, private path non-disclosure, offset resume, parser-version, and explicit `propose_claim` tests; then one end-to-end MCP client call.
6. **Reads/exports:** failing cold replay, permission changes, checkpoint parity, Markdown/JSON-LD equivalence, and edit-to-new-proposal/conflict tests.
7. **App and benchmarks:** only after those pass in hosted CI; measure the real workflow and the original T-17 scenario, not imports or model construction alone.

## Claims

1. SQLite WAL supports concurrent readers with one writer, making short single-owner outbox transactions straightforward, but `synchronous=NORMAL` can lose recent commits on power loss. [SQLite WAL](https://www.sqlite.org/wal.html) — **high**.
2. DuckDB supports writer threads inside one read-write process; independent processes may read only unless a separate protocol/catalog coordinates them. [DuckDB concurrency](https://duckdb.org/docs/stable/connect/concurrency) — **high**.
3. DuckDB persistent HNSW is experimental and its documentation warns of possible index loss/corruption after unexpected shutdown. [VSS](https://duckdb.org/docs/2.0/core_extensions/vss) — **high**.
4. DuckDB FTS indexes are static by default and need `incremental = 1` or recreation to track table changes. [DuckDB FTS](https://duckdb.org/docs/2.0/core_extensions/full_text_search) — **high**.
5. `sqlite-vec` is pre-v1 and explicitly warns of breaking changes. [sqlite-vec](https://github.com/asg017/sqlite-vec) — **high**.
6. The 2022 VLDB study found SQLite-WAL much faster on its transactional workload and DuckDB faster on analytical SSB workloads, but those figures are not current laptop guarantees. [Gaffney et al.](https://www.vldb.org/pvldb/vol15/p3535-gaffney.pdf) — **high**.
7. Automerge converges concurrent document changes and does not decide publication authorization. [Automerge](https://automerge.org/docs/hello/) — **high**.
8. Yjs persists local document updates in IndexedDB and syncs later, solving document persistence rather than reviewer authority. [Yjs](https://docs.yjs.dev/getting-started/allowing-offline-editing) — **high**.
9. ElectricSQL synchronizes reads from Postgres and deliberately leaves write-path design to the application. [Electric writes](https://electric-sql.com/docs/guides/writes) — **high**.
10. PowerSync uses a blocking FIFO client upload queue whose application endpoint performs business validation and authorization. [PowerSync](https://docs.powersync.com/architecture/client-architecture) — **high**.
11. Zero rejects writes while disconnected and explicitly documents that offline writes are unsupported. [Zero offline](https://zero.rocicorp.dev/docs/offline) — **high**.
12. LiveStore materializes local SQLite from an event log and requires a central sync backend for total order. [LiveStore syncing](https://docs.livestore.dev/building-with-livestore/syncing/) — **high**.
13. LiveStore’s current sync page says merge conflict handling is not implemented yet. [LiveStore syncing](https://docs.livestore.dev/building-with-livestore/syncing/) — **high**.
14. Jazz serializable transactions can be staged offline but cannot be accepted until the authority is reachable. [Jazz transactions](https://jazz.tools/docs/writing/transactions) — **high**.
15. Alchemy’s offline-intent model records unacknowledged commands and relies on the server to decide; it does not provide generic aggregate CRDT sync. `explorations/alchemy-domain/research/concepts/local-first.md:91-115` — **high**.
16. Cloudflare SQLite-backed DOs offer private strongly consistent storage and synchronous transactions, with output gating for confirmed writes. [DO SQLite API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) — **high**.
17. SQLCipher provides encrypted SQLite pages and rekeying, but that alone cannot revoke already exported plaintext. [SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/) — **high**.
18. NIST CE requires no prior plaintext, strong cryptography, and zeroization of target keys. [NIST FAQ Q9](https://csrc.nist.gov/files/pubs/sp/800/88/r2/final/docs/sp800-88r2-faq.pdf) — **high**.
19. Obsidian stores notes as plaintext Markdown on the local filesystem. [Obsidian storage](https://obsidian.md/help/data-storage) — **high**.
20. Obsidian Sync’s automatic Markdown merge can create duplicate text or formatting, with a conflict-file alternative. [Obsidian conflicts](https://obsidian.md/help/Obsidian%20Sync/Troubleshoot%20Obsidian%20Sync) — **high**.
21. Claude Code stores native JSONL transcripts and explicitly says their internal format may change between releases. [Claude sessions](https://code.claude.com/docs/en/sessions) — **high**.
22. Codex hooks receive transcript paths but SessionEnd does not run for subagents and may be delayed by idle timeout. [Codex hooks](https://developers.openai.com/codex/hooks) — **high**.
23. Cursor’s SDK can stream typed assistant, tool-call, and lifecycle events for transcript capture. [Cursor evals](https://cursor.com/docs/evals) — **high**.
24. Grok calls `updates.jsonl` the authoritative session restore log. [Grok sessions](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md) — **high**.
25. Kimi stores complete agent event streams in `agents/*/wire.jsonl` and includes request traces. [Kimi sessions](https://www.kimi.com/code/docs/en/kimi-code-cli/guides/sessions.html) — **high**.
26. Kimi hooks fail open on errors and therefore cannot be the sole security barrier. [Kimi hooks](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/hooks.html) — **high**.
27. MCP’s authorization flow applies to HTTP transport; stdio implementations should obtain credentials from the environment instead. [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) — **high**.
28. The repository’s existing briefing server exposes only `witness_sql` and `get_briefing`, both marked read-only. `packages/agent-briefings/host/src/Witness.mcp.ts:18-36` — **high**.
29. The existing Witness adapter downloads a complete authorized generation before opening DuckDB locally. `packages/agent-briefings/host/src/WitnessRead.adapter.ts:45-95` — **high**.
30. The agent-record contract keeps native evidence, redacts locally, emits coverage receipts, and rebuilds tables rather than treating parsed rows as the record. `goals/agent-record/SPEC.md:18-35,50-94` — **high**.
31. The agent-briefings goal expressly excludes writes and agent-filed notes. `goals/agent-briefings/SPEC.md:25-31` — **high**.
32. The port goal plans 36 packages with no callers, including text/epistemics in Wave A and extraction in Wave B, and is blocked on modeling-ports. `goals/knowledge-substrate-ports/SPEC.md`, `PLAN.md` at `6534b28` — **high**.
33. LongMemEval contains 500 questions across information extraction, multi-session reasoning, temporal reasoning, knowledge updates, and abstention. [LongMemEval](https://arxiv.org/html/2410.10813) — **high**.
34. STALE reports pervasive failure on implicit memory invalidation, with its best evaluated general model at 55.2% overall. [STALE](https://arxiv.org/html/2605.06527v1) — **high**.
35. VibeMemBench reports 11 of 12 memory-system/solver pairings failing to exceed memory-off. [VibeMemBench](https://arxiv.org/html/2609.23570v1) — **high**.
36. MemDev-Bench finds memory both rescues and regresses coding tasks, with unrelated history tending to increase regressions. [MemDev-Bench](https://arxiv.org/html/2610.27524v1) — **high**.
37. PULSE’s explicit state oracle improves item-level F1 over the citation oracle from 66.9 to 78.1 on the same gold evidence. [PULSE](https://arxiv.org/html/2611.28374v1) — **high**.
38. Zep combines cosine, BM25, and breadth-first graph search and reports improved LongMemEval-S results, but some question categories degrade. [Zep](https://arxiv.org/html/2501.13956) — **high**.
39. SodaMem’s 92.8% LongMemEval-S figure is best of three, self-graded, and its quoted query cost excludes ingestion and judging. [SodaMem](https://arxiv.org/html/2608.08055v1) — **high**.
40. Agent Zero’s citation lock restricts citations to opened evidence but does not by itself prove that those passages entail every material claim. [Agent Zero Memory](https://arxiv.org/html/2608.29606v1) — **high**.
41. Web Annotation text positions count Unicode code points, whereas JavaScript native offsets are UTF-16 code units. [Web Annotation](https://www.w3.org/TR/annotation-model/#text-position-selector) — **high**.
42. The existing documents-graph goal deliberately excludes RDF/JSON-LD until a consumer needs it. `goals/documents-graph/SPEC.md:24-29` — **high**.
43. LongMemEval-V2 reports a file/coding-agent evidence-gathering method at 72.5% average accuracy but with substantial latency cost. [LME-V2](https://arxiv.org/html/2605.12493v1) — **high**.
44. DISCERN’s ENT-310 entity-resolution pillar has only 15 questions, so its striking result should be treated as directional. [DISCERN](https://arxiv.org/html/2611.15729v1) — **high**.
45. The domain’s required accept transaction must include proposal acceptance, publication version, receipt, and outbox entries, not merely an event append. `capture/03-Module-Design.md:36-62` — **high**.

## Needs Benjamin

Nothing needs Benjamin in this lane. The recorded decisions are sufficient. A future requirement for multi-device collaborative editing of the same personal note would be a new product decision; it would justify evaluating a CRDT for that note only, not replacing the authoritative proposal outbox.

## What I could not do

- Per instructions I ran no tests, type checks, builds, benchmarks, browsers, or local servers. The first real DO transaction and crash/revocation behavior therefore remain unverified and must block graduation.
- The worktree lacks `goals/knowledge-substrate-ports`; I read its SPEC and PLAN through Git at the documents’ pinned `6534b28` rather than pretending it was present. I did not inspect a landed Wave A implementation because the plan says it is blocked.
- I did not reproduce public benchmark results. Many 2026 sources are new preprints with synthetic corpora, different readers/judges, or author-reported cost exclusions; cross-paper rankings are intentionally treated as hypotheses.
- I found no directly applicable 2025–2026 published benchmark for a short SQLite/DuckDB journal and outbox on a laptop. The report therefore recommends a local benchmark rather than borrowing OLTP/OLAP ratios.
- Cursor’s hosted/cloud and local surfaces do not expose identical records. I did not claim a stable desktop transcript database schema; SDK streams and hook-provided paths are the safer capture surfaces.
