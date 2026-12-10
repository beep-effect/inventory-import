---
type: Decision
title: "Peer sweep covers the 50 llms-full projects, prior Beep studies, and deep dives on top peers"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "All 50 projects in llms-full-projects.md plus prior Beep dossiers, with deep source dives on the ~15–20 closest architectural peers — covers every checkout in llms-full-projects.md, reuses Beep's verified source audits, and concentrates path:line code reads on the highest-signal peers (including key non-llms-full standouts like nocturne_memory, qmd, letta, and semantica)."
  - "Curated ~15–20 closest peers only — skips tangential categories (ambient screen/meeting recorders like meetily/screenpipe/yogurt and general LLM workflow builders like dify/Flowise/FastGPT) to go deeper per repo and finish faster."
  - "Full census across all 133 cloned checkouts plus deep dives on the winners — extracts architecture, storage, and data-model signatures from every repo in similar-projects-2026-12-09.md before deep-diving top donors (broadest coverage, longest run)."
recommended: "All 50 projects in llms-full-projects.md plus prior Beep dossiers, with deep source dives on the ~15–20 closest architectural peers — covers every checkout in llms-full-projects.md, reuses Beep's verified source audits, and concentrates path:line code reads on the highest-signal peers (including key non-llms-full standouts like nocturne_memory, qmd, letta, and semantica)."
answer: "All 50 projects in llms-full-projects.md plus prior Beep dossiers, with deep source dives on the ~15–20 closest architectural peers — covers every checkout in llms-full-projects.md, reuses Beep's verified source audits, and concentrates path:line code reads on the highest-signal peers (including key non-llms-full standouts like nocturne_memory, qmd, letta, and semantica)."
---

# Peer sweep covers the 50 llms-full projects, prior Beep studies, and deep dives on top peers

I chose; the agent recommended the same.

## Question

How wide should the project sweep be across the local `knowledgebase_and_memory` checkout collection (133 cloned
repositories in `similar-projects-2026-12-09.md`, 50 with verified `llms-full.txt` bundles in
`llms-full-projects.md`, and 15+ already covered by prior `beep-effect` source and documentation dossiers)?

## Answer

Cover all 50 projects listed in `llms-full-projects.md` plus the prior `beep-effect` dossiers, and perform deep
`path:line` source inspections on the ~15-20 closest architectural peers (explicitly including high-signal local
clones outside `llms-full-projects.md` such as `nocturne_memory`, `qmd`, `letta`, and `semantica`).

## Rationale

`llms-full-projects.md` already curates the 50 projects with full-text documentation references alongside prior
verified `beep-effect` code audits (OriginTrail DKG, TrustGraph, Graphiti/Zep, Cognee, Supermemory, Mem0, Semantica,
Hindsight, Letta, Mastra, LangMem, FalkorDB, Microsoft GraphRAG, LlamaIndex, Neo4j). Reusing those verified audits
and spending fresh `path:line` depth on the closest un-audited peers gives broad coverage without diluting depth
across 133 repositories.

## Rejected options

- **Curated ~15-20 closest peers only**: leaves the other 30+ projects in `llms-full-projects.md` uncataloged,
  risking blind spots on permissioned enterprise search, ambient capture, or workflow patterns.
- **Full census across all 133 cloned checkouts**: spreads agent budget thinly over dozens of near-duplicate RAG
  wrappers before reaching deep architectural synthesis.

## How to reverse

Record a new decision to expand the census to the remaining clones in `similar-projects-2026-12-09.md` if any
unexamined cluster turns out to be load-bearing for a later goal.
