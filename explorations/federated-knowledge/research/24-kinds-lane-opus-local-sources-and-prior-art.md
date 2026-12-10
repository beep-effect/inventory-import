---
type: Research
title: "Research 24, Opus 5.5: kinds of knowledge in Benjamin's prior work, twenty local peers and this repository"
description: "Five kinds recur; strictness follows who reads it, whether it steers agents, and who relies on it."
---

# Research 24, Opus 5.5: kinds of knowledge, read from source

This lane serves the open decision `decisions/2026-12-10-which-kinds-of-knowledge-the-design-names.md` (not yet in
git), on which Benjamin said: "I think we should research this as I've heard many answers to this question" (line
27). It read source and changed nothing anywhere: beep-effect at `4ea81404b8e` (its `HEAD` on 2026-12-09), the
vault folder `11-6-26-agent-memory`, the talk's subtitle file, twenty checkouts under the local
`knowledgebase_and_memory` reference folder, and this repository at `61e8983749`. Nothing was run. Research 23 and
25 ran beside this lane; this file did not read them.

Citations: `beep-effect/<path>:<line>`; `vault <file>:<line>` for the vault folder, with the note "Local-First,
Community-Enabled, Ontology-Grounded Deep Research for Humans and Agents" as `vault Local-First.md` and the audit
as `vault audit.md`; `talk vtt:<line>` for the subtitle file `0.en-US.vtt`; `name@shortsha:path:line` for a peer;
a bare path for this repository. The packet's decisions keep the numbers D01 to D32 that the
[spine](../design/00-spine.md) and [brief](../BRIEF.md) give them.

## Verdict

- **Five kinds recur, with raw records beneath them.** Across Benjamin's own work, the twenty peers, the talk and
  this repository, the same five kinds appear whenever a system holds more than one: working notes (a scratchpad),
  memory (one agent's or one person's own, derived), shared drafts (worked on together, relied on by nobody),
  guidance (instructions, skills, rules and curated documents that other agents act on) and answers of record
  (claims). Under all of them sits a sixth thing that is not written but kept: the raw record (a transcript, an
  episode, a file), immutable in every system that keeps one (L24-10).
- **Strictness follows three questions, in this order.** Who reads it (the writer alone, a team, the
  organization)? Does it steer what agents do next? Does anyone act on it as an answer? The same kind gets stricter
  as its readers widen: Letta's `read_only` block, OpenViking's read-only global skills and the talk's read-only
  organization context are one rule (L24-13, L24-16).
- **Memory is written freely almost everywhere.** All twenty peers let an agent or a background pass write derived
  memory with no person before the write; one (nocturne_memory) gives a person a diff and a rollback after it
  (L24-11). Benjamin ruled the same for agent memory on 2026-11-09: "curation is operator review of the log and of
  held conflicts, not pre-approval" (L24-4).
- **Guidance is where systems split, and the split follows the audience.** Systems that keep skills per user or
  per agent let the background pass write them, with versions (MemOS, MIRIX, EverOS, Letta). Systems that share
  skills across a team hold them for a person: Cognee's skill proposals, Zep's approval setting, the talk's
  dreaming, this repository's `agent-loop` (L24-12, L24-17).
- **Benjamin's observation on dreaming holds, with one refinement.** The dreaming pass belongs to the memory kind
  and writes memory freely. The self-improving harness is a dreaming pass whose output is guidance, and every
  source that lets it reach shared guidance turns that output into a proposal a person accepts: the talk, Cognee,
  `agent-loop`, beep-effect's nightly routine and its Layer 1 rule (L24-6, L24-19). His later words, dreaming "over
  company docs as proposals for edits" (capture line 104), say the same.
- **Expiry belongs to episodic and derived kinds only.** OpenViking puts a TTL on events and sessions alone,
  MemoryOS drops the oldest knowledge from a bounded queue, MemOS decays dream output; answers and guidance are
  superseded, never expired (L24-15). beep-effect built retention tiers and left all five production parameters
  unresolved, so its policy is inert (L24-5).
- **The open decision's "Four kinds" is close but has no home for guidance**, and it writes shared notes freely,
  which is the one write the talk names as dangerous (`talk vtt:656`). This lane recommends five kinds: scratch,
  own memory, shared drafts, guidance and claims of record, over retained records. It is the split this repository
  already runs: `.scratch/`, the harness's memory folder, exploration research, standards and traits, decisions
  (L24-17, candidate 1).
- **One tension is Benjamin's to settle.** beep-effect decided on 2026-07-14 that product memory and operator
  memory never share a backend, and on 2026-08-29 that file memory is the memory layer. Storing agents' own memory
  in this knowledge base crosses both lines unless he re-decides (L24-2, question 2).

## What beep-effect already decided

### Kinds, tiers and rules, by date

