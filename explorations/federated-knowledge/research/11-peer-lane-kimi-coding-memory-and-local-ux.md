---
type: Research
title: "Peer lane 11, Kimi K3.1 Pro: coding-agent memory, local-first storage and MCP/CLI UX"
description: >-
  Source-checked verdicts for eleven local memory projects and Obsidian, with bounded CLI/MCP refinements and
  later-gate donor blueprints.
---

# Peer lane 11, Kimi K3.1 Pro: coding-agent memory, local-first storage and MCP/CLI UX

## 1. Verdict

Keep D01-D32 intact. Add no dependency, hook, cache, background writer, or write MCP tool to Goals 1-3.
Port progressive disclosure now: small typed answers, stable pointers, bounded pages, explicit retries, and no
startup injection.
After the measured retrieval gate opens, adopt `qmd search` as an operator-only keyword CLI. Port its BM25 and
RRF design later.
Port `gbrain` windows and `claude-mem` search, timeline, selected-detail reads. Never port their ambient capture
or sync queues.
Leave `basic-memory` code under AGPL and `byterover-cli` under ELv2. Do not revive Graft after its measured retirement.
Treat Markdown, SQLite, MV2, and graph files as rebuildable exports or indexes, never as the authority held by
the WorkItem instances.

## 2. Cluster census and Role A / Role B scorecard

Role A is the Cloudflare, Effect, D1, and Durable Object product runtime. Role B is operator tooling. A pattern port
means a clean implementation of the named behavior, not copied code. No candidate qualifies for direct product adoption
or vendoring. QMD is the only candidate recommended for later direct operator adoption, restricted to its keyword CLI.

