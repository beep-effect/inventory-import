---
type: Decision
title: "goals/ and explorations/ stay where they are; the check reads the four folders as one corpus"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Corpus.schema.ts#CorpusFolder
reversal: "Move the folders under docs/ with one command that rewrites every link and code citation and proves each still resolves."
---

Question: do `goals/` and `explorations/` move under `docs/`? Three layouts were weighed ([decision](2026-12-03-move-and-no-move-are-both-weighed.md)). A probe read all four folders as one graph in a quarter of a second wherever they sit ([report 05](../research/05-a-graph-over-the-real-documents.md)); a move rewrites 1,147 links and 582 citations in 266 code files ([report 01](../research/01-the-documents-as-they-are.md)).

Answer: no move. `docs/`, `goals/`, `explorations/` and the root `decisions/` are read by the check as one corpus, with typed links across them. No file moves. "I chose; the agent recommended the same."

Rationale: the connected data Benjamin wanted from the move comes from the check reading one graph, not from the folder a file is in; a packet can be computed from links wherever its files are ([report 06](../research/06-the-adhd-run.md), idea 3). A move would conflict once with every open branch that touches a goal, and many sessions hold such branches. Rejected: all under `docs/`; a part-move (the 80 root decisions, for instance); a trial before deciding.

This brings the root `decisions/` into what the check reads; today it is in none of the three bundles.
