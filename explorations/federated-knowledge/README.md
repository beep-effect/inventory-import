---
type: Exploration
title: Federated knowledge
description: A knowledge domain where a person or an agent proposes an evidence-backed claim about a work item, a reviewer publishes it for a team, and a correction keeps both what was true and what was known.
status: active
stage: research
next: "six research lanes are running (Grok 4.7, Muse Wonder 1.0, Opus 5.5, Gemini 4 Neon, GPT-6.2 Astra, Kimi K3.1 Pro); then their claims go to sceptics, a divergent run and a review-and-fix loop over the design documents, and the second round of questions goes to Benjamin."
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

Decided on 2026-12-09, by dialog (`bun run beep decisions list explorations/federated-knowledge` prints them):

- [The packet covers the whole design, pilot first](decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md).
- [The pilot's people are Benjamin and his agents](decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md).
- [The app is a new app, `apps/knowledge`](decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md).
- [The primitives are built in the first goal, after the brief](decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md).

Open, and waiting on the research:

1. What a work item and a blocker are when the data is this repository's goals and pull requests.
2. Which blocks of `@alchemy.run/domain` carry the model, and how one command commits a proposal and a publication
   together.
3. What the knowledge domain depends on from the owned ports, and what is built or vendored before the core.
4. Whether the ontology pull request of Alchemy is depended on, with `goals/alchemy-off-the-pin` active.
5. The host of `apps/knowledge`, its store and its sign-in.
6. Which parts of the destination are goals after the pilot, and each one's gate.

## Trail

- 2026-12-09: opened from Benjamin's request; the twelve documents copied into `capture/`. Four
  decisions answered by dialog. Six research lanes started, one a provider, each with the same brief and its own
  focus: the field today (Grok), the product and its people (Muse), this repository and Alchemy (Opus), formal
  models and standards (Gemini), an adversarial review of the eight design documents (Astra), and local-first
  operation, capture and retrieval (Kimi).