| Project (@sha) | Verified license | Runtime / stack | Data & storage model | Role A verdict | Role B verdict | Why |
| --- | --- | --- | --- | --- | --- | --- |
| `basic-memory` (@ad3694e0) | AGPL-3.0-or-later, `basic-memory@ad3694e0:pyproject.toml:7` | Python 3.12, SQLAlchemy, FastAPI, Typer, FastMCP, `basic-memory@ad3694e0:pyproject.toml:11-45` | Markdown content and file sync state in SQLite or Postgres, with graph relationships, `basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:181-213,255-297` | Leave / Anti-pattern | Port pattern | AGPL fails the product gate. Port only read slicing and checksum ideas. Do not restore its retired MCP fleet. |
| `gbrain` (@17838ef5cb) | MIT, `gbrain@17838ef5cb:LICENSE:1-3` | Bun and TypeScript, PGLite or Postgres, CLI and MCP, `gbrain@17838ef5cb:package.json:13-24,244-264` | Sources, Markdown pages, versions, chunks, and search projections, `gbrain@17838ef5cb:src/core/pglite-fresh-schema.generated.ts:2504,3983-4088,4729-4749` | Port pattern | Port pattern | Port page windows and continuation only. Its engine and ambient writes exceed the pilot. |
| `qmd` (@335195b) | MIT, `qmd@335195b:LICENSE:1-3` | TypeScript on Bun or Node 22, `qmd@335195b:src/db.ts:14-63` | Markdown collections in SQLite FTS5, content-addressed bodies, sqlite-vec partitions, `qmd@335195b:src/store.ts:5335-5355`, `qmd@335195b:src/vec-layout.ts:19-22,104-118` | Port pattern | Adopt | Adopt only the keyword CLI after the retrieval gate. Port hybrid ranking later. Native SQLite and llama.cpp stay out of Workers. |
| `claude-mem` (@19472b6ab) | Apache-2.0, `claude-mem@19472b6ab:package.json:19` | TypeScript on Bun or Node, worker and MCP, `claude-mem@19472b6ab:package.json:82-85` | Sessions, events, generated memory items, source links, and FTS5 in SQLite, `claude-mem@19472b6ab:src/storage/sqlite/schema.ts:55-121,197-222` | Leave / Anti-pattern | Port pattern | Port only search, timeline, and selected details. Generated observations cannot become accepted claims. |
| `agentmemory` (@041527b) | Apache-2.0, `agentmemory@041527b:package.json:99` | Node and TypeScript over iii-engine, `agentmemory@041527b:package.json:104-119` | Scoped KV records with BM25, vectors, and graph indexes, `agentmemory@041527b:src/state/schema.ts:4-29`, with file or Redis backends, `agentmemory@041527b:src/state/kv.ts:125-179` | Leave / Anti-pattern | Leave / Anti-pattern | It needs an engine, exposes reads and writes, injects hooks, and supersedes similar memories without review. |
| `Trail-Code` (@d8a59c1) | MIT, `Trail-Code@d8a59c1:LICENSE:1-3` | TypeScript on Node, tree-sitter, Graft and Trail CLI/MCP, `Trail-Code@d8a59c1:package.json:1-4,41-43,62-72` | Markdown graph nodes and manifests, `Trail-Code@d8a59c1:src/context/node-file.ts:1-22,66-84`, plus local learning files and scrubbed JSONL share bundles, `Trail-Code@d8a59c1:src/cloud/share-bundle.ts:1-13` | Leave / Anti-pattern | Leave / Anti-pattern | Graft already failed its local review. LLM graph synthesis and continuous session sharing conflict with authority and pilot scope. |
| `byterover-cli` (@1052ac1a) | Elastic License 2.0, `byterover-cli@1052ac1a:LICENSE:1-12` | Node and TypeScript, oclif, daemon, Socket.IO MCP, `byterover-cli@1052ac1a:package.json:45-46,148-164`, `byterover-cli@1052ac1a:src/server/infra/mcp/mcp-server.ts:27-38,84-99` | File context tree and JSON stores, `byterover-cli@1052ac1a:src/server/infra/context-tree/file-context-tree-writer-service.ts:37-81`, with BM25 retrieval, `byterover-cli@1052ac1a:src/server/infra/executor/search-executor.ts:1-16` | Leave / Anti-pattern | Leave / Anti-pattern | ELv2 is not an OSI license. The archived daemon also carries query and curation writes and broad provider dependencies. |
| `deja-vu` (@2ad03e0e) | MIT, `deja-vu@2ad03e0e:LICENSE:1-3` | Go CLI and custom MCP server, `deja-vu@2ad03e0e:go.mod:1-3` | Custom binary record log and manifests, `deja-vu@2ad03e0e:internal/index/store_io.go:102-115,213-240`, plus read-only SQLite and JSONL inputs, `deja-vu@2ad03e0e:internal/sources/sqliteread.go:67-88`, `deja-vu@2ad03e0e:internal/search/bm25.go:41-46` | Leave / Anti-pattern | Port pattern | Port exact-id context reads and source offsets. A Go index and transcript pipeline do not fit the product host. |
| `memvid` (@e6bd9f7) | Apache-2.0, `memvid@e6bd9f7:Cargo.toml:1-7` | Rust 2024 library, optional Tantivy, HNSW, and ONNX, `memvid@e6bd9f7:Cargo.toml:53-70,99-134` | Custom MV2 single file with a fixed header, embedded WAL, TOC, hashed footer, `memvid@e6bd9f7:src/memvid/lifecycle.rs:44-55,134-169` | Leave / Anti-pattern | Port pattern | Port archive invariants, not the native format. This checkout has no TypeScript binding, CLI, or MCP entry point. |
| `potpie` (@ee4a246) | Apache-2.0, `potpie@ee4a246:pyproject.toml:13-15` | Python, Typer, FastAPI, local or managed engine, `potpie@ee4a246:potpie/cli/main.py:1-9` | Claims and resources in Neo4j or FalkorDB, with optional Postgres, Qdrant, and local graph files, `potpie@ee4a246:potpie/context-engine/pyproject.toml:20-54`, `potpie@ee4a246:potpie/context-engine/src/potpie_context_engine/domain/ports/settings.py:20-42` | Leave / Anti-pattern | Port pattern | Port the single read trunk and exact repository identity. The graph service stack is too heavy for the product pilot. |
| `graphify` (@10e7522) | Apache-2.0 declared, with `LICENSE-MIT` also present, `graphify@10e7522:pyproject.toml:10-11` | Python and NetworkX, CLI, stdio or HTTP MCP, `graphify@10e7522:graphify/serve.py:4132-4148,4292-4312` | JSON node-link graphs and manifests, with repo-prefixed global graphs, `graphify@10e7522:graphify/global_graph.py:10-12,67-88,137-180` | Leave / Anti-pattern | Port pattern | Port deterministic source graphs and bounded section reads. Hooks, graph rebuilds, and Python services stay out. |
| Obsidian (no checkout) | Proprietary baseline | Desktop vault application and sync ecosystem | Markdown vault files, wikilinks, frontmatter, human curation | Leave / Anti-pattern | Port pattern | Port the candidate-to-promoted working agreement only. File edits cannot ratify or sign product claims. |