| Date | Where | Named, decided, measured or dropped |
| --- | --- | --- |
| 2026-04-15 | `beep-effect/standards/memory-architecture/04-decision-log.md:347-359` | All semantic memory is a managed cache with a bounded lifetime, never a source of truth; a consolidation pipeline "inspired by OpenClaw Dreaming" must exist before semantic memory widens; a semantic fact promoted to durable storage needs provenance verification. |
| 2026-04-15, amended 2026-07-25 and 2026-11-09 | `beep-effect/standards/memory-architecture/01-memory-layer-taxonomy.md:7-149` | Four layers. Layer 1 long-term (standards, `CLAUDE.md`, memory notes; human-curated, agent notes admitted and reviewed after, :15, :25). Layer 2 short-term, split on 2026-07-25 into exact episodic records and prunable projections (:38-43). Layer 3 procedural (deterministic code facts, :67-88). Layer 4 relational (semantic graph, managed degradation, :92-115). Promotion flows 2 to 1 or 4, "automated with human-in-the-loop for promotion to Layer 1" (:63, :140). |
| 2026-07-14 | `beep-effect/explorations/agent-memory-tiers-bitemporal-edges/DECISIONS.md:9-30` | The packet owns product memory, not operator memory; "Product tables must never become an operator-memory backend" (:20-21). |
| 2026-07-14 | same file `:144-161` | Extraction review state (`candidate`, `machine-extracted`, `human-reviewed`, `authoritative`) is an axis separate from the durable disposition (:150-153). |
| 2026-07-14 | same file `:163-184` | `CONTRADICTS` is an evidence-backed, reviewable candidate; "detection creates a candidate ... and never changes authoritative validity"; human or policy approval resolves it as `SUPERSEDES` (:170-174). |
| 2026-08-01 | `04-decision-log.md:73-102` | Drafting episodes are product records; Cognee may hold lossy projections of them and is never their authority; "operator memory never becomes product authority" (:89-90). |
| 2026-08-13 | `DECISIONS.md:255-267` (memory tiers) | Retention and tier projections spun as a lane: the mechanism ships, tier, decay and threshold policy stay schema-validated data behind calibration evidence. |
| 2026-08-25 | `beep-effect/explorations/knowledge-endgame/DECISIONS.md:8-38`, `CAPTURE.md:98,109-111` | Parked. Names "one system of record per kind" and an admission split into grounding (a machine-checkable witness) and governance ("machine proposes; a human token admits"). |
| 2026-08-29 | `04-decision-log.md:366-391` | basic-memory and codegraph removed; "File memory (each agent's `CLAUDE.md` / `MEMORY.md` plus repo docs) is the memory layer" (:381); a successor starts as a fresh exploration. |
| 2026-10-28 | `beep-effect/goals/epistemic-retention-policy-calibration/history/reflections/2026-10-28-codex.md:41-43` | "All five production parameters remain unresolved"; production stays inert. The sibling reflection adds: "A schema-valid calibration record is not authentic approval" (`beep-effect/goals/epistemic-memory-retention-projections/history/reflections/2026-10-28-codex.md:60-61`). |
| 2026-11-06 | `beep-effect/explorations/research-library-ontology/DECISIONS.md:22-31,106-127` | Research kinds Source, Version, Capture, Artifact, Occurrence, Finding, Disposition; a private partition never committed (:117-121); a subtitle file imports as `raw-full-text` and its FAQ as `ai-interpretation`, both bound to the media's hash (:125-127). |
| 2026-11-06 | `vault OVERVIEW.md:45-53,79-85` | Benjamin's notes on the talk: read-only shared organization knowledge, read-write working memory, versions, a content-hash precondition; and his plan for recurring out-of-band agents to dream over reflections, friction logs and `OPPORTUNITIES.md` (:83). |
| 2026-11-08 | `vault audit.md:19,95-101,164` | "Consolidation proposes before admission"; the Dreams API's `update_existing` writes into the input store, so proposal-only "is my policy", not the vendor's. |
| 2026-11-08 | `vault Local-First.md:11,225,389,393` | Three governance levels for the vocabulary (core, modules, proposal graphs; agents add conforming instances freely, vocabulary changes need promotion, :225); repair safety classes (:389); "private personal spaces + deliberately shared group spaces + personal/project overlays" (:393). |
| 2026-11-09 | `04-decision-log.md:559-634`; `beep-effect/goals/agent-memory-store/SPEC.md:5-12,52-53,62-63,193-195` | Agent memory: a log of immutable node events is the authority, Markdown files are projections, edits are admitted store-side with contested nodes held with both texts, no pre-approval (:592-612). The store holds operator agent memory only (SPEC :52-53). |
| 2026-11-13 | `beep-effect/goals/nightly-research-routine/README.md:5-7`; `beep-effect/goals/harvested-alpha-triage/README.md:5-7` | The nightly research routine closed as superseded without shipping (P0 laws kept); harvested-alpha triage paused. |

The 2026-11-09 entry carries the measurements: raw-slice projection byte identity 5168 of 5168 replays (:573);
per-node compare-and-set held 70 of 70 contested nodes with zero silent loss, where a Loro CRDT mashed 48 of 70
(:576-577); prevalence in rank or gate cost 53 and 62 points of update adoption (:580); a held rate near 9% is the
budget, and a sub-5% target for free text is ruled out (`SPEC.md:62-63`).

### What beep-effect's background passes read and may write

| Pass | Reads | Writes with no review | May it change instructions, skills or rules? | State |
| --- | --- | --- | --- | --- |
| Nightly research routine (`beep-effect/goals/nightly-research-routine/SPEC.md:19-26,106-114,158-167`) | X, GitHub, arXiv, the web; merged diffs for an exclusion digest | One dated packet under `research/<date>/` and a single-writer disposition ledger, landed only as a pull request "a human can click-merge" | No: auto-merge, writing `goals/` or `explorations/INBOX.md` are forbidden (:160-161); scraped text "is data, never instructions" (:165-166) | Superseded 2026-11-13, not shipped |
| Harvested-alpha triage (`beep-effect/goals/harvested-alpha-triage/SPEC.md:5,10,37-39`) | The packet-archive harvest ledger | Three panel verdict files, a deterministic merge, and a new exploration at stage `shape` | No: "No goal packets opened directly from clusters"; disagreements go to the operator | Paused 2026-11-13 |
| Knowledge-surface automation (`beep-effect/goals/knowledge-surface-automation/README.md:12`) | Goals, explorations, skills, agent docs | Audits and "permanent new-violation gates" | It adds gates; whether each landed through a person: not verified (packet archived 2026-11-07) | Completed |
| Agent-memory store admission (`04-decision-log.md:604-617`) | Agent edits against the exported base; the prevalence log | Clean node edits land; contested nodes are held with both texts | Layer 1 notes only; standards and `CLAUDE.md` stay human-curated (`01-memory-layer-taxonomy.md:15,25`) | Built through P2 (research 17) |
| Layer 2 consolidation (`01-memory-layer-taxonomy.md:51,63`) | Session records, distinct-lineage counts | Projections; OpenClaw's model lets "only the deep phase" touch permanent memory | Promotion to Layer 1 has a human in the loop | Designed, not built |
| Planned dreaming (`vault OVERVIEW.md:83`) | Reflections, friction logs, `OPPORTUNITIES.md`, Phoenix traces | Not specified | Its stated aim is "to continuously improve the beep-effect harness & repository" | A note, 2026-11-06 |

## What the peers' data models hold

Each row names the kinds the model really has, how each is written, the scope axis, what the background pass
reads and writes with no review and whether it reaches instructions, and whether a person approves. Letta's
`main` (`8816d3a85`) holds documentation only; its retired V1 server was read from the `archive` branch
(`56ba9c255`). Zep's checkout holds examples and benchmarks; its server is closed.

