---
type: Decision
title: "Peer comparison challenges both pilot and destination while separating pilot reversals"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Challenge both pilot and destination, keeping proposed pilot reversals separate from later-gate blueprints — lets comparative evidence pressure-test Goal 1–3 design choices (data model, work-item tracking, versioning/rollback, CLI/MCP UX, tool folding) without silently rewriting frozen D01–D32; any proposed reversal returns to you as a formal supersedes decision."
  - "Keep Goal 1–3 (D01–D32) locked; fold findings into destination architecture and later-gate blueprints only — preserves the ready-to-graduate Goal 1 pilot unchanged while upgrading Planes 0–5, future retrieval/graph/provenance gates, and the later vendor/port catalog."
  - "Open the entire architecture to a ground-up rethink — allows widening Goal 1 beyond goal-step blockers or adopting an external engine directly, pausing graduation until comparative research settles whether the pilot itself should be broader."
recommended: "Challenge both pilot and destination, keeping proposed pilot reversals separate from later-gate blueprints — lets comparative evidence pressure-test Goal 1–3 design choices (data model, work-item tracking, versioning/rollback, CLI/MCP UX, tool folding) without silently rewriting frozen D01–D32; any proposed reversal returns to you as a formal supersedes decision."
answer: "Challenge both pilot and destination, keeping proposed pilot reversals separate from later-gate blueprints — lets comparative evidence pressure-test Goal 1–3 design choices (data model, work-item tracking, versioning/rollback, CLI/MCP UX, tool folding) without silently rewriting frozen D01–D32; any proposed reversal returns to you as a formal supersedes decision."
---

# Peer comparison challenges both pilot and destination while separating pilot reversals

I chose; the agent recommended the same.

## Question

How far may the comparative peer study change `explorations/federated-knowledge`'s existing design and 32 recorded
decisions (`D01`-`D20` answered by Benjamin; `D21`-`D32` delegated)?

## Answer

Challenge both the Goal 1-3 pilot and the wider destination architecture, keeping proposed pilot reversals strictly
separate from later-gate blueprints. Frozen decisions (`D01`-`D32`) are never silently rewritten; any comparative
finding that argues for reversing an existing decision is surfaced as a concrete `supersedes:` candidate for
Benjamin's explicit ruling.

## Rationale

The pilot's data model, work-item lifecycle, rollback/versioning semantics, CLI/MCP ergonomics, and vendor/port
boundary should earn their place against strong shipped peers (such as `beads`, `terminusdb`, `nocturne_memory`,
`graphiti`, `trustgraph`, and `basic-memory`) before code is written. Keeping proposed reversals explicitly separated
protects the repository's frozen-decision discipline while still allowing real improvements.

## Rejected options

- **Keep Goal 1-3 locked and update destination only**: prevents comparative evidence from catching genuine pilot
  design flaws before Goal 1 starts.
- **Open the entire architecture to a ground-up rethink**: discards 32 already-grounded decisions without first
  proving where external peers actually beat them.

## How to reverse

Record a new decision to lock Goal 1-3 early or to reopen the pilot scope more broadly.