## 3. Deep source dives

The packet gives the WorkItem Durable Object authority and treats D1 as a rebuildable read model. Its CLI owns proposals
under D14. MCP serves only accepted answers and an agent's own proposal statuses under D15. D20 makes a failed network
call fail without a local write. Section 11 of `design/01-architecture.md` keeps retrieval, offline storage, and exports
behind measured gates. The dives below do not relax those boundaries.

### 3.1 `basic-memory`: strong Markdown invariants, unavailable license and operating model

The current schema is more rigorous than a folder of notes with a side index. `NoteContent` stores accepted Markdown,
`db_version`, `db_checksum`, the materialized `file_version` and `file_checksum`, and a write status
(`basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:255-308`). Heading sections are derived spans with line
and UTF-8 offsets, not second copies of the note (`basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:372-411`).
That distinction fits our projection rule: a Markdown export can be regenerated, but it cannot overturn a publication.

Its read UX is directly useful. `bm_read` supports heading sections, line ranges, approximate token limits, and
metadata-only responses with a checksum (`basic-memory@ad3694e0:src/basic_memory/mcp/tools/read.py:38-89`).
`bm_write` uses `expected_checksum` for optimistic replacement
(`basic-memory@ad3694e0:src/basic_memory/mcp/tools/write.py:65-87,143-169`). Our `head` and `proposalDigest`
already supply the equivalent guard. I would keep our existing signed accept path, not add MCP replacement writes.
That rules out `bm_write`, `bm_edit`, and the server's optional write visibility controls
(`basic-memory@ad3694e0:src/basic_memory/mcp/server.py:35-51`).

AGPL is explicit in the manifest, so no code belongs in Role A or in a vendored product path
(`basic-memory@ad3694e0:pyproject.toml:7`). Role B has a second warning. The prior `beep-effect` log says
per-conversation stdio frontends reached about 8.1 GiB PSS before basic-memory and codegraph were removed
(`standards/memory-architecture/04-decision-log.md:366-391`). The donor is the file and read model, not a daemon,
watch process, offline queue, or MCP server.

### 3.2 `gbrain`: the best window contract, behind an oversized engine

`gbrain` stores Markdown page bodies and histories in PGLite or Postgres. Its schema has `page_versions`, `pages`,
and `sources` (`gbrain@17838ef5cb:src/core/pglite-fresh-schema.generated.ts:3983-4010,4028-4088,4729-4749`).
PGLite gives it a local embedded mode, but that is not D1 compatibility. Its write and trust machinery exceeds the pilot.

The read contract is the useful part. `get_page` offers full, none, outline, window, and an auto mode that falls
back to an outline plus a window (`gbrain@17838ef5cb:src/core/ops/get-page-body.ts:1-18,73-97`). A partial
response omits fields that a caller could mistake for the complete document. It also carries a digest for the view
(`gbrain@17838ef5cb:src/core/ops/get-page-body.ts:20-33`). Section and grep reads stream the projection and cap
output, with a next call for omitted text
(`gbrain@17838ef5cb:src/core/ops/get-page-slice.ts:1-27,150-155,165-216`).

Port the shape, not the parameter count. Our `GetWorkItem` already has a compact, closed answer and pointers instead
of page bodies. `ListMyProposals` already pages. Goal 2 should make those constraints visible in short tool schemas
and JSON, not reproduce gbrain's many selectors or starter-surface exceptions
(`gbrain@17838ef5cb:src/mcp/surface.ts:375-414`). No session hooks, automatic memory writes, PGLite store, or
offline synchronization belong in D14, D15, or D20.

### 3.3 `qmd`: the right later retrieval pipeline and operator keyword CLI

QMD's keyword path is concrete TypeScript over SQLite FTS5. It calls `bm25` with column weights, filters to active
collection documents, and returns the document and content hash
(`qmd@335195b:src/store.ts:5310-5355,5370-5398`). The CLI's `search` function uses this FTS path directly
(`qmd@335195b:src/cli/qmd.ts:3193-3225`). That makes it a reasonable Role B tool after a measured miss rate
justifies indexing, with no model download and no MCP process.