| Peer | Kinds in its model | Write path | Scope or permission axis | Background pass: reads, writes unreviewed, reaches instructions? | Person approves? |
| --- | --- | --- | --- | --- | --- |
| letta@56ba9c255 | Core memory `Block` labelled human, persona or system (`letta/orm/block.py:39`); block history with actor type and id (`letta/orm/block_history.py:12,36-37`); archival and source passages (`letta/orm/passage.py:51,79`); messages (not opened) | The agent edits blocks in band; a `read_only` block is refused (`letta/services/tool_executor/core_tool_executor.py:320`); optimistic version lock (`block.py:56`) | Organization and project; blocks shared through `blocks_agents`, `groups_blocks` and identities (`letta/orm/blocks_agents.py:10`, `letta/orm/groups_blocks.py:10`) | Sleep-time agent "run[s] in the background" over "read-only blocks and read-write blocks" (`letta/prompts/system_prompts/sleeptime_v2.py:6,11`); it edits any read-write block, persona included, so yes unless the block is `read_only` | No; history kept |
| langmem@162f0c5 | Memories in a namespaced store (`src/langmem/knowledge/tools.py:25`); a profile schema (:193); prompts (`src/langmem/prompts/optimization.py:50`) | Agent tool with create, update, delete (`tools.py:34-36`); the background manager has deletes off by default (`src/langmem/knowledge/extraction.py:226`) | Namespace tuples, per user or per team (`tools.py:77-81`) | `ReflectionExecutor` defers a pass (`src/langmem/reflection.py:60,90`) and writes memories; the prompt optimizer returns a new prompt as a string and writes nothing (`optimization.py:58`) | The caller applies a prompt; memories no |
| mem0@50d6f443 | Semantic, episodic, procedural (`mem0/configs/enums.py:4-7`); a history table of old and new text, event, actor and role (`mem0/memory/storage.py:68-79`) | An LLM infers add, update or delete in band by default (`mem0/memory/main.py:770`); procedural needs an agent id (:855) | User, agent, run (`main.py:135`) | None separate | No |
| zep@5e9f35d | Context Lake and Agent Skills, "skills that Zep builds from agent tasks" (`README.md:13-17`); server not in the checkout | Not verified | `security_domain` per agent (`benchmarks/agent-skills/alfworld/skills_admin.py:41`) | Skills compiled on a schedule, with `"approval": "auto"` and auto-approved task families set by the benchmark (`skills_admin.py:43-46`); other approval values not verified | A setting exists |
| graphiti@73499b8 | Episodic nodes (raw), entity nodes, entity edges as facts with `valid_at`, `invalid_at`, `expired_at`, community and saga summaries (`graphiti_core/nodes.py:103,120,139,155`; `graphiti_core/edges.py:76,84-98`) | `add_episode` extracts and invalidates contradicted edges in band (`graphiti_core/graphiti.py:1388`; `graphiti_core/utils/maintenance/edge_operations.py:804,835-836`) | `group_id` partition (`nodes.py:82`) | Communities built on call (`graphiti.py:1998`) | No |
| hindsight@1c80461ed | Memory units `world`, `experience`, `observation`; `opinion` deleted on 2026-04-02 (`hindsight-api-slim/hindsight_api/alembic/versions/g2h3i4j5k6l7_remove_opinion_fact_type.py:1-8,50`); mental models `structural`, `emergent`, `pinned`, `learned` (`hindsight-api-slim/hindsight_api/alembic/versions/d5y6z7a8b9c0_backfill_mental_models_subtype.py:51`); directives, "hard rules with user-provided observations" (`hindsight-api-slim/hindsight_api/alembic/versions/k6f7g8h9i0j1_add_directive_subtype.py:8`) | Retain in band; directives through an audited create call (`hindsight-api-slim/hindsight_api/api/http.py:7604-7609`) | Memory bank | A consolidation task turns new memories into mental models per bank (`hindsight-api-slim/hindsight_api/engine/memory_engine.py:4939-4943`); whether it can write a directive: not verified | No for memory; directives set by the caller |
| MemOS@3a16e5fe | Ten types: Working, LongTerm, User, Outer, ToolSchema, ToolTrajectory, RawFile, Skill, Preference, Context (`src/memos/memories/textual/item.py:188-199`); status activated, resolving, archived, deleted (:109); archived versions with an update type (:72) | LLM extraction; a scheduler reorganizes (`src/memos/memories/textual/tree_text_memory/organize/reorganizer.py:81`) | `visibility` private, public, session (`item.py:146`) | A Dream module triggered by newness, frequency, conflict, feedback or fragmentation (`src/memos/dream/types.py:11-20`) writes LongTerm, Skill, Profile, Preference, Insight and a diary (:25-35) by create, update, merge or archive (:38-44); its only checks are a rationale and a confidence above zero (`src/memos/dream/pipeline/persistence.py:24-27`). Skills: yes | No |
| honcho@90f8b13e | Messages; documents at level `explicit`, `deductive`, `inductive` or `contradiction` (`src/utils/types.py:313`; `src/models.py:918`) in a collection per observer and observed peer (`src/models.py:832-833`); peer cards | A deriver extracts explicit observations | Tenant, workspace, observer and observed peer | The dreamer's deduction and induction specialists read observations and create higher-level ones (`src/dreamer/orchestrator.py:1-11`), and may rewrite the peer card (`src/dreamer/specialists.py:268-278`); the dream instructions are configuration a person sets (:281-300) | No |
| cognee@351fc3274 | Datasets of graph data points; skills; sessions; `SkillImprovementProposal` (`cognee/modules/engine/models/SkillImprovementProposal.py:10,25`); `ToolWriteProposal` (`cognee/modules/tools/models/ToolWriteProposal.py:10-21`) | `remember` and `cognify` write the graph; `improve` runs after `remember` by default (`cognee/api/v1/improve/improve.py:149-175`) | Dataset permissions read, write, delete, share (`cognee/modules/users/permissions/permission_types.py:1`); tenant | `improve` reads sessions, traces and feedback and writes lessons, preferences and conflict reviews with no person; a skill change is stored with before and after, rationale, confidence and the runs that motivated it, `proposed` until an explicit apply (`cognee/api/v1/proposals/routers/get_proposals_router.py:1-7,34-35`); a write to an external database likewise (`ToolWriteProposal.py:10-21`) | Yes, for skills and external records |
| OpenViking@6f9f69c8d | Context types skill, memory, resource (`openviking/core/context.py:26-31`); levels L0, L1, L2 (:34-39) | Session compression extracts long-term memories (`openviking/session/compressor_v3.py:481`) | Namespaces user (memories, resources, skills), agent (skills), system (global skills) (`openviking/core/namespace.py:14-18`); writable scopes resources, user, agent (`openviking/server/mcp_endpoint.py:1868`); "Delegated GLOBAL access is read-only" (`openviking/storage/viking_fs/_access.py:440`) | Extraction at session commit; TTL only on user events, peer events and sessions (`openviking/config/ttl.py:17-26`); global skills out of its reach | No |
| EverOS@fd5f135 | Episode and profile (user-owned), agent case and agent skill (agent-owned) (`src/everos/memory/get/dto.py:35-50`) | One extraction strategy per kind (`src/everos/memory/strategies/`) | Owner is a user or an agent, never both | A reflection cron (default `0 2 * * 1`) merges episode clusters per owner (`src/everos/memory/strategies/reflect_episodes.py:1-9`); an `extract_agent_skill` strategy exists (not opened) | No |
| MemMachine@f5c1628 | Episodic and semantic (`packages/common/src/memmachine_common/api/__init__.py:6-10`); semantic categories per set | Ingestion | Set types with `is_org_level` (`packages/server/src/memmachine_server/semantic_memory/semantic_model.py:160`) | Ingestion and consolidation per set (`packages/server/src/memmachine_server/semantic_memory/semantic_ingestion.py:114,377`) | No |
| memobase@358c16b | Raw blobs, a buffer, user profile, user events, event gists, status (`src/server/api/memobase_server/models/database.py:286,346,419,459,515,590`) | The buffer is flushed through LLM extraction after an hour or a token size (`src/server/api/memobase_server/env.py:85-87`) | Project and user; profile topics fixed by configuration, with a strict mode (`env.py:112-117`) | The flush writes profile and events | No |
| MIRIX@df4dacd | Core block, episodic, semantic, procedural, resource, a knowledge vault with a sensitivity level, raw memory (`mirix/orm/block.py:25`, `mirix/orm/episodic_memory.py:28`, `mirix/orm/semantic_memory.py:36`, `mirix/orm/procedural_memory.py:71`, `mirix/orm/resource_memory.py:31`, `mirix/orm/knowledge_vault.py:72`, `mirix/orm/raw_memory.py:36`); versioned skills (`mirix/orm/skill_version.py:55-57`) | A memory agent per kind | Organization, user, agent | `auto_dream` modes procedural, core, episodic, semantic, resource, knowledge, experience (`mirix/schemas/skill_learning_run.py:28-33`); the procedural mode writes skill versions (create, edit, delete, restore). Skills: yes | No; versions kept |
| A-mem@ceffb86 | One kind, `MemoryNote` (`agentic_memory/memory_system.py:24`) | Adding a note may strengthen links and rewrite neighbours' context and tags (:142-151) | None | Evolution in band; consolidation after `evo_threshold` notes (:97) | No |
| MemoryOS@587ed77 | Short-term, mid-term, and long-term user profile, user knowledge, assistant knowledge (`memoryos-pypi/long_term.py:16-19`) | A mid-term segment is promoted when its heat reaches 5.0 (`memoryos-pypi/memoryos.py:26,140`) | User | Inline; long-term knowledge sits in bounded queues, so the oldest falls off (`long_term.py:18-19`) | No |
| mempalace@ca943cf | Verbatim drawers, "No summaries. Ever." (`mempalace/miner.py:7`); wings, rooms and halls (`mempalace/config.py:420`); an identity file and four load layers (`mempalace/layers.py:8-11`) | Miners file chunks | Wing | The load stack "never writes" (`layers.py:17-18`) | No |
| basic-memory@ad3694e0 | Entity with a free `note_type`, observation with a category, relation (`src/basic_memory/models/knowledge.py:62,117,499,515`); Markdown files are the source | Agent tools or a person's editor; the index follows | Project | None (an indexer) | No |
| claude-mem@19472b6ab | Observations typed bugfix, feature, refactor, change, discovery, decision (`src/cli/claude-md-commands.ts:47-56`); session summaries (`src/services/sqlite/SessionStore.ts:1466,1482`) | An observer turns tool use into observations | Project; text inside `<private>` is never stored (`src/cli/handlers/user-message.ts:54`) | The observer writes observations with no review; folder `CLAUDE.md` files are written only by a command with a dry run (`claude-md-commands.ts:469`) | No for observations |
| nocturne_memory@f55f10d | Nodes; memories in a version chain (`deprecated`, `migrated_to`); edges with priority and disclosure; paths (`backend/db/models.py:95-108,128-129`) | The agent writes; each row's before and after is kept (`backend/db/snapshot.py:1-9`) | Namespace | None | After the write: a person reviews each node's diff and rolls it back (`backend/api/review.py:1-8,617`) |

