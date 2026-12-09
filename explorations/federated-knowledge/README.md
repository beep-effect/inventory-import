---
type: Exploration
title: Federated knowledge
description: A knowledge domain where a person or an agent proposes an evidence-backed claim about a work item, a reviewer publishes it for a team, and a correction keeps both what was true and what was known.
status: active
stage: capture
next: "Benjamin's answers to the first round (what the packet covers, who the pilot's people are, the first surface, where the primitives are built), then the research workflow on six providers."
---

# Federated knowledge

Benjamin assembled twelve documents for a slice and an app ([capture](CAPTURE.md)): eight design documents for a
package `@inventory/knowledge-domain`, the conversation and context seed they grew from, and a design review of
both. This packet challenges them, grounds them in research and in this repository's code, and ends in the
architecture, design, requirements, entity model and taxonomy the build follows.

## What the documents propose

Two scales, in one set of documents:

- **The pilot.** One domain package, `packages/knowledge/domain/`: four commands (`SubmitProposal`,
  `AcceptProposal`, `RejectProposal`, `WithdrawPublication`), three reads (`GetWorkItemHistory`,
  `ListOpenBlockers`, `OpenEvidence`) and five events. One case carries it: work item T-17 is blocked, then
  corrected on December 3 as cleared from December 2, and the system answers both "what did we know then" and
  "what do we know now about then".
- **The destination.** Personal, team and organization knowledge spaces over six planes (retained evidence,
  deterministic projections, bitemporal claims, curated memory, governed reads, background improvement), with
  PROV-O, offline intents, Markdown and JSON-LD as projections, and Alchemy's domain, AI and ontology work.

## What already exists here

- `goals/agent-record`, `goals/agent-briefings`, `goals/agent-outcomes` and `goals/documents-graph`: scrubbed
  captures, rebuilt tables, a read-only MCP server and the checked document graph.
- `goals/knowledge-substrate-ports`: thirty-six packages of beep-effect brought over as owned ports, in one draft
  pull request, waiting on `goals/modeling-ports`.
- `explorations/alchemy-domain` and its goals: the blocks of `@alchemy.run/domain` this repository builds with.
- `packages/knowledge/` does not exist.

## Open questions

The first round is with Benjamin; nothing is recorded as decided yet.

## Trail

- 2026-12-09: opened from Benjamin's request; the twelve documents copied into `capture/`.