The hybrid pipeline starts with BM25, optionally expands the query, runs lexical and vector lists, and fuses them
(`qmd@335195b:src/store.ts:6929-6942,6964-6999,7002-7070`). RRF defaults to `k = 60` and sums weighted reciprocal
ranks (`qmd@335195b:src/store.ts:6048-6090`). Original lists receive twice the expansion weight
(`qmd@335195b:src/store.ts:6925-6927,7086-7091`). Reranking uses one selected chunk per document, not full bodies.
`skipRerank` returns the fused candidates without an LLM (`qmd@335195b:src/store.ts:7095-7124,7177-7206`).

These are rebuildable search structures, not claim authority. I would implement the same stages behind a later read
port, starting with exact WorkItem identity and BM25 before embeddings. Evaluate every stage against miss rate and
regressions. Do not copy the native `better-sqlite3`, sqlite-vec, or llama.cpp dependencies into Workers
(`qmd@335195b:package.json:59-79`). QMD's read-only query and bounded `get` line ranges fit D15
(`qmd@335195b:src/mcp/server.ts:335-341,399-430,513-565`), but the pilot does not need its index, daemon, or MCP
server.

### 3.4 `claude-mem`: useful three-step recall, unsafe capture and injection defaults

SQLite stores sessions, agent events, generated memory items, and their source links
(`claude-mem@19472b6ab:src/storage/sqlite/schema.ts:55-121`). An FTS5 table covers titles, narrative, facts, and
concepts, with triggers keeping it in step (`claude-mem@19472b6ab:src/storage/sqlite/schema.ts:197-222,299-328`).
This is a search projection over generated observations, not a signed publication model.

The three-step MCP flow is explicit: `search` returns an index, `timeline` supplies neighbors, and
`get_observations` fetches selected ids
(`claude-mem@19472b6ab:src/servers/mcp-server.ts:1-9,706-709,749-756,792-824`).
The portable backend has the same three calls (`claude-mem@19472b6ab:src/shared/progressive-search.ts:23-28`).
Defaults cap the index at 20, details at 3, timeline depth at 2, and the whole response at 64 KiB
(`claude-mem@19472b6ab:src/shared/progressive-search.ts:65-66,89-108,162-181`). Port that spending order. Do not
add a fourth "get everything" tool to our MCP.

The capture side is incompatible with D15 and D20. Session initialization records the current prompt and can return
`additionalContext` from semantic recall (`claude-mem@19472b6ab:src/cli/handlers/session-init.ts:139-152,224-268`).
The worker MCP can also auto-start a worker after a refused connection
(`claude-mem@19472b6ab:src/servers/mcp-server.ts:152-161`). Our MCP must be a stateless HTTP read of accepted
claims, with no worker, hook, generated summary, startup list, or local spool. Session timeline pointers are later
evidence references, never automatic truth.

### 3.5 `Trail-Code`: two donors, two reasons for restraint

This checkout contains Graft's code graph and Trail's team-learning sync. Graft writes one Markdown file per graph
node, with source hashes, edges, a generated block, and a preserved human block
(`Trail-Code@d8a59c1:src/context/node-file.ts:1-22,48-77,280-323`). Its concept build can call an LLM for per-file
summaries and batch synthesis (`Trail-Code@d8a59c1:src/context/build.ts:1-15,229-262`). Those summaries can never
enter accepted claims. Source hashes and deterministic edges are the only useful parts.

Graft's MCP refreshes the graph before most reads (`Trail-Code@d8a59c1:src/mcp/tools.ts:233-258`). Its server also
runs upkeep at startup, though it suppresses tool schemas when no index exists
(`Trail-Code@d8a59c1:src/mcp/server.ts:71-94,101-123`). Our read-only MCP must not rebuild a cache or mutate
repository configuration. The measured `beep-effect` review is more important than the attractive implementation:
Graft showed no correctness, cost, or token improvement, ran 27 percent slower, and was retired
(`standards/memory-architecture/04-decision-log.md:535-552`). Do not reintroduce it.

Trail's sharing flow first writes a scrubbed bundle and a summary for review, then allows folder exclusion
(`Trail-Code@d8a59c1:src/cloud/share-bundle.ts:1-13,97-116,219-238`). That is a useful human-review pattern for a
distant export gate. Once continuous sharing is enabled, however, each new session-start hook sends changed sessions
in a detached child and resumes from per-item state (`Trail-Code@d8a59c1:src/cloud/share-sync.ts:1-11,75-106`).
That is exactly the ambient capture and offline delivery machinery excluded by D15 and D20.