One more mechanism, read only through Benjamin's vault: the Claude Dreams API defaults to `create_new`, writing a
new memory store and leaving the input alone, while `update_existing` writes in place, needs write permission and
returns 409 while another such dream runs on the store (`vault OVERVIEW.md:345,353,571`; `vault audit.md:95-99`).
Not verified against the live API.

## The talk

"Learning while you Sleep: Beyond Memory to Dreaming", given by a member of Anthropic's technical staff
(`vault OVERVIEW.md:1`), read from its subtitle file. The date was not verified.

- **In band, autonomy works.** Memory as Markdown that agents search "like bash and grep" (`talk vtt:541`);
  "give agents autonomy" when writing (:587); "autonomy proves to work really well" (:378).
- **The guardrails are versions, provenance, a hash check and permissions.** Versions to "roll back" (:722-726);
  "which agent session?" (:740) and "which agent, which human" (:751); a hash taken before drafting and checked
  before writing (:780). Permissions run from "organizational wide knowledge" (:824) to "a scratchpad for an agent"
  (:836) "and all the way in between" (:843), including "specific organizations or cross sections" (:847):
  organization context "read only" (:866), the scratchpad writable (:869-870).
- **The named harm is one write to the widest scope**: an agent "deciding to write to the organizational wide
  context which every other agent is currently reading from" (:656), or memory "maliciously injected" (:688).
