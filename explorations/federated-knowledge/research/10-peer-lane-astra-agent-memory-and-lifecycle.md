---
type: Research
title: "Peer lane 10, GPT-6.2 Astra: persistent agent memory, scopes and lifecycle"
description: "Compares eighteen memory systems against the pilot's rules for evidence, signing and scoped reads."
---

# Verdict

Keep the signed publication as the only answer to "is this work item blocked?"
A scheduler can notice a contradiction, an observer can suggest a cause, and a cache can point to a source.
Only an organization admin's ruling may change the answer. None of the eighteen candidates earns product adoption.
EverOS offers the strongest defense against counting a summary twice. Honcho shows how one observation can appear
in several peers' memories. Mastra shows exactly where a Cloudflare storage adapter runs out of capabilities.
Keep D11 to D17. In Goals 1 to 3, exercise duplicate evidence, crossed organizations and a withdrawn answer.
Evaluate background memory after the pilot can measure an actual retrieval miss.

## Cluster census and Role A / Role B scorecard

Each role has one of four verdicts. For an AGPL or commercial component, Port pattern means independently implement
the published idea. No candidate warrants Vendor/Fork.
Role B adoption is limited to the operator surface named here. It grants no credential, publication authority or
right to copy service code into the product.

|Project (@sha)|Verified license|Runtime / stack|Data & storage model|Role A verdict|Role B verdict|Why|
| --- | --- | --- | --- | --- | --- | --- |
|mem0@50d6f443|Apache-2.0|Py/TS, HTTP|Vectors, history|Port pattern|Port pattern|Scoped recall, inferred writes|
|supermemory@9e676f1c|MIT clients|TS, Workers|Docs, memories|Port pattern|Port pattern|Private engine|
|OpenViking@6f9f69c8d|AGPL-3.0|Py, HTTP|URI tree, levels|Port pattern|Port pattern|Read tiers, strong copyleft|
|EverOS@fd5f135|Apache-2.0|Py, HTTP|Markdown, indexes|Port pattern|Adopt|Local, inspectable files|
|MemOS@3a16e5fe|Apache-2.0|Py, HTTP|Typed cubes|Port pattern|Leave / Anti-pattern|Useful tiers, scheduler overhead|
|honcho@90f8b13e|AGPL-3.0|Py, PG|Directional documents|Port pattern|Port pattern|Peer provenance, copyleft|
|LongMemory@0ed8058|Apache-2.0|Node/TS|SQLite graph|Port pattern|Adopt|Immutable identity, local CLI|
|MemMachine@f5c1628|Apache-2.0|Py, HTTP|Episodes, features|Leave / Anti-pattern|Leave / Anti-pattern|Model writes|
|memobase@358c16b|Apache-2.0|Py, HTTP|PG, Redis profiles|Port pattern|Leave / Anti-pattern|Two-key cache|
|memanto@f2556b0|Apache-2.0 core|Py, HTTP|Namespace docs|Leave / Anti-pattern|Port pattern|Expiry stamps|
|mastra@284926d9dc|Apache-2.0 + EE|TS, D1/DO|Threads, resources|Port pattern|Port pattern|Adapter limits|
|julep@fc74d079|Apache-2.0|Py, Temporal|Revisioned JSON|Port pattern|Port pattern|Retry contract|
|letta@8816d3a85|Apache-2.0|Redirect|V1 blocks, passages|Port pattern|Port pattern|Retired server|
|Claude Code auto-memory|Commercial|CLI|Markdown index|Leave / Anti-pattern|Adopt|Private operator notes|
|Codex memories@142cc38e|Apache-2.0 CLI|Rust|Rollouts, files|Port pattern|Adopt|Consolidation lock|
|Cursor rules / Memories|Commercial|Editor|Project rules|Leave / Anti-pattern|Adopt|Reviewable rules|
|Supermemory Cloud|Proprietary|HTTPS|Scoped graph API|Leave / Anti-pattern|Leave / Anti-pattern|Private engine|
|Mem0 Platform|Closed service|HTTPS/MCP|Account memories|Leave / Anti-pattern|Leave / Anti-pattern|External custody|

### How to read the gates

Role A needs permissive OSI terms for the code shipped, a source-buildable implementation, a Workers or service
boundary, and exclusive repo ownership of accepted claims. HTTP can solve transport. It cannot establish who may
rule. The TypeScript and Effect v4 pilot on Workers uses `@alchemy.run/domain`, D1 and Durable Objects. It puts its
organization and item in the aggregate key, commits state, events, receipt and outbox together, and restricts ruling
routes to an admin person with a passkey. Better Auth keeps the credential in PostgreSQL. The passkey challenge over
a ruling digest still needs its Goal 2 proof.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:95`
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:76`
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:160`
`inventory-import@61e8983749:explorations/federated-knowledge/BRIEF.md:115`

D11 makes the host label each pointer. D12 and D13 require a holding probe for an agent's Cleared or Refuted, with
the Cleared checked at submit and again at accept. D14 separates CLI proposal from read-only MCP. D15 makes
disclosure a pull by item. D16 signs each ruling. D17 preserves submit and signed accept even for the reviewer's own
claim and labels it self-accepted. D30 to D32 settle admin eligibility, PostgreSQL passkeys and recovery with two
registered keys. None of the donor lifecycles substitutes for those steps.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:37`
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:43`
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:675`