### 3.6 `memvid`: archive durability ideas, not another live authority

MV2 starts with a 4 KiB header and an embedded WAL (`memvid@e6bd9f7:src/constants.rs:1-23`). The primary handle
takes an exclusive file lock and materializes WAL mutations at commit
(`memvid@e6bd9f7:src/memvid/lifecycle.rs:44-55,134-169`). Each WAL record carries a sequence, length, and BLAKE3
digest, and appends refuse to overwrite uncommitted data (`memvid@e6bd9f7:src/io/wal.rs:10-25,102-154`).
A backward scan accepts only a footer whose TOC hash matches (`memvid@e6bd9f7:src/footer.rs:65-118`).

Those invariants fit a later portable export: versioned manifest, ordered events, content digests, and an explicit
final commit. They do not justify a second live store. The packet's instance journal and signed rulings remain
authoritative. This checkout is a Rust library with optional native indexes
(`memvid@e6bd9f7:Cargo.toml:53-70,99-134`), and it contains no TypeScript binding, CLI, or MCP entry point. Port the
archive checks into our own export rather than vendoring MV2. D20 still rules out using that archive as an offline
proposal queue.

### 3.7 `graphify`: derived code and document graphs with bounded reads

Graphify persists NetworkX node-link JSON and a manifest. Global merging prefixes each repository's nodes before
linking cross-repository calls (`graphify@10e7522:graphify/global_graph.py:96-105,124-180`). Its classifier covers
code, Markdown, PDFs, images, video, and SQL (`graphify@10e7522:graphify/detect.py:29-56`). Markdown extraction
handles wikilinks, source citations, and bounded frontmatter
(`graphify@10e7522:graphify/extractors/markdown.py:36-50,117-167`). This is useful for a later derived graph over
goals, decisions, code, and schemas.

The MCP server exposes graph queries with a token budget and `get_section` with a character cap
(`graphify@10e7522:graphify/serve.py:3393-3406,3460-3477`). It also reloads graph contexts on demand
(`graphify@10e7522:graphify/serve.py:142-193`). Port only deterministic graph construction and bounded source reads.
Keep the graph rebuildable from evidence and outside the accept path.

Do not port its hooks or strict-mode denials, which inject reminders and can block ordinary reads
(`graphify@10e7522:graphify/cli.py:30-58,95-123`). Those conflict with D15. Its Python runtime and MCP process also
fail Role A fit. Potpie is the cleaner second donor for one read trunk over a graph backend
(`potpie@ee4a246:potpie/context-engine/src/potpie_context_engine/application/services/graph_service.py:1-19,156-168`),
but its graph, queue, and storage services stay outside the pilot.

## 4. Proprietary baseline: Obsidian

Obsidian is a product baseline, not a source checkout, so I make no implementation claim about it. The useful working
agreement is a Markdown vault with wikilinks and frontmatter, where a person separates candidate notes from promoted
notes. It resembles `basic-memory` and `gbrain` at the file layer, not our signed publication layer.

Frontmatter should be a deterministic projection. It can carry `workItemRef`, publication revision, `validFrom`,
`recordedAt`, correction, proposal digest, and support pointers. The projector must sort fields and preserve source
bytes needed for byte-stable replay. Human edits to that frontmatter cannot change the WorkItem head. They become
new proposals or remain unaccepted text.

The candidate-to-promoted distinction maps to our existing states. An agent creates a proposal. Benjamin reviews its
support and signs Accept, Reject, or Withdraw. The accepted version appears only after that signed commit. A sync
client or Git merge cannot perform the promotion, unlike an ordinary vault edit.

Obsidian-style local-first files are useful for reading and long-term custody. They do not solve concurrent authority.
Git can transport the projection and show conflicts, but it cannot supply the passkey assertion, the two clocks, the
probe answers, or the aggregate's atomic accept. D20 keeps this entire workflow out of the pilot.

## 5. Donor blueprints

### 5a. Candidate pilot changes (Goals 1-3)

#### Proposed `supersedes:` reversals

None. I propose no reversal of D01, D14, D15, D20, or any other decision in D01-D32. The donors strengthen the existing
boundary instead of reopening it. In particular, D14 still assigns writes to the scoped CLI, D15 still requires an
explicit read, and D20 still forbids offline queues and reads.

