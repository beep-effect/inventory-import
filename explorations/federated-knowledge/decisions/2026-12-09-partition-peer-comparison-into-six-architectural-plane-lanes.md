---
type: Decision
title: "Partition peer comparison into six architectural-plane lanes"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Six architectural-plane lanes mapped to our system: (1) temporal state, work-item ledgers, versioning and rollback (beads, terminusdb, nocturne_memory, graphiti/zep, hindsight, Linear); (2) persistent agent memory, scopes and lifecycle (mem0, supermemory, OpenViking, EverOS, MemOS, honcho, MemMachine, memobase, memanto, LongMemory, mastra, julep, letta, Claude/Codex/Cursor); (3) coding-agent memory, local-first Markdown/SQLite and MCP/CLI UX (basic-memory, gbrain, qmd, claude-mem, agentmemory, Trail-Code, byterover-cli, deja-vu, memvid, potpie, graphify, Obsidian); (4) provenance, typed schemas, ontology and graph/hypergraph engines (trustgraph, dkg, semantica, typedb, neo4j suite, FalkorDB/GraphRAG-SDK, edgequake, ApeRAG, cognee); (5) permissioned enterprise search, curation UI and workspace apps (onyx, pipeshub-ai, dify, Flowise, quivr, FastGPT, xerj, Glean, Notion); (6) ambient capture and prior Beep ground-truth distillation (omi, screenpipe, meetily, anarlog, yogurt plus beep-effect dossiers, agent-memory-store scoreboard, semantica-canary, decision log)."
  - "Four core lanes plus a 1-row census table for tangential tools: puts zero deep-dive budget into ambient recorders (omi, screenpipe, meetily, anarlog, yogurt) or general RAG workflow builders (dify, Flowise, FastGPT, quivr), doubling code-read depth on temporal/work-item ledgers, memory lifecycles, coding-agent/MCP/local-first, and provenance/ontology/enterprise ACLs (with prior Beep ground truth folded into each lane)."
  - "Two-stage sweep: fast breadth census across all 50+ repos to score them objectively first, then a second pass deep-diving only the top 15 winners (adds one triage round-trip before deep source reading)."
recommended: "Six architectural-plane lanes mapped to our system: (1) temporal state, work-item ledgers, versioning and rollback (beads, terminusdb, nocturne_memory, graphiti/zep, hindsight, Linear); (2) persistent agent memory, scopes and lifecycle (mem0, supermemory, OpenViking, EverOS, MemOS, honcho, MemMachine, memobase, memanto, LongMemory, mastra, julep, letta, Claude/Codex/Cursor); (3) coding-agent memory, local-first Markdown/SQLite and MCP/CLI UX (basic-memory, gbrain, qmd, claude-mem, agentmemory, Trail-Code, byterover-cli, deja-vu, memvid, potpie, graphify, Obsidian); (4) provenance, typed schemas, ontology and graph/hypergraph engines (trustgraph, dkg, semantica, typedb, neo4j suite, FalkorDB/GraphRAG-SDK, edgequake, ApeRAG, cognee); (5) permissioned enterprise search, curation UI and workspace apps (onyx, pipeshub-ai, dify, Flowise, quivr, FastGPT, xerj, Glean, Notion); (6) ambient capture and prior Beep ground-truth distillation (omi, screenpipe, meetily, anarlog, yogurt plus beep-effect dossiers, agent-memory-store scoreboard, semantica-canary, decision log)."
answer: "Six architectural-plane lanes mapped to our system: (1) temporal state, work-item ledgers, versioning and rollback (beads, terminusdb, nocturne_memory, graphiti/zep, hindsight, Linear); (2) persistent agent memory, scopes and lifecycle (mem0, supermemory, OpenViking, EverOS, MemOS, honcho, MemMachine, memobase, memanto, LongMemory, mastra, julep, letta, Claude/Codex/Cursor); (3) coding-agent memory, local-first Markdown/SQLite and MCP/CLI UX (basic-memory, gbrain, qmd, claude-mem, agentmemory, Trail-Code, byterover-cli, deja-vu, memvid, potpie, graphify, Obsidian); (4) provenance, typed schemas, ontology and graph/hypergraph engines (trustgraph, dkg, semantica, typedb, neo4j suite, FalkorDB/GraphRAG-SDK, edgequake, ApeRAG, cognee); (5) permissioned enterprise search, curation UI and workspace apps (onyx, pipeshub-ai, dify, Flowise, quivr, FastGPT, xerj, Glean, Notion); (6) ambient capture and prior Beep ground-truth distillation (omi, screenpipe, meetily, anarlog, yogurt plus beep-effect dossiers, agent-memory-store scoreboard, semantica-canary, decision log)."
---

# Partition peer comparison into six architectural-plane lanes

I chose; the agent recommended the same.

## Question

How should the 50 `llms-full-projects.md` repositories, the four non-`llms-full` standouts (`nocturne_memory`, `qmd`,
`letta`, `semantica`), prior `beep-effect` studies, and proprietary baselines be partitioned into research lanes?

## Answer

Six parallel lanes aligned directly to the architectural planes and surfaces of `federated-knowledge`:

1. Temporal state, work-item ledgers, versioning and rollback (`beads`, `terminusdb`, `nocturne_memory`, `graphiti`,
   `zep`, `hindsight`, Linear, Zep Cloud).
2. Persistent agent memory, namespaces, scopes and lifecycle (`mem0`, `supermemory`, `OpenViking`, `EverOS`, `MemOS`,
   `honcho`, `MemMachine`, `memobase`, `memanto`, `LongMemory`, `mastra`, `julep`, `letta`, Claude/Codex/Cursor).
3. Coding-agent memory, local-first Markdown/SQLite and MCP/CLI UX (`basic-memory`, `gbrain`, `qmd`, `claude-mem`,
   `agentmemory`, `Trail-Code`, `byterover-cli`, `deja-vu`, `memvid`, `potpie`, `graphify`, Obsidian).
4. Provenance, typed schemas, ontology and graph/hypergraph engines (`trustgraph`, `dkg`, `semantica`, `typedb`,
   `neo4j`, `neo4j-graphrag-python`, `neo4j-labs--agent-memory`, `FalkorDB`, `GraphRAG-SDK`, `edgequake`, `ApeRAG`,
   `cognee`).
5. Permissioned enterprise search, curation UI and workspace apps (`onyx`, `pipeshub-ai`, `dify`, `Flowise`, `quivr`,
   `FastGPT`, `xerj`, Glean, Notion).
6. Ambient capture and prior `beep-effect` ground-truth distillation (`omi`, `screenpipe`, `meetily`, `anarlog`,
   `yogurt`, plus `beep-effect` memory dossiers, `agent-memory-store` validation scoreboard, `semantica-canary`
   results, and the memory architecture decision log).

## Rationale

Every project in `llms-full-projects.md` gets an explicit owner with no gaps, while each lane mirrors one slice of our
own architecture so comparisons translate directly into concrete schema, protocol, UX, and vendor/port findings.

## Rejected options

- **Four core lanes plus a 1-row census for tangential tools**: risks missing capture-pipeline or workspace-curation
  insights and leaves prior `beep-effect` distillation split across lanes.
- **Two-stage breadth census then deep dive**: adds an extra sequential wait before deep source inspection begins.

## How to reverse

Record a new decision to add a follow-up lane if synthesis exposes a missing cluster or unexamined repository.