Role B "Adopt" means EverOS for local, disposable notes, LongMemory for operator graph inspection, Claude Code and
Codex for their own local recall, and Cursor for reviewed project rules. These are suitability judgments from source
or documented behavior. No installs, builds, model runs or hosted tenant tests were part of this review.

The earlier Beep assessment assigns semantic memory a cache role. Its Mem0 report identifies the additive write
path. Its Supermemory report distinguishes the public graph surface from the engine. The pins below confirm those
boundaries and update the concrete interfaces. The context graph assessment marks its former workstation services
historical.
`beep-effect@4ea81404b8e:standards/memory-architecture/05-context-graph-capability-assessment.md:3`
`beep-effect@4ea81404b8e:standards/memory-architecture/05-context-graph-capability-assessment.md:62`
`beep-effect@4ea81404b8e:docs/agent-memory-infra/mem0-clone.md:21`
`beep-effect@4ea81404b8e:docs/agent-memory-infra/supermemory-clone.md:3`

### Source and license receipts

These are root licenses and runtime manifests for the local rows. A manifest establishes what the author ships. It
does not certify the licenses of every optional dependency or prove a build. A private engine, archived
implementation or commercial subdirectory is identified separately below.

- `mem0@50d6f443:LICENSE:2` and `mem0@50d6f443:mem0-ts/package.json:24`.
- `supermemory@9e676f1c:LICENSE:1` and `supermemory@9e676f1c:package.json:14`.
- `OpenViking@6f9f69c8d:LICENSE:1` and `OpenViking@6f9f69c8d:pyproject.toml:19`.
- `EverOS@fd5f135:LICENSE:2` and `EverOS@fd5f135:pyproject.toml:62`.
- `MemOS@3a16e5fe:LICENSE:2` and `MemOS@3a16e5fe:pyproject.toml:43`.
- `honcho@90f8b13e:LICENSE:1` and `honcho@90f8b13e:pyproject.toml:11`.
- `LongMemory@0ed8058:LICENSE:2` and `LongMemory@0ed8058:package.json:4`.
- `MemMachine@f5c1628:LICENSE:2` and `MemMachine@f5c1628:packages/server/pyproject.toml:13`.
- `memobase@358c16b:LICENSE:2` and `memobase@358c16b:src/server/api/pyproject.toml:8`.
- `memanto@f2556b0:LICENSE:3` and `memanto@f2556b0:pyproject.toml:37`.
- `mastra@284926d9dc:LICENSE.md:15` and `mastra@284926d9dc:ee/LICENSE:7`.
- `julep@fc74d079:LICENSE:2` and `julep@fc74d079:pyproject.toml:39`.
- `letta@8816d3a85:LICENSE:2` and `letta@8816d3a85:README.md:38`.

**Source-build boundary.** OpenViking, EverOS and MemOS supply Python build backends. Honcho's image copies the
service source. LongMemory compiles TypeScript and copies its SQLite schema. Memobase builds the API from the local
checkout. Memanto builds a companion image and delegates storage to a backend. This evidence does not establish a
source build of every external model or backend. For the product, leave AGPL code outside the distribution and keep
permissively licensed services behind the same authority gate. No inference service needs access to the Better Auth
store.
`OpenViking@6f9f69c8d:pyproject.toml:9`
`EverOS@fd5f135:pyproject.toml:142`
`MemOS@3a16e5fe:pyproject.toml:154`
`honcho@90f8b13e:Dockerfile:66`
`LongMemory@0ed8058:package.json:40`
`memobase@358c16b:src/server/docker-compose.yml:56`
`memanto@f2556b0:docker-compose.yml:3`
`memanto@f2556b0:memanto/app/clients/onprem.py:145`

## Deep source dives

### OpenViking

The URI resolver derives a user root from the request context and exposes resource, agent and permitted user roots.
Its filesystem maps the URI under an account-specific prefix. L0, L1 and L2 mean abstract, overview and detail. Both
summary reads authorize the URI before resolving its path. For D15, borrow the order of disclosure. On an explicit
item request, return the closed fields and evidence pointers. Only an authorized reader opening a particular pointer
should fetch its source.
`OpenViking@6f9f69c8d:openviking/core/namespace.py:162`
`OpenViking@6f9f69c8d:openviking/core/namespace.py:186`
`OpenViking@6f9f69c8d:openviking/storage/viking_fs/_access.py:940`
`OpenViking@6f9f69c8d:openviking/core/context.py:34`
`OpenViking@6f9f69c8d:openviking/storage/viking_fs/_semantic.py:89`
`OpenViking@6f9f69c8d:openviking/storage/viking_fs/_semantic.py:121`

Its merge prompt asks for matching identity and preservation of each fact before replacement. The extraction loop
applies field merge operations. These are good questions for a reviewer. A prompt cannot prove identity or
independence. D23 already specifies exact equality of state and full dependency reason including target when closing
competing proposals. Substituting semantic similarity could close a different dependency.
`OpenViking@6f9f69c8d:openviking/session/memory/merge_policy.py:7`
`OpenViking@6f9f69c8d:openviking/session/memory/extract_loop.py:1505`
`inventory-import@61e8983749:explorations/federated-knowledge/BRIEF.md:93`