#### Non-reversing refinements

**Goal 1, `knowledge-domain`.** Make no change. Keep the domain in memory and keep every donor implementation outside the
package. Existing closed fields, pointers, digest checks, and receipt resends already cover the useful invariants.

**Goal 2, `knowledge-surfaces`.**

1. Give `get-work-item` two output forms. Text prints the existing sentence and support pointers. `--json` prints the
   existing `WorkItemAnswer` and echoes the requested `validAt` and `knownAt`. Both preserve correction and withdrawal
   state. Neither returns notes, evidence excerpts, generated summaries, or another session's pending text.
2. Keep `list-my-proposals` summary-first and paged. Show `proposalId`, item, claimed state, status, `submittedAt`, and a
   next cursor. A `--verbose` view adds the existing digest, support, probes, and return reason without a new read or a
   second full-evidence payload.
3. Make CLI transport behavior script-safe. `--json` writes exactly one JSON value to stdout. Progress and diagnostics go
   to stderr. `Answered`, `NotKnown`, and `Withdrawn` are successful reads. Invalid input, server refusal, and transport
   failure use distinct nonzero exits.
4. Make proposal retries explicit. A new invocation generates `proposalId` and `commandId` and prints them to stderr
   before sending. A retry accepts the same two ids and reuses them. The CLI never writes a queue, spool, cache, hook,
   or memory file, and it performs no automatic retry.
5. Keep MCP at two tools, `GetWorkItem` and `ListMyProposals`, with short schemas and read-only annotations. Return the
   same typed answers as the CLI. Register no write tools, resources, prompts, startup instructions, or session hooks.
6. Extend goal 2's CLI and MCP tests to prove stdout and stderr separation, stable retry ids, cursor continuation, no
   startup instructions, and no local file on connection failure. Record response bytes and follow-up call counts in the
   private measures page during goal 3.

**Goal 3, `knowledge-app`.** Keep the screens and signed rulings unchanged. Use the existing paired run to compare
compact reads with the month-one baseline, including response bytes and retrieval calls, on the private measures page.
Do not add bulk accept, a queue cap, a session-start list, or a public per-agent ranking.

### 5b. Later-gate blueprints (Planes 0-5)

**Plane 0, retained evidence.** When a portable archive reader exists, write an append-only export with a versioned
manifest, event sequence, content digests, and a final commit record. Memvid's WAL and hashed-footer checks are the
donor (`memvid@e6bd9f7:src/io/wal.rs:102-154`, `memvid@e6bd9f7:src/footer.rs:74-118`). Keep original evidence in
Git and `agent-record`. The archive is a transport copy, not an offline queue or a second authority.

**Plane 1, deterministic projections.** When a non-model reader needs Markdown, project each publication into a
stable file with frontmatter and support pointers. Use `basic-memory`'s separate content, file, and section checksums
as the model (`basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:289-297,372-411`). Add a code-and-document
graph only after a reader misses exact identity, using Graphify's repository prefixes and Potpie's one-read-trunk idea
(`graphify@10e7522:graphify/global_graph.py:137-180`,
`potpie@ee4a246:potpie/context-engine/src/potpie_context_engine/application/services/graph_service.py:156-168`).

**Plane 2, bitemporal claims.** Keep the current signed WorkItem versions and as-of fold. Do not adopt a donor's mutable
note, observation, or memory as a claim store. If archive and projection formats change, version those formats and include
`validFrom`, `recordedAt`, correction, and the signed head in every exported version.

**Plane 3, curated memory.** Use Obsidian's candidate-to-promoted working agreement and Trail's reviewable bundle summary
as UX references (`Trail-Code@d8a59c1:src/cloud/share-bundle.ts:1-13,219-238`). Promotion still requires the existing
signed ruling. No LLM-generated concept, session summary, or similarity match may publish or supersede a claim.

**Plane 4, governed reads and retrieval.** Start with exact WorkItem identity and bounded pointers. After the measured
miss-rate gate, add QMD-style FTS5, weighted RRF, and optional chunk reranking over a rebuildable index
(`qmd@335195b:src/store.ts:6048-6090,6929-6942,7124-7188`). Keep the no-rerank path as the deterministic fallback. Add
`claude-mem`'s search, timeline, and selected-detail progression only for session evidence
(`claude-mem@19472b6ab:src/shared/progressive-search.ts:193-241`). Deja's exact-id-first lookup is the simplest session
pointer rule (`deja-vu@2ad03e0e:cmd/deja/mcp_context.go:44-86,96-110`).