- **Dreaming reads more than memory.** It reads the memory store and transcripts, tool calls and their metadata
  included (:1398), and "outputs a new memory store, whether it proposed changes to the existing memory store"
  (:1286-1290). An orchestrator keeps only "prevalent enough" patterns (:1527) and "proposes individual changes"
  (:1534) with example transcripts and "how prevalent this issue is" (:1551); the person decides "where you want to
  accept changes to the memory" (:1565).
- **Dreaming reaches instructions through the same accept.** Its examples are a missing topic in the curriculum
  (:1343-1351), an instruction on how to "configure your calculators", that is a failing tool configuration
  (:1386-1398), and an "organizational wide" announcement (:1424-1432). All three go through the proposal.
- **Dreaming inherits permissions by what it is given**: attach the transcripts that share the memory store's
  "permission set" (:1918, :1983).
- **The harness, not the model, holds the deterministic parts** (:2041, :2097).
- **It does not count kinds or give an expiry rule**, beyond dreaming that will "consolidate your memory and cut
  things" (:1748). Benjamin's 2026-11-06 notes recorded the same four guardrails (`vault OVERVIEW.md:45-53`).

## This repository's precedent

### Its kinds of written knowledge

| Kind | Where | Who writes | Review | History | How it ends |
| --- | --- | --- | --- | --- | --- |
| Scratch | `.scratch/`, ignored by git (`.gitignore:41`); screenshots go there (`CLAUDE.md:72`) | Any agent | None | None | Deleted at will |
| Agent memory | The harness's memory folder, outside git: 223 note files and an index on 2026-12-09 | The agent alone | None before; read in later sessions | The file only | Edited or deleted by the agent |
| Experiment | `scratchpad/<name>/` (`docs/scratchpad.md:10-18`) | An agent | Laws, tests and the pull-request gate | Git | "graduating its code into a package or dropping it. Keep one line of what it taught." (:17-18) |
| Capture | `CAPTURE.md` or `capture/` of a packet | Benjamin's words, copied | "append-only, Benjamin's words verbatim" (`explorations/README.md:14`) | Git | Never edited |
| Research | `explorations/<slug>/research/NN-*.md` (`explorations/README.md:15`) | Agents, checked by sceptic lanes | Pull request through the gate | Git | The packet graduates or is dropped |
| Plan | `goals/<slug>/PLAN.md` (`goals/README.md:20-24`) | The agent on the goal, "current as you work" (`CLAUDE.md:26`) | Pull request through the gate | Git | Done only when `bun run beep goals done` says so (`goals/README.md:45-52`) |
| Decision | `decisions/<date>-<slug>.md` (`CLAUDE.md:81-94`) | Benjamin by dialog, or the orchestrator under delegation, later confirmed | Before: his answer; after: frozen once `main` holds it answered | Git; a change is a new file that supersedes | Superseded, never edited |
| Standard | `docs/standards/*.md`, "Benjamin's rules, each with its check" (`CLAUDE.md:28-29`) | Agents write; the rules are his | Pull request | Git | Superseded |
| Trait | `.agents/traits/<name>.md` (`docs/standards/traits.md:23-27`) | An agent drafts | Before: "added or changed only on Benjamin's approval" (:83-89) | Git and a decision file | Deleted once a law covers it (:17-18) |
| Law | A check `bun run check` runs (`docs/laws.md:11-13`) | Agents build it | Pull request; a ledger that only falls (:95-96, :148-153) | Git | Its ledger reaches zero |
| Harness change by the loop | `goals/agent-loop/SPEC.md:4,21-31` | A scheduled agent opens one pull request per change | A person merges; "The loop never merges" (:28-29); checked by who merged (:80-82) | Git and outcome rows | Judged later on its own outcome (:77-79) |

### When a lesson becomes a standard or a law

The ladder is already explicit. A correction lands first as a note in the harness's own memory, free and
private. A judgement that recurs becomes a trait: an agent drafts its five fields and asks; on Benjamin's yes it
writes the file and a decision file (`docs/standards/traits.md:83-89`). A rule a check can decide exactly becomes a
law, and the trait is then deleted, "one home for each rule" (:17-18). A law that starts with breaches gets a
ledger compared with `main`'s that may only fall (`docs/laws.md:95-96`). What a scheduled pass learns from sessions
reaches a skill, rule, hook or doc only as a pull request a person merges (`goals/agent-loop/SPEC.md:21-29`), a
stricter gate than ordinary agent work, which an agent may merge through the gate itself (`CLAUDE.md:113`).

## Findings

**L24-1. Benjamin already named four memory layers, by certainty and lifetime, not by audience.** Long-term
(human-curated standards and `CLAUDE.md`, agent notes admitted and reviewed after), short-term (split on
2026-07-25 into exact records and prunable projections), procedural and relational
(`beep-effect/standards/memory-architecture/01-memory-layer-taxonomy.md:7,15,25,29,38-43,67,92`). Promotion from
Layer 2 to Layer 1 keeps a human in the loop (:63). No layer is defined by who may read it, so the packet's
personal, team and organization axis (`capture/05-Taxonomy.md:49`) is new to this lineage.

**L24-2. Product memory and operator memory are separate systems by decision.** "Product tables must never become
an operator-memory backend" (`beep-effect/explorations/agent-memory-tiers-bitemporal-edges/DECISIONS.md:20-21`,
2026-07-14), mirrored on 2026-08-01: "operator memory never becomes product authority"
(`beep-effect/standards/memory-architecture/04-decision-log.md:89-90`). On 2026-08-29 file memory became "the memory
layer" (:381). An agent's own memory stored in this knowledge base would sit on the operator side of that line.

**L24-3. Review state is its own axis.** beep-effect keeps the extraction review state (`candidate`,
`machine-extracted`, `human-reviewed`, `authoritative`) apart from the durable outcome (`DECISIONS.md:150-153`), and
lets detection raise a candidate that "never changes authoritative validity" (:170-174). A free kind can carry the
same field so a reader sees how far a note got, without a ruling.

**L24-4. Benjamin measured and ruled the agent-memory kind on 2026-11-09: free write, review after.** A log of
immutable node events is the authority, files are projections, edits are admitted store-side by per-node
compare-and-set, contested nodes are held with both texts, and "curation is operator review of the log and of held
conflicts, not pre-approval" (`04-decision-log.md:592-612`). The numbers: 5168 of 5168 byte-identical replays,
70 of 70 contested nodes held against Loro's 48 of 70 mashed (:573-577), a held rate near 9% accepted
(`beep-effect/goals/agent-memory-store/SPEC.md:62-63`). This is the strictness for "an agent's own memory" in the
open question, already decided once.