### Letta

The requested pin has no runtime manifest or storage implementation. Its README locates active work in another
repository and identifies the V1 server as retired. For reproducible historical evidence I read its pre-archive
parent, `56ba9c255`, directly from Git. At that revision a block has a character limit and an agent-read-only flag.
The join gives each agent a unique block label. Archival passages carry an organization and archive index. This
separates small working state from searchable historical material.
`letta@8816d3a85:README.md:5`
`letta@8816d3a85:README.md:38`
`letta@56ba9c255:pyproject.toml:107`
`letta@56ba9c255:letta/schemas/block.py:20`
`letta@56ba9c255:letta/schemas/block.py:36`
`letta@56ba9c255:letta/orm/blocks_agents.py:12`
`letta@56ba9c255:letta/orm/passage.py:94`

The historical Git-enabled block manager commits an edit and then syncs it to PostgreSQL under the actor's
organization. The voice sleeptime agent can persist a replacement value in its target block. A Git revision answers
which text changed. It does not bind that change to the reviewed proposal, current head, ruling and command. Borrow
bounded scratch blocks and scheduled review. Give a background worker a proposal credential only.
`letta@56ba9c255:letta/services/block_manager_git.py:106`
`letta@56ba9c255:letta/services/block_manager_git.py:226`
`letta@56ba9c255:letta/services/block_manager_git.py:242`
`letta@56ba9c255:letta/agents/voice_sleeptime_agent.py:157`
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:199`

### Honcho

Workspace, peer, session and message are separate tenant-partitioned models. Collection uniqueness includes tenant,
workspace, observer and observed peer. The workspace route compares the requested workspace with the JWT for
non-admin callers. The dialectic takes the two peers in distinct roles. This can represent "session A believes the
step is blocked" without asserting that the step is blocked for the organization.
`honcho@90f8b13e:src/models.py:311`
`honcho@90f8b13e:src/models.py:408`
`honcho@90f8b13e:src/models.py:478`
`honcho@90f8b13e:src/models.py:550`
`honcho@90f8b13e:src/models.py:860`
`honcho@90f8b13e:src/routers/workspaces.py:78`
`honcho@90f8b13e:src/dialectic/core.py:111`

The deriver turns one model response and its message IDs into observations, then saves that representation for each
observer. A source edge deliberately permits an unresolved or independently deleted source. Counting the resulting
collections as independent witnesses would inflate support. D11 should count the underlying retained pointer. A
missing source cannot become evidence by appearing in two peer cards.
`honcho@90f8b13e:src/deriver/deriver.py:244`
`honcho@90f8b13e:src/deriver/deriver.py:268`
`honcho@90f8b13e:src/models.py:1172`

### Mastra

The working-memory tool can atomically merge structured fields for a resource where the store supports it. Semantic
recall can add remembered messages or a system message to the live prompt. The observer extracts from history and
the reflector condenses the observations. The reflector call actually receives active observations. These are three
different write or delivery paths. D15 rules out automatic delivery even when retrieval itself is tenant-correct.
`mastra@284926d9dc:packages/memory/src/tools/working-memory.ts:286`
`mastra@284926d9dc:packages/core/src/processors/memory/semantic-recall.ts:287`
`mastra@284926d9dc:packages/memory/src/processors/observational-memory/index.ts:8`
`mastra@284926d9dc:packages/memory/src/processors/observational-memory/observational-memory.ts:4713`

There is real TypeScript/D1/DO code. The D1 store creates thread, message and resource tables and can match a thread
against a supplied resource. Both Cloudflare memory classes inherit a base whose observational-memory capability
defaults to false. Neither overrides that flag here. Building the processor on an unsupported store skips it or
throws. The memory package uses Zod and peers on Mastra core. I found no evidence here of an Effect v4 or Alchemy
domain adapter. Port the observer design only after a retrieval trial earns it. Keep enterprise source out of either
port.
`mastra@284926d9dc:stores/cloudflare-d1/src/storage/domains/memory/index.ts:96`
`mastra@284926d9dc:stores/cloudflare-d1/src/storage/domains/memory/index.ts:115`
`mastra@284926d9dc:stores/cloudflare-d1/src/storage/domains/memory/index.ts:384`
`mastra@284926d9dc:stores/cloudflare/src/do/storage/domains/memory/index.ts:97`
`mastra@284926d9dc:packages/core/src/storage/domains/memory/base.ts:68`
`mastra@284926d9dc:packages/memory/src/index.ts:5635`
`mastra@284926d9dc:packages/memory/package.json:72`
`mastra@284926d9dc:packages/memory/package.json:95`

### EverOS

EverOS treats readable Markdown as the source, tracks file changes in SQLite, and projects profiles into LanceDB.
The write path fsyncs the temporary file before replacement. The scanner reconciles changes made by an external
editor. The HTTP API defaults to loopback and documents the absence of built-in authentication. This suits one
operator inspecting their own notes. Applying that trust model to shared team files would let an editor change the
basis for future recall without a ruling.
`EverOS@fd5f135:src/everos/infra/persistence/markdown/_base/writer.py:171`
`EverOS@fd5f135:src/everos/infra/persistence/sqlite/_tables/md_change_state.py:68`
`EverOS@fd5f135:src/everos/infra/cascade/_projections/user_profile.py:1`
`EverOS@fd5f135:src/everos/infra/cascade/scanner.py:9`
`EverOS@fd5f135:src/everos/config/default.toml:22`

Its profile extractor selects episodes whose parent is a memcell and checks the underlying cell still exists. The
code explains why it excludes merged reflections. Their input episodes already entered the profile. It also
acknowledges that crash recovery can fold an episode twice. This is the closest donor for D11. Resolve the original
source again before proposing. Multiple renderings or retries can never add independent support. The owner-directory
deletion preserves today's ID counters across recovery, a useful precedent for keeping withdrawn identifiers from
being reassigned.
`EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:34`
`EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:146`
`EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:162`
`EverOS@fd5f135:src/everos/infra/persistence/markdown/owner_dir.py:3`

### MemOS

The general cube initializes configured textual, activation and parameter memories. Its loader accepts a preference
memory too and checks the schema before loading. The user manager tests whether an active user owns or shares a
cube. The API-key middleware's authentication switch defaults off. Cube membership and a credential bound to a
caller solve separate problems. Goal 2 must derive the organization from the host credential on every route.
`MemOS@3a16e5fe:src/memos/mem_cube/general.py:28`
`MemOS@3a16e5fe:src/memos/mem_cube/general.py:62`
`MemOS@3a16e5fe:src/memos/mem_user/user_manager.py:305`
`MemOS@3a16e5fe:src/memos/api/middleware/auth.py:33`

The reorganization handler fetches named memories but calls remove-and-refresh on the text memory manager with a
user name. The call's granularity is broader than one publication. Use tier-specific rebuilds and capacity limits
for disposable indexes. A cache refresh must preserve the accepted revision, both clocks and every signed
disposition even if that cache drops an item.
`MemOS@3a16e5fe:src/memos/mem_scheduler/task_schedule_modules/handlers/mem_reorganize_handler.py:230`
`MemOS@3a16e5fe:src/memos/mem_scheduler/task_schedule_modules/handlers/mem_reorganize_handler.py:243`

### Supermemory

The MIT graph types distinguish a source edge from the three memory relationships, record forgotten and inferred
status, and return documents with their associated memories. Product docs describe indexing chunks first and
creating memories in a second phase. The MCP Worker has a Durable Object binding and delegates memory creation to a
client for the chosen namespace. The downloadable local engine comes from a separate non-public codebase. These
facts establish a buildable interface and a visible data contract, with no source evidence for backend conflict
resolution.
`supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:31`
`supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:54`
`supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:72`
`supermemory@9e676f1c:apps/docs/concepts/how-it-works.mdx:117`
`supermemory@9e676f1c:apps/mcp/wrangler.jsonc:25`
`supermemory@9e676f1c:apps/mcp/src/server/tools/save-memory.ts:31`
`supermemory@9e676f1c:apps/docs/self-hosting/overview.mdx:20`

The v5 API uses one namespace in the URL. Former container tags name those same partitions. Vendor docs promise a
forbidden response for a namespace outside a restricted grant. The visible MCP code computes effective display
permissions. It cannot establish that the private server enforces its promise. Retain the distinction between an
address, a grant, a dependency edge and evidence authorship. An inferred relation may warrant a challenge. Only a
signed ruling can correct the publication.
`supermemory@9e676f1c:apps/docs/concepts/container-tags.mdx:104`
`supermemory@9e676f1c:apps/docs/concepts/container-tags.mdx:144`
`supermemory@9e676f1c:apps/mcp/src/server/auth/rbac.ts:17`
`supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:1`

### Mem0

The OSS TypeScript entry and self-host HTTP server are real. Compose builds the API from source and supplies
pgvector. The create route authenticates, requires a user, agent or run identifier, then passes the request's
identifiers into the engine. Treat those identifiers as retrieval dimensions. The handler alone does not establish
the organization owning a work item. Our route must establish that from current membership.
`mem0@50d6f443:mem0-ts/package.json:24`
`mem0@50d6f443:server/docker-compose.yaml:5`
`mem0@50d6f443:server/docker-compose.yaml:33`
`mem0@50d6f443:server/main.py:368`

The often-cited ADD/UPDATE/DELETE prompt survives in the tree. V3 automatic ingestion in Python and TS selects the
additive prompt. It hashes extracted text against retrieved hashes and the current batch. Python inserts vectors,
falls back to single inserts, and records ADD history for confirmed records. Update and delete remain explicit
operations. Paraphrases can survive exact-text deduplication. Conversely, two independent witnesses can use
identical words. Preserve canonical source pointers and ruling digests, regardless of text equality.
`mem0@50d6f443:mem0/configs/prompts.py:176`
`mem0@50d6f443:mem0/memory/main.py:944`
`mem0@50d6f443:mem0-ts/src/oss/src/memory/index.ts:912`
`mem0@50d6f443:mem0/memory/main.py:1009`
`mem0@50d6f443:mem0/memory/main.py:1052`
`mem0@50d6f443:mem0/memory/main.py:1096`
`mem0@50d6f443:mem0/memory/main.py:1829`
`mem0@50d6f443:mem0/memory/main.py:1883`

### Five further source comparisons

**LongMemory.** SQLite keys nodes by tenant, user and node. A trigger rejects changes to selected identity fields
including content, valid-from and observed-at. Other fields include grounding, confidence, salience and recorded-at.
Its decay calculation uses reinforcement and salience. Port the immutable identity test and keep decay in a read
projection. This is a practical Node CLI for operator inspection. A high retention score cannot answer who signed a
version.
`LongMemory@0ed8058:src/stores/sqlite/schema.sql:21`
`LongMemory@0ed8058:src/stores/sqlite/schema.sql:48`
`LongMemory@0ed8058:src/core/memory/decay_engine.ts:73`
`LongMemory@0ed8058:package.json:30`

**MemMachine.** Its API combines organization and project for project identity. Episodic entries preserve producer
and recipient. Its semantic model expressly represents model-issued add/delete commands over features. Compose
includes PostgreSQL and Neo4j. Neither a second profile service nor its infrastructure is warranted by the pilot's
one-item query.
`MemMachine@f5c1628:packages/common/src/memmachine_common/api/spec.py:347`
`MemMachine@f5c1628:packages/server/src/memmachine_server/common/episode_store/episode_model.py:29`
`MemMachine@f5c1628:packages/server/src/memmachine_server/semantic_memory/semantic_model.py:21`
`MemMachine@f5c1628:docker-compose.yml:12`
`MemMachine@f5c1628:docker-compose.yml:38`

**Memobase.** The profile cache and database read both key by project and user. The project secret is verified
separately. The stack includes pgvector and Redis. Its buffer flush explicitly flags duplicate work on parallel
calls. Port the paired cache and store predicates. An async flush needs idempotency before its output can count
toward any review total.
`memobase@358c16b:src/server/api/memobase_server/controllers/profile.py:78`
`memobase@358c16b:src/server/api/memobase_server/controllers/profile.py:95`
`memobase@358c16b:src/server/api/memobase_server/auth/token.py:30`
`memobase@358c16b:src/server/docker-compose.yml:4`
`memobase@358c16b:src/server/docker-compose.yml:23`
`memobase@358c16b:src/server/api/memobase_server/controllers/buffer.py:124`

**Memanto.** Its single-tenant companion accepts a management credential or local caller under its management
policy. The on-prem client exposes a namespace and document backend. The active writer drops legacy supersession and
TTL fields, stamps expiry, and maps retired status values to active on update. The README's description of
supersession alone therefore does not establish a durable correction chain. A migration or edit must never revive a
withdrawn publication. Port the explicit expiry attribution for operator notes only.
`memanto@f2556b0:memanto/app/routes/auth_deps.py:243`
`memanto@f2556b0:memanto/app/clients/onprem.py:139`
`memanto@f2556b0:memanto/app/services/memory_write_service.py:55`
`memanto@f2556b0:memanto/app/services/memory_write_service.py:393`
`memanto@f2556b0:README.md:102`

**Julep.** The Temporal session contract assigns mutual exclusion to the workflow ID. Cursor compare-and-swap
handles replay after a crash. It fingerprints canonical JSON and exposes tenant-keyed blob operations. The control
plane separately verifies bearer keys and roles. Port the test that a repeated committed operation returns the prior
revision. A workflow cursor identifies execution state. The ruling in the pilot also depends on who acted and the
publication head that person saw.
`julep@fc74d079:julep/execution/session_store.py:3`
`julep@fc74d079:julep/execution/session_store.py:47`
`julep@fc74d079:julep/execution/session_store.py:151`
`julep@fc74d079:julep/execution/session_store.py:69`
`julep@fc74d079:julep/server/auth.py:43`

## Proprietary and hybrid baselines

**Claude Code auto-memory.** The public repo reserves rights under commercial terms. Its changelog documents shared
auto-memory across worktrees, the 200-line/25 KB index ceiling, and neutralization of tags imitating Claude markup.
The manual says the earlier limit wins at startup and topic files hold the detail. A malicious-looking string and a
factually wrong note are different problems. Escaping markup still leaves a false premise available to the next
session. Adopt local operator notes only. D15 precludes injecting this index into a pilot read. These are documented
client behaviors. The loader's private implementation was unavailable.
`claude-code@4b1d6d21:LICENSE.md:1`
`claude-code@4b1d6d21:CHANGELOG.md:11296`
`claude-code@4b1d6d21:CHANGELOG.md:10788`
`claude-code@4b1d6d21:CHANGELOG.md:5561`
[Claude Code memory manual, "How it works"](https://code.claude.com/docs/en/memory#how-it-works)

**Codex memories.** The local CLI's memory implementation is Apache-2.0. Phase 1 has a retention prune and extracts
from eligible thread rollouts. Phase 2 takes a global lock before selecting bounded inputs for consolidation. An
extension supplies memory read instructions. The vendor distinguishes local Codex memory from ChatGPT web memory and
provides separate per-chat controls for use and contribution. A single consolidation writer and independent
input/output controls fit an operator's journal. Cross-thread summaries cannot confer organization membership or
become independent witnesses.
`codex@142cc38e:LICENSE:1`
`codex@142cc38e:codex-rs/memories/README.md:40`
`codex@142cc38e:codex-rs/memories/write/src/phase1.rs:99`
`codex@142cc38e:codex-rs/memories/write/src/phase2.rs:81`
`codex@142cc38e:codex-rs/memories/write/src/phase2.rs:111`
`codex@142cc38e:codex-rs/ext/memories/src/extension.rs:72`
[Codex client controls](https://learn.chatgpt.com/docs/customization/memories?surface=app)

**Cursor rules and removed editor Memories.** Cursor's rules URL redirects to the Agents Window manual. It describes
version-controlled project rules with explicit globs, always-apply and manual modes. A support reply identifies
removal of editor Memories in 2.1.x and export to an MDC file. A second thread records older content affecting a
user after the UI disappeared. Removal of a UI gives no assurance of erasure. Adopt scoped, reviewed rules for
operator conventions. Their inclusion in a prompt grants no product authority. The proprietary implementation and
behavior on other builds remain unverified.
`inventory-import@61e8983749:explorations/federated-knowledge/research/01-lane-grok-the-field-today.md:97`
[Rules manual](https://docs.grok.com/build/agents-window/rules.md)
[Cursor service terms](https://cursor.com/terms-of-service)
[Removal and export](https://forum.cursor.com/t/144057/3)
[Residual memories](https://forum.cursor.com/t/148254/2)

**Supermemory Cloud.** The public MCP client defaults to the hosted endpoint. Its write tool obtains a namespace
client and saves content. The graph contract exposes source joins and version edges. The vendor says background
dreaming can resolve updates and derive knowledge across facts. The docs distinguish proprietary enterprise models
from the user-supplied local extractor. The backend implementation, isolation enforcement and forgetting latency
remain unverified. Leave the hosted service out of both roles here. Its public types already supply the relevant
design evidence.
`supermemory@9e676f1c:apps/mcp/src/server/index.ts:21`
`supermemory@9e676f1c:apps/mcp/src/server/tools/save-memory.ts:32`
`supermemory@9e676f1c:apps/docs/concepts/graph-memory.mdx:120`
`supermemory@9e676f1c:apps/docs/self-hosting/local-vs-enterprise.mdx:39`

**Mem0 Platform.** The TS client calls the hosted service with a token and has separate add, search, update and
history endpoints. The vendor's MCP docs place memories in the account and let the agent choose when to save or
update. This verifies the transport contract and vendor description only. The cloud database, extraction algorithm,
retention and tenant enforcement remain unverified. No server redistribution grant was established for the hosted
engine. For this operator workflow the OSS pipeline already exposes the mechanism worth examining.
`mem0@50d6f443:mem0-ts/src/client/mem0.ts:221`
`mem0@50d6f443:mem0-ts/src/client/mem0.ts:434`
`mem0@50d6f443:mem0-ts/src/client/mem0.ts:481`
`mem0@50d6f443:mem0-ts/src/client/mem0.ts:542`
`mem0@50d6f443:mem0-ts/src/client/mem0.ts:592`
`mem0@50d6f443:docs/platform/mem0-mcp.mdx:18`

## Donor blueprints

### 5a. Candidate pilot changes for Goals 1 to 3

**Proposed reversals.** `supersedes: []`. I recommend no reversal of D01 to D32. OpenViking's generated summaries
and Claude Code's startup index make an alternative to D15 concrete, but neither shows that startup delivery rescues
more pilot tasks than it harms. A Letta-style background editor would require reopening D08, D14 and D16. No donor
shows that a model can supply the current admin's per-ruling assertion. Keep these as rejected alternatives. The
existing gates are explicit.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:628`
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:199`

**Non-reversing refinements.** Each proposal below fits an existing goal and has an observable result.

1. **Goal 1, source identity.** Extend the existing "3 sessions, 1 source" fixture. Let three pending proposals
   refer to the same retained plan row, including two paraphrases. The queue should show three sessions and one
   source. In a second fixture, two distinct retained check runs have identical text. Keep both source identities
   and preserve their server-assigned authorship labels. D11 permits a self-sourced proposal. It does not let
   aggregate agreement change the label. Honcho's fan-out and Mem0's text hash explain both cases. See L10-05 and
   L10-14.
2. **Goal 1, replay and conflict.** For T-17, retry the signed correction after losing the response. Expect the same
   receipt and one new version. Read it at both record-time cutoffs for December 2. Change only the dependency
   target in another pending proposal. It must stay pending under D23. Replaying a formerly accepted version or
   evicting an in-memory read result must not revive a withdrawal. See L10-17 and L10-19.
3. **Goal 2, identity and evidence resolution.** Use the same item reference in two fixture organizations. A grant
   for the first may read or propose only there. Recheck organization, current head and ruling on the signing route.
   A propose-only credential cannot rule by naming the admin. On evidence resolution ignore submitted labels. A
   claimed model summary with no admissible source fails before submission. An actual Git range with unknown session
   authorship keeps `AuthorUnknown`. The caller gets no excerpt from an unauthorized source.
4. **Goal 3, reviewer load.** In the planned paired run against memory-off, show the existing count of sessions
   beside the count of source pointers. Record whether a repeated source changed a reviewer's assessment, time per
   ruling, and whether the task recovered from or followed a stale answer. Keep the comparison on explicit per-item
   reads. The month of CLI measures precedes this test. Results can inform a separate D15 decision.
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:309`
`inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:246`
`inventory-import@61e8983749:explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:158`
`inventory-import@61e8983749:explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md:86`