**Plane 5, background improvement.** Run indexing and rechecks as separate jobs whose output is a projection or
proposal, never an accepted mutation. Do not run per-session MCP workers or prompt hooks. If disconnected work later
earns D20's new decision, use an explicit outbox with stable ids, per-item receipts, and human-visible replay. Trail's
resumable sync is a mechanics reference, not permission for ambient capture
(`Trail-Code@d8a59c1:src/cloud/share-sync.ts:75-106,127-143`).

## 6. Anti-patterns and failure modes observed in source

- **Copyleft and source-available traps.** `basic-memory` declares AGPL-3.0-or-later
  (`basic-memory@ad3694e0:pyproject.toml:7`). `byterover-cli` declares ELv2 and forbids a hosted or managed service
  (`byterover-cli@1052ac1a:LICENSE:1-12`). Neither crosses Role A. ELv2 also fails the requested OSI test.
- **MCP process amplification.** QMD documents stdio as the default and HTTP as the way to avoid repeated model
  loading (`qmd@335195b:README.md:133-151`). Graphify defaults to stdio too
  (`graphify@10e7522:graphify/serve.py:4132-4148`). The earlier basic-memory rollout removed per-conversation
  frontends after they consumed about 8.1 GiB PSS (`standards/memory-architecture/04-decision-log.md:366-391`).
  Keep our MCP on the existing HTTP host.
- **Hook fragility and hidden background work.** `claude-mem` retries a refused worker connection
  (`claude-mem@19472b6ab:src/servers/mcp-server.ts:152-161`). Graft runs upkeep when its MCP starts
  (`Trail-Code@d8a59c1:src/mcp/server.ts:101-123`). Our read route should hold no worker, reconnect loop, installer,
  or configuration writer.
- **Prompt injection by design.** `claude-mem` can return semantic `additionalContext` during session initialization
  (`claude-mem@19472b6ab:src/cli/handlers/session-init.ts:224-268`). AgentMemory has an opt-in session-start context
  response (`agentmemory@041527b:src/hooks/session-start.ts:13-19,89-113`). D15 rejects both for the pilot.
- **Token bloat through tools and payloads.** Graft notes that six tool schemas cost context every turn and hides
  them when no graph exists (`Trail-Code@d8a59c1:src/mcp/server.ts:71-94`). QMD's main query schema carries a long
  strategy guide (`qmd@335195b:src/mcp/server.ts:335-398`). Our two short tools and compact answers avoid that cost.
- **Unreviewed automatic authority.** AgentMemory supersedes the first latest memory above 0.7 Jaccard similarity
  and removes it from search (`agentmemory@041527b:src/functions/remember.ts:138-149,159-197`). That is not a
  correction with evidence and a signature. It must never cross our publication boundary.
- **Automatic capture after one consent.** Trail's first bundle has review and exclusion, but continuous mode sends
  new sessions from a detached hook (`Trail-Code@d8a59c1:src/cloud/share-sync.ts:1-11`). Initial review does not
  make every later capture reviewed. Our CLI sends only an explicit proposal.
- **Read-side writes.** Graft refreshes the graph before most MCP reads
  (`Trail-Code@d8a59c1:src/mcp/tools.ts:249-258`), and Graphify reloads changed graphs
  (`graphify@10e7522:graphify/serve.py:177-193`). A read-only protocol annotation does not make those side effects
  acceptable here. Our MCP performs no index build or file mutation.
- **Local files mistaken for authority.** QMD can degrade vector support while preserving BM25
  (`qmd@335195b:src/db.ts:44-62`), and basic-memory tracks file materialization separately from accepted content
  (`basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:289-308`). Both reinforce the packet's rule:
  projections may degrade or rebuild, while the signed instance history stays authoritative.
- **Full-document reranking and retrieval.** QMD explicitly reranks selected chunks rather than whole bodies
  (`qmd@335195b:src/store.ts:7095-7097,7177-7188`). `claude-mem` caps detail count and response bytes
  (`claude-mem@19472b6ab:src/shared/progressive-search.ts:65-66,162-181`). Do not ship an unbounded evidence dump.