**L24-5. Expiry was built and left switched off.** The retention lane shipped tiers as rebuildable projections with
policy as data behind calibration evidence (`DECISIONS.md:257-260`); calibration ended with "All five production
parameters remain unresolved" and production inert
(`beep-effect/goals/epistemic-retention-policy-calibration/history/reflections/2026-10-28-codex.md:41-43`). The one
expiry rule that stands is structural: projections "must expire with" their source records
(`01-memory-layer-taxonomy.md:41`).

**L24-6. Every background pass beep-effect specified stops short of instructions.** The nightly routine could only
open a research pull request, never auto-merge, never write `goals/` or the inbox
(`beep-effect/goals/nightly-research-routine/SPEC.md:24-26,158-161`); harvested-alpha triage seeds an exploration at
stage `shape` and opens no goal (`beep-effect/goals/harvested-alpha-triage/SPEC.md:10,39`); Layer 1 health checks
let "LLMs find inconsistencies ... but humans approve changes" (`01-memory-layer-taxonomy.md:25`). Both passes were
closed or paused on 2026-11-13 without shipping (table above). Benjamin's own 2026-11-08 audit keeps
"consolidation proposes before admission" (`vault audit.md:19`).

**L24-7. The vault note already proposes three tiers by audience and a rule by change type.** "Private personal
spaces + deliberately shared group spaces + personal/project overlays" (`vault Local-First.md:393`); agents "free to
add conforming A-Box instances" while vocabulary changes "require explicit promotion" (:225); re-downloading or
rebuilding is automatic, merging identities or superseding a source is "a reviewed proposal" (:389).

**L24-8. "One system of record per kind" is Benjamin's phrase**, with admission split into grounding (a machine
witness) and governance (a person admits) (`beep-effect/explorations/knowledge-endgame/CAPTURE.md:98,109-111`). The
pilot's claims already have both: a probe (D12, D13) and a passkey ruling (D16). A free kind is one with grounding
and no governance.

**L24-9. A record and a reading of it are two kinds even from one source.** The research library imports a subtitle
file as `raw-full-text` and its generated FAQ as `ai-interpretation`, both bound to the media's hash
(`beep-effect/explorations/research-library-ontology/DECISIONS.md:125-127`), and keeps a private partition that is
never committed (:117-121).

**L24-10. Raw records are kept apart from derived memory everywhere they are kept.** Graphiti's episodic nodes
against its fact edges (`graphiti@73499b8:graphiti_core/nodes.py:103`,
`graphiti@73499b8:graphiti_core/edges.py:76`);
mempalace's "No summaries. Ever." (`mempalace@ca943cf:mempalace/miner.py:7`); MIRIX's `raw_memory`
(`MIRIX@df4dacd:mirix/orm/raw_memory.py:36`); memobase's raw blobs
(`memobase@358c16b:src/server/api/memobase_server/models/database.py:286`); MemOS's RawFile type
(`MemOS@3a16e5fe:src/memos/memories/textual/item.py:195`); beep-effect's exact episodic records. No peer lets
consolidation rewrite a raw record. This is the packet's Plane 0.

**L24-11. Derived memory is written with no person first in all twenty peers.** Thirteen run a separate background
pass: Letta, langmem, Zep, Hindsight, MemOS, Honcho, Cognee, OpenViking, EverOS, MemMachine, memobase, MIRIX and
claude-mem (rows above). The others write in band. One offers review after the write, with a per-node diff and
rollback (`nocturne_memory@f55f10d:backend/api/review.py:1-8,617`).