### 5b. Later-gate blueprints for planes 0 to 5

The six planes describe the destination. Goal 1 remains an in-memory domain proof. The following are proposed
interfaces and acceptance criteria for later decisions.
`inventory-import@61e8983749:explorations/federated-knowledge/README.md:26`
`inventory-import@61e8983749:explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md:47`

| Plane | Proposed donor use and gate |
| --- | --- |
| 0, retained evidence | At a second reader, define which original artifacts it may open and retain. |
| 1, deterministic projections | At a measured retrieval miss, index allowed pointer IDs and publication revision. |
| 2, bitemporal claims | Add cross-version navigation when a reader needs it. Preserve valid and recorded time. |
| 3, curated memory | At a measured need for curation, try a bounded, revisioned block for one item and reader. |
| 4, governed reads | At a measured miss, compare explicit summary, history and evidence-detail requests. |
| 5, background improvement | After enough review outcomes exist, compare observers offline on candidate proposals. |

**Namespaces and evidence.** Keep organization, work item, caller and read grant separate in any index key. A later
personal or team space is a destination with its own grant. Resolve and authorize the original pointer on each
drill-down. Use `updates`, `extends` and `derives` as navigation labels between derived records. A source edge
names the retained input. A correction edge in plane 2 still requires a ruling. Test the same work-item name and
namespace label under two tenants. No hits, counts or snippets may cross. See L10-01, L10-06 and L10-12.