- **Silent degraded answers.** Deja resolves an exact session id before lexical search and reports the id it served
  (`deja-vu@2ad03e0e:cmd/deja/mcp_context.go:44-50,96-110`). Its read-only SQLite calls also surface stalls as
  errors (`deja-vu@2ad03e0e:internal/sources/sqliteread.go:67-88`). My CLI must report `NotKnown`, `NotChecked`,
  and transport failure distinctly instead of treating them as an empty memory.

## 7. Sceptic claim ledger (L11-01 to L11-20)

Each claim is falsifiable by opening the cited line at the same commit. Recommendations and projections are outside this
ledger. These are the source facts that carry them.

| Id | Load-bearing claim and exact citation |
| --- | --- |
| L11-01 | `basic-memory` is AGPL-3.0-or-later, so it fails this task's Role A license gate. `basic-memory@ad3694e0:pyproject.toml:7` |
| L11-02 | `basic-memory` stores accepted Markdown, database and file versions and checksums, and materialization state separately. `basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:255-308` |
| L11-03 | `bm_read` supports sections, lines, token limits, and metadata-only reads with a checksum. `basic-memory@ad3694e0:src/basic_memory/mcp/tools/read.py:38-89,125-138` |
| L11-04 | `gbrain` windows omit full-content fields, and auto mode can return an outline plus a first window. `gbrain@17838ef5cb:src/core/ops/get-page-body.ts:1-33,73-97` |
| L11-05 | `gbrain` section reads cap output and name the next `get_page` window for omitted text. `gbrain@17838ef5cb:src/core/ops/get-page-slice.ts:150-155,208-215` |
| L11-06 | QMD's FTS query calls SQLite `bm25` with weights 1.5, 4.0, and 1.0. `qmd@335195b:src/store.ts:5335-5354` |
| L11-07 | QMD uses weighted reciprocal rank fusion with default `k = 60`. `qmd@335195b:src/store.ts:6048-6064` |
| L11-08 | QMD can skip LLM reranking, and its rerank path sends selected chunks rather than full documents. `qmd@335195b:src/store.ts:7095-7097,7124-7174,7177-7188` |
| L11-09 | `claude-mem` stores session and generated memory rows in SQLite and maintains an FTS5 projection with triggers. `claude-mem@19472b6ab:src/storage/sqlite/schema.ts:55-121,197-222,299-328` |
| L11-10 | `claude-mem`'s progressive backend has search, timeline, and fetch stages, with defaults of 20 index rows, 3 details, and depth 2. `claude-mem@19472b6ab:src/shared/progressive-search.ts:23-28,89-108` |
| L11-11 | `claude-mem` can inject semantic `additionalContext` while initializing a prompt. `claude-mem@19472b6ab:src/cli/handlers/session-init.ts:224-268` |
| L11-12 | Graft node files carry source hashes and links in frontmatter, with a generated block and a preserved human region. `Trail-Code@d8a59c1:src/context/node-file.ts:1-22,280-323` |
| L11-13 | Trail's continuous sharing sends changed sessions from a detached session-start child and records per-item state. `Trail-Code@d8a59c1:src/cloud/share-sync.ts:1-11,75-106,127-143` |
| L11-14 | MV2 has a 4 KiB header followed by an embedded WAL. `memvid@e6bd9f7:src/constants.rs:1-23` |
| L11-15 | MV2's footer scan verifies the TOC hash before accepting the latest commit. `memvid@e6bd9f7:src/footer.rs:74-118` |
| L11-16 | Graphify prefixes repository nodes before composing the global graph and linking cross-repo calls. `graphify@10e7522:graphify/global_graph.py:124-180` |
| L11-17 | `byterover-cli` is Elastic License 2.0, which is not an OSI license and forbids a hosted or managed service. `byterover-cli@1052ac1a:LICENSE:1-12` |
| L11-18 | AgentMemory automatically supersedes a latest memory above 0.7 Jaccard similarity and removes its old search entries. `agentmemory@041527b:src/functions/remember.ts:138-149,186-197` |
| L11-19 | Potpie's local extras include FalkorDB, embedded vector storage, Neo4j, and Postgres options. `potpie@ee4a246:potpie/context-engine/pyproject.toml:20-54` |
| L11-20 | Deja opens SQLite stores read-only, and its MCP context path resolves an exact session id before lexical search. `deja-vu@2ad03e0e:internal/sources/sqliteread.go:67-88`, `deja-vu@2ad03e0e:cmd/deja/mcp_context.go:44-60,96-110` |