**L24-12. Guidance splits by audience.** Written by the background pass with no person: Letta's read-write blocks,
persona included (`letta@56ba9c255:letta/prompts/system_prompts/sleeptime_v2.py:6,11`); MemOS skills
(`MemOS@3a16e5fe:src/memos/dream/types.py:25-35`); MIRIX procedural skill versions
(`MIRIX@df4dacd:mirix/schemas/skill_learning_run.py:28-33`); EverOS agent skills. Each is owned by one user or
agent. Held for a person or kept out of the pass's reach: Cognee's skill proposals, `proposed` until applied
(`cognee@351fc3274:cognee/api/v1/proposals/routers/get_proposals_router.py:1-7`); Zep's approval setting
(`zep@5e9f35d:benchmarks/agent-skills/alfworld/skills_admin.py:43-46`); OpenViking's read-only global skills
(`OpenViking@6f9f69c8d:openviking/storage/viking_fs/_access.py:440`); claude-mem's `CLAUDE.md` written only by a
command with a dry run (`claude-mem@19472b6ab:src/cli/claude-md-commands.ts:469`); langmem's optimizer, which
returns a prompt and stores nothing (`langmem@162f0c5:src/langmem/prompts/optimization.py:58`); Hindsight's
directives, created through an audited call
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/api/http.py:7604-7609`). Cognee also holds writes to an
external database the same way (`cognee@351fc3274:cognee/modules/tools/models/ToolWriteProposal.py:10-21`).

**L24-13. A scope axis is in every multi-user model; three levels appear in four.** Letta (agent, group and
identity blocks under an organization), MemMachine (sets, with `is_org_level`:
`MemMachine@f5c1628:packages/server/src/memmachine_server/semantic_memory/semantic_model.py:160`), OpenViking (user,
agent, system: `OpenViking@6f9f69c8d:openviking/core/namespace.py:14-18`) and Cognee (user, shared dataset, tenant:
`cognee@351fc3274:cognee/modules/users/permissions/permission_types.py:1`). Only Cognee has a sharing permission of
its own.

**L24-14. Kinds get dropped, with their rows.** Hindsight deleted every `opinion` row and its confidence column on
2026-04-02, by the migration `g2h3i4j5k6l7` whose full path is in the peer table. Letta retired its V1 server.
beep-effect retired Graphiti on 2026-07-25, Cognee's operator role on 2026-08-06, and basic-memory and codegraph on
2026-08-29 (`04-decision-log.md:103,13,366`). A design that names kinds should say how one is retired.

**L24-15. Expiry attaches to episodic and derived kinds only.** OpenViking: TTL index types are user events, peer
events and sessions (`OpenViking@6f9f69c8d:openviking/config/ttl.py:17-26`); MemoryOS: bounded queues
(`MemoryOS@587ed77:memoryos-pypi/long_term.py:18-19`); memobase: a one-hour buffer
(`memobase@358c16b:src/server/api/memobase_server/env.py:85`); MemOS: dream output decays or is archived when unused
or overturned (`MemOS@3a16e5fe:src/memos/dream/types.py:67-75`). Answers and guidance are archived or superseded:
MemOS archived versions (`MemOS@3a16e5fe:src/memos/memories/textual/item.py:72`), nocturne's version chain
(`nocturne_memory@f55f10d:backend/db/models.py:95-108`), mem0's history
(`mem0@50d6f443:mem0/memory/storage.py:68-79`).

**L24-16. The talk's split is by audience with a proposal at the top.** Organization context read-only, the
scratchpad writable, "all the way in between" (`talk vtt:843-870`), and dreaming that proposes with examples and
prevalence for a person to accept (:1534-1565), including instruction and organization-wide changes
(:1386-1432). It is the same rule as L24-12, stated by its author for a managed product.

**L24-17. This repository already runs five kinds with rising strictness.** Scratch (`.gitignore:41`), agent
memory (outside git), shared drafts (research and plans through the gate: `explorations/README.md:15`,
`goals/README.md:20`), guidance (standards, traits, laws: `docs/standards/traits.md:83-89`,
`docs/laws.md:95-96`) and answers of record (decisions, frozen once answered: `CLAUDE.md:81-94`). Guidance
written by a scheduled pass waits for a person (`goals/agent-loop/SPEC.md:28-29`), while ordinary agent work merges
through the gate (`CLAUDE.md:113`).

**L24-18. The open decision's "Four kinds" misses the kind the talk worries about.** It writes "shared notes and
drafts" freely and has no place for guidance
(`decisions/2026-12-10-which-kinds-of-knowledge-the-design-names.md:20`). Free shared drafts match this
repository's research files; free shared guidance matches no source that shares guidance (L24-12, L24-16, L24-17).

**L24-19. Dreaming is the memory kind's process; the self-improving harness is its output crossing into
guidance.** Benjamin placed dreaming at "the layer of agent memory" (capture line 99) and allowed it over company
docs "as proposals for edits" (capture line 104). The sources agree on both halves: dreaming writes memory freely
(MemOS, Honcho, EverOS, MIRIX, Letta) and proposes guidance (the talk, Cognee, `agent-loop`, beep-effect's Layer 1).
What makes it recursive is that accepted guidance changes the next sessions whose transcripts the next pass reads.

**L24-20. The YOYO essay gives the test for adding a kind.** "No concept enters unless a question that must be
answered requires it" (capture line 121). Each kind in the candidates below names the question that requires it;
a kind with no such question is left out.

## Candidate splits

Each candidate maps its kinds onto the six planes (retained evidence P0, deterministic projections P1, bitemporal
claims P2, curated memory P3, governed reads P4, background improvement P5; the
[seed](../capture/federated-agent-knowledge-architecture.md), Part III) and the three spaces
(`capture/05-Taxonomy.md:49`). P1 and P4 are not kinds: P1 renders every kind as
files for reading, and P4 applies each kind's read rule. Retained records are P0 under every candidate, written by
capture, never by an agent's edit, and removed only by an auditable erase.

### Candidate 1: five kinds (recommended)

| Kind | Question that requires it | Plane | Spaces | Who writes | Review | History | Expiry |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Scratch | What was I doing a moment ago? | none (working context, seed line 120) | personal | the agent | none | none | with the session |
| Own memory | What did I learn that helps me next time? | P3 personal, written by P5 too | personal, per person and per agent | the owner and its dreaming pass | after, by log and held conflicts (L24-4) | versions, per-node compare-and-set | none until measured (L24-5) |
| Shared drafts | What are we working out together? | P3 team | team (personal drafts too) | members, people and agents | after; never served as guidance or an answer | versions with author and session | ends by promotion or drop with one line learned |
| Guidance | How should every agent here do this? | P3 curated, proposed by P5 | team and organization | proposal only; dreaming proposes with examples and counts | before: a person accepts | versions with who accepted | superseded, never expired |
| Claims of record | Is goal step X blocked, as of when, and who says so? | P2 | team publication, organization release | proposal; pilot rules | before: signed ruling (D16) | bitemporal (D09) | never; Changed or Refuted |

Decision traces (capture line 109) are retained records in P0 that a claim or an accepted guidance change points
at; they need no kind of their own.

What it adds to or changes in the 32 decisions:

- **D01 and the 2026-12-10 pilot decision**: unchanged in scope; the destination names five kinds.
- **D10**: says it binds claims; memory, drafts and guidance may hold prose.
- **D14**: the propose scope also covers guidance; a separate write scope for own memory and drafts; the MCP server
  stays read-only.
- **D15**: binds claims; whether own memory or guidance is loaded at session start becomes a new question (Letta
  and the talk load core memory; D15 rested on evidence that injection both rescues and harms).
- **D16, D17, D18, D30**: guidance needs its own answers: does an accept need a passkey touch, does Benjamin's own
  guidance take two steps, is its queue measured apart, who rules team guidance. The `agent-loop` precedent is a
  person merging a pull request, with no passkey.
- **D20 and the 2026-12-10 cache decision**: scratch and own memory can be written offline, since no withdrawal
  can strand them; drafts and proposals keep D20's refusal.
- **The 2026-12-10 draft-file decision**: a guidance proposal can reuse the same draft-file path.
- **L24-2**: own memory and scratch cross the 2026-07-14 boundary unless they stay in each harness (question 2).

### Candidate 2: four kinds, as the open decision words them

Scratch, own memory, shared notes and drafts, claims of record. Guidance has no kind of its own: a skill or a rule
is either a shared note (written freely) or a claim (ruled like a blocked step).

| Kind | Plane | Spaces | Write | Review | History | Expiry |
| --- | --- | --- | --- | --- | --- | --- |
| Scratch | none | personal | free | none | none | with the session |
| Own memory | P3, P5 | personal | free | after | versions | none until measured |
| Shared notes and drafts | P3 | team, organization | free | after | versions | none until measured |
| Claims of record | P2 | team, organization | proposal | signed ruling | bitemporal | never |

Changes to the decisions are those of candidate 1 without the guidance items. It is one kind smaller. The cost is
L24-18: an organization-wide note written freely is the harm the talk names (`talk vtt:656`), and a skill ruled as
a claim needs a probe and a bitemporal version it has no use for.

### Candidate 3: two kinds, strictness set by the space

Notes and claims. A note's rule comes from the space it is written in, as in the talk, Letta's `read_only` and
OpenViking's writable scopes: free in a personal space; free with versions and review after in a team space;
read-only to agents in the organization space, changed only by proposal. Claims are always ruled. Dreaming writes
inside the space it reads and proposes across spaces.

| Kind | Plane | Personal | Team | Organization |
| --- | --- | --- | --- | --- |
| Note | P3, P5 | free, versions | free, versions, review after | proposal, a person accepts |
| Claim | P2 | not used | proposal, signed ruling | separate release, signed |

It adds a write policy per space and stretches D30 to each space's admins. It is the smallest model to build. It
cannot tell a shared draft from shared guidance inside one team space, which this repository does tell apart
(research through the gate, traits only on Benjamin's yes: L24-17).

## Open questions for Benjamin

### Where this lane stands against research 23 and 25

Research 23 recommends three regimes (private memory, guidance, claims of record); research 25 recommends three
kinds on three axes (agent memory, harness policy, claims of record), dropping scratch from the store and deferring
shared notes until a second person needs prose outside git. Both were read after this lane's sources were done.

- **All three lanes agree** that guidance is its own kind, changed only by a proposal a person accepts; that a
  dreaming pass writes memory directly and only proposes guidance; that claims stay as designed; and that no clock
  expires anything before measures exist. They also agree on what decides strictness: research 25's reach, status
  and effect axes are this lane's audience, reliance and steering questions under other names.
- **Scratch.** Research 23 folds scratch into private memory, since products vary its permission, not its schema;
  research 25 leaves it outside the store. This lane names it because its rule differs on the two points asked
  (this repository's `.scratch/` keeps no history and ends with its session, while memory keeps versions and is
  read again), but the difference is small. Under the recommended answer to question 2 scratch is never stored
  here, so naming it only marks a boundary, and folding it into own memory loses nothing else in candidate 1.
- **Shared drafts.** Here this lane differs. The question is what the design names for its destination, which has
  team and organization spaces (D01, and the 2026-12-10 pilot decision writes the freer kinds into the design now).
  Every multi-user source keeps a middle tier that people work on together and nobody relies on: this
  repository's research and plans, the talk's "all the way in between" (`talk vtt:843`), Letta's group blocks,
  Cognee's shared datasets, MemMachine's sets (L24-13, L24-17). Research 25's point is right for the pilot: today
  such drafts are git files, and the kind can stay git files until a second person needs more. Naming it now keeps
  an agent's team note from being stored as guidance or as a claim by default (L24-18).
- **What the knowledge base stores.** If question 2 goes as recommended, the store holds guidance and claims over
  retained records, and own memory is read from the harnesses. Research 23 recommends the same (its question 2:
  named now, left in the harness until a later goal); research 25 stores agent memory as a kind with
  compare-and-set writes. Research 23 also extends D15 so own memory is never injected at session start; this lane
  left that as a new question under D15 (candidate 1).

Candidate 3 (two kinds by space) is left out of question 1 as the split no other lane supports.

1. **How many kinds does the design name?**
   - **Five kinds (recommended)**: scratch, own memory, shared drafts, guidance and claims of record, over retained
     records. It is the split this repository already runs, it gives the self-improving harness a kind whose
     changes a person accepts, and it names the team tier the destination needs (L24-12, L24-17, L24-19).
   - **Three kinds, as research 23 and 25 recommend**: own memory, guidance and claims; scratch folded in or left
     out, shared drafts deferred until a second person needs them. Smaller; team notes have no named home yet.
   - **Four kinds, as worded**: scratch, own memory, shared notes and claims; shared guidance is then written
     freely as a note or ruled like a claim (L24-18).
   - **Claims only, as designed**: the pilot's model alone; every freer kind stays in the harnesses.
2. **Where do an agent's own memory and its scratch live?** beep-effect ruled on 2026-07-14 that "Product tables
   must never become an operator-memory backend"
   (`beep-effect/explorations/agent-memory-tiers-bitemporal-edges/DECISIONS.md:20-21`), and on 2026-08-29 that
   "File memory (each agent's `CLAUDE.md` / `MEMORY.md` plus repo docs) is the memory layer"
   (`beep-effect/standards/memory-architecture/04-decision-log.md:381`).
   - **In each harness, read by this knowledge base (recommended)**: keeps both rulings, and reuses beep-effect's
     agent-memory store (`beep-effect/goals/agent-memory-store/SPEC.md:52-53`) instead of building a second memory
     store (L24-2, L24-4); research 23 recommends the same.
   - **As a kind stored here**: one place for everything, as research 25 recommends; re-decides the 2026-07-14
     boundary for this product.
   - **Synced in**: harness files mirrored into each personal space for search; two copies to keep in step.
3. **What may a dreaming pass write without review?**
   - **Memory only; guidance and claims by proposal (recommended)**: the talk, Cognee and `agent-loop` agree, and it
     keeps the harness's instructions behind a person (L24-12, L24-16).
   - **Nothing; every output is a proposal**: the Dreams API's default of a new store to review and attach
     (`vault audit.md:95,101`); safest, and the review load grows with every pass.
   - **Memory and personal guidance; shared guidance by proposal**: as MemOS and MIRIX do for skills one owner
     holds; an agent's own instructions could drift unseen.
4. **When does each kind expire?**
   - **Nothing expires until a month of measures (recommended)**: beep-effect built tiers and could not justify a
     single parameter (L24-5); scratch alone ends with its session.
   - **Episodic and derived kinds expire by a set rule now**: as OpenViking's TTL on events and sessions (L24-15);
     the rule would be a guess.
   - **Use decays memory**: as MemOS archives unused dream output; it needs a usage log first.

Deferred to a later round, once the kinds are settled: who accepts a guidance proposal and how (a pull request a
person merges, as in `agent-loop`, or a passkey touch, as for a claim under D16).