**Observations and blocks.** Let a plane 5 observer read a bounded batch of eligible source IDs. Store candidate
output with the observer identity, original pointers, input revision and producing job. A reflector may compress
that batch into a disposable block. Following Letta's size limit, report overflow and evict the derived text.
Recompute from still-authorized sources. Deduplicate retries by job and input identity. Reject generated blocks as
new source input. Two Honcho-style observer views over the same input still count as one source. A background job
may hand a candidate to the existing CLI proposal route. It receives no signing capability. See L10-04, L10-05,
L10-07 and L10-09.

**Withdrawal and restoration.** Associate every projected entry with organization, reader class, publication ID and
revision. Before serving cached results, consult the current disposition and reader grant. On withdrawal, invalidate
derived descendants and queued context for that revision. Rebuild a restored index against current dispositions
before it can serve. A test should evict the entire derived cache, rebuild it, then get the same two-clock answer
and zero delivery of withdrawn current content. Keep historical answers on their authorized history route. A
response already delivered cannot be withdrawn from its recipient.
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:248`
`inventory-import@61e8983749:explorations/federated-knowledge/design/01-architecture.md:320`

## Anti-patterns, poisoning vectors, and failure modes observed in source

- **Evidence laundering through an allowed container.** The pilot's pointer union excludes a model-output case, but
  accepts Git ranges and scrubbed session segments. A generated statement copied into one of those records still has
  an admissible address. D11 labels the writer relative to the proposing session. That establishes authorship only.
  Distinct authors can repeat a single upstream statement. Show this limitation beside the source count. Keep the
  original pointer visible to the reviewer and retain the passing-probe requirement for agent-proposed Cleared and
  Refuted. See L10-05, L10-06 and L10-20.
- **Compression changing a fact.** OpenViking's merge instructions depend on model judgment. Mastra reflects on
  previous observations, and Letta's background worker changes block text. A dropped qualifier can propagate without
  any new source observation. Reopen the retained source before proposing. A digest detects changed bytes but cannot
  establish the truth of the sentence. See L10-02, L10-04 and L10-07.
- **A namespace mistaken for a permission.** EverOS trusts its local listener. MemOS has an opt-in auth switch. Mem0
  accepts caller-supplied scope identifiers behind authentication. Require tenant binding at the host before storage
  access, including for empty results and aggregate counts. See L10-10, L10-11 and L10-13.
- **Retry turned into corroboration.** Memobase acknowledges duplicate parallel flushes. EverOS acknowledges
  at-least-once profile folding. Count distinct canonical evidence and use the runtime's command receipt on retry.
  Neither two flushes nor two signed reviews of separate proposals create a second underlying source. See L10-09 and
  L10-18.
- **Forgetting mistaken for refutation.** Supermemory exposes forgotten status, LongMemory calculates decay and
  Memanto normalizes legacy status on update. Each produces a different answer to whether material should surface
  now. Preserve the signed correction and withdrawal even after every cached copy expires. See L10-12, L10-16 and
  L10-19.

## Sceptic claim ledger

Each statement names the field, branch or persistence operation a reviewer can inspect at the indicated revision.

1. **L10-01.** OpenViking represents an abstract, overview and detail as enum values 0, 1 and 2. Its URI-to-path
   mapping prefixes the resolved account ID.
   `OpenViking@6f9f69c8d:openviking/core/context.py:37`
   `OpenViking@6f9f69c8d:openviking/storage/viking_fs/_access.py:947`
2. **L10-02.** OpenViking implements its "similarity alone is insufficient" rule as model-facing merge instructions.
   `OpenViking@6f9f69c8d:openviking/session/memory/merge_policy.py:5`
3. **L10-03.** Letta's named pin directs readers elsewhere for the current harness and calls the historical V1
   server retired.
   `letta@8816d3a85:README.md:5`
   `letta@8816d3a85:README.md:38`
4. **L10-04.** The historical voice sleeptime agent updates its target block value and persists the block under its
   actor.
   `letta@56ba9c255:letta/agents/voice_sleeptime_agent.py:157`
   `letta@56ba9c255:letta/agents/voice_sleeptime_agent.py:160`
5. **L10-05.** Honcho constructs observations before its loop over observers and passes the same observations and
   message IDs into each collection save.
   `honcho@90f8b13e:src/deriver/deriver.py:244`
   `honcho@90f8b13e:src/deriver/deriver.py:277`
6. **L10-06.** Honcho keys a collection by tenant, workspace and ordered peer pair. Its document source ID may refer
   to an absent record.
   `honcho@90f8b13e:src/models.py:860`
   `honcho@90f8b13e:src/models.py:1172`
7. **L10-07.** Mastra's reflector receives active observations, so generated observations can themselves become
   model input.
   `mastra@284926d9dc:packages/memory/src/processors/observational-memory/observational-memory.ts:4713`
8. **L10-08.** Mastra's D1 and DO memory adapters inherit the default false observational capability. Its processor
   builder checks the flag before constructing a processor.
   `mastra@284926d9dc:stores/cloudflare-d1/src/storage/domains/memory/index.ts:96`
   `mastra@284926d9dc:stores/cloudflare/src/do/storage/domains/memory/index.ts:97`
   `mastra@284926d9dc:packages/core/src/storage/domains/memory/base.ts:68`
   `mastra@284926d9dc:packages/memory/src/index.ts:5635`
9. **L10-09.** EverOS documents possible duplicate folding after a crash. It filters profile candidates by parent
   type and rechecks that the memcell exists.
   `EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:37`
   `EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:146`
   `EverOS@fd5f135:src/everos/memory/strategies/extract_user_profile.py:164`
10. **L10-10.** EverOS ships a loopback default and identifies the local machine as the API trust boundary.
    `EverOS@fd5f135:src/everos/config/default.toml:22`
    `EverOS@fd5f135:src/everos/entrypoints/api/middleware/cross_site.py:3`
11. **L10-11.** MemOS has a cube-access predicate for owners and users. The middleware sets its auth flag false if
    the environment omits the setting.
    `MemOS@3a16e5fe:src/memos/mem_user/user_manager.py:327`
    `MemOS@3a16e5fe:src/memos/api/middleware/auth.py:33`
12. **L10-12.** Supermemory's public graph distinguishes source edges from typed memory relations, and represents
    forgotten status separately from inference status.
    `supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:60`
    `supermemory@9e676f1c:packages/memory-graph/src/api-types.ts:72`
13. **L10-13.** The Mem0 create handler authenticates, requires at least one user, agent or run identifier, and
    forwards parameters from the request body to add.
    `mem0@50d6f443:server/main.py:368`
    `mem0@50d6f443:server/main.py:373`
14. **L10-14.** Mem0 selects the additive extraction prompt. Its Python dedup uses MD5 of the extracted text against
    retrieved and in-batch hashes. The TypeScript OSS path computes the same text hash.
    `mem0@50d6f443:mem0/memory/main.py:944`
    `mem0@50d6f443:mem0/memory/main.py:1022`
    `mem0@50d6f443:mem0-ts/src/oss/src/memory/index.ts:1020`
15. **L10-15.** MemMachine's semantic command model identifies the model as command producer and enumerates add and
    delete as its actions.
    `MemMachine@f5c1628:packages/server/src/memmachine_server/semantic_memory/semantic_model.py:21`
    `MemMachine@f5c1628:packages/server/src/memmachine_server/semantic_memory/semantic_model.py:28`
16. **L10-16.** LongMemory's SQLite trigger protects specified node identity fields. The decay engine separately
    computes a tier using reinforcement and salience.
    `LongMemory@0ed8058:src/stores/sqlite/schema.sql:48`
    `LongMemory@0ed8058:src/core/memory/decay_engine.ts:73`
17. **L10-17.** Julep's session durability contract assigns mutual exclusion to Temporal and uses a cursor for
    crash-recovery idempotency.
    `julep@fc74d079:julep/execution/session_store.py:3`
18. **L10-18.** Memobase's buffer controller explicitly identifies duplicate flushes on parallel calls as an
    unresolved concern in that function.
    `memobase@358c16b:src/server/api/memobase_server/controllers/buffer.py:124`
19. **L10-19.** Memanto's edit path converts an unrecognized prior status to active. It lists old supersession and
    TTL keys among removed schema fields.
    `memanto@f2556b0:memanto/app/services/memory_write_service.py:59`
    `memanto@f2556b0:memanto/app/services/memory_write_service.py:397`
20. **L10-20.** The pilot explicitly permits Git ranges and scrubbed session segments, computes authorship outside
    the sender, and has no direct model-output pointer case. The type alone cannot distinguish copied prose from an
    independent observation inside an otherwise valid record.
    `inventory-import@61e8983749:explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:144`
    `inventory-import@61e8983749:explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:148`
    `inventory-import@61e8983749:explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:164`
