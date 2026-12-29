---
type: Exploration
title: Federated knowledge
description: A knowledge domain where a person or an agent proposes an evidence-backed claim about a work item, a reviewer publishes it for a team, and a correction keeps both what was true and what was known.
status: graduated
stage: graduated
next: "goals/knowledge-domain and goals/knowledge-surfaces are done; goals/knowledge-app was dropped on 2026-12-29."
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

## Research

Six lanes, one a provider, each with the same brief and its own focus: [the field today](research/01-lane-grok-the-field-today.md)
(Grok 4.7), [the product](research/02-lane-muse-the-product.md) (Muse Wonder 1.0),
[the repository and Alchemy](research/03-lane-opus-the-repository-and-alchemy.md) (Opus 5.5),
[formal models](research/04-lane-gemini-formal-models.md) (Gemini 4 Neon),
[an adversarial review](research/05-lane-astra-adversarial-review.md) (GPT-6.2 Astra) and
[local-first and retrieval](research/06-lane-kimi-local-first-and-retrieval.md) (Kimi K3.1 Pro).

[The lanes, merged and checked](research/07-the-lanes-merged-and-checked.md) is the report to read: sceptics tried to
refute the 91 claims the conclusions rest on (71 confirmed, 20 corrected, none refuted), and it says what the twelve
documents got wrong, what holds, and the design after the research.
[A divergent run on six frames](research/08-a-divergent-run-on-six-frames.md) kept five ideas of 53. Nothing was run:
every statement about a library comes from reading its installed source.

## Decisions

Of the thirty-two design choices made on 2026-12-09, Benjamin answered twenty by dialog and delegated twelve
to the orchestrator overnight. He confirmed all twelve on 2026-12-15.

- [A correction is Changed or Refuted, on versions with a start and no end](decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md).
- [A passkey touch signs each decision](decisions/2026-12-09-a-passkey-touch-signs-each-decision.md).
- [A proposal carries one support set, each source labelled](decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md).
- [A publication holds fields and a reason from a closed list](decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md).
- [A Refuted correction needs a witness or is my own proposal](decisions/2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md).
- [A work item is a goal's numbered step](decisions/2026-12-09-a-work-item-is-a-goal-step.md).
- [Agents propose through a CLI with a propose scope](decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md).
- [Agents read accepted claims only when they ask](decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md).
- [My own claims take two steps and say self-accepted](decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md).
- [Every Cleared carries a machine-checked witness](decisions/2026-12-09-every-cleared-carries-a-witness.md).
- [One WorkItem aggregate instance per item](decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md).
- [Numbers per agent are on a private page, not the pulse](decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md).
- [Publications hold blocked; a plan that disagrees raises a challenge](decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md).
- [The app is a new app, apps/knowledge](decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md).
- [The knowledge model is a fourth model in apps/model](decisions/2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model.md).
- [The packet covers the whole design, pilot first](decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md).
- [The pilot has no offline queue](decisions/2026-12-09-the-pilot-has-no-offline-queue.md).
- [The pilot's people are Benjamin and his agents](decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md).
- [The primitives are built in the first goal, after the brief](decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md).
- [The review load is measured before it is capped](decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md).
- [The pilot starts with six reason codes](decisions/2026-12-09-the-pilot-starts-with-six-reason-codes.md) (delegated).
- [A Cleared proposal reuses its dependency reason code](decisions/2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code.md) (delegated).
- [Accepting a proposal closes matching pending proposals](decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md) (delegated).
- [Unknown is not a claimable state](decisions/2026-12-09-unknown-is-not-a-claimable-state.md) (delegated).
- [RejectProposal accepts a closed list of return reasons](decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md) (delegated).
- [A proposal starting later than submit time is refused](decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md) (delegated).
- [Only probes on cited evidence raise a plan challenge](decisions/2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge.md) (delegated).
- [The pulse counts open steps of active goals](decisions/2026-12-09-the-pulse-counts-open-steps-of-active-goals.md) (delegated).
- [Adopt the recommended screen vocabulary](decisions/2026-12-09-adopt-the-recommended-screen-vocabulary.md) (delegated).
- [Any organization admin with a registered passkey can rule](decisions/2026-12-09-any-organization-admin-with-a-passkey-can-rule.md) (delegated).
- [Passkeys stay in the existing PostgreSQL auth store](decisions/2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store.md) (delegated).
- [Plan for two passkeys registered from the start](decisions/2026-12-09-plan-for-two-passkeys-from-the-start.md) (delegated).

## Design and brief

[The brief](BRIEF.md) summarizes the problem, appetite, sketch, rabbit holes, no-gos and three-goal map.
[The spine](design/00-spine.md) holds the one set of names every design document uses. The six documents built on
it: [architecture](design/01-architecture.md), [domain design](design/02-domain-design.md),
[product requirements](design/03-product-requirements.md),
[entity model and data dictionary](design/04-entity-model-and-data-dictionary.md),
[taxonomy and words](design/05-taxonomy-and-words.md) and
[build, vendor and the phased plan](design/06-build-vendor-and-phased-plan.md), which lists goal 1's fifty-four
tests in order. All seven files were reviewed and fixed in place by Gemini 4 Neon across the five lenses (decisions,
evidence, repository fit, tests, and person and prose).

## Open questions

None. All twelve spine design questions (six before goal 1, plus plan-challenge scope, pulse scope, screen words,
who rules in code, passkey storage in goal 2, and two passkeys from the start) are settled and recorded in
`decisions/`.

## Trail

- 2026-12-09: opened from Benjamin's request; the twelve documents copied into `capture/`. Four
  decisions answered by dialog. Six research lanes started, one a provider, each with the same brief and its own
  focus: the field today (Grok), the product and its people (Muse), this repository and Alchemy (Opus), formal
  models and standards (Gemini), an adversarial review of the eight design documents (Astra), and local-first
  operation, capture and retrieval (Kimi).
- 2026-12-09: the six lane reports landed and were merged and checked (reports 07 and 08). Sixteen more decisions
  answered in four rounds: one aggregate instance per goal step, publications as the state of blocked, a passkey
  touch on each decision, a CLI with a propose scope, corrections as Changed or Refuted, a fourth model in
  `apps/model`, a witness for every Cleared, publications as fields with a closed reason, no caps before a month of
  measurement, reads only when asked, one labelled support set, no offline queue, and numbers per agent on a
  private page. The design documents started.
- 2026-12-09: the spine and the six design documents written. The planned workflow stopped after the spine on the
  Claude weekly limit; the six documents were then written and checked for links, line length and consistency in one
  session, and three defects fixed.
- 2026-12-09: Gemini 4 Neon ran the five-lens review over all seven design files, verified 29 `file:line` citations,
  fixed every required finding across decisions, evidence, repository fit, tests (expanded goal 1 to 54 ordered
  tests and goal 2 to 11), and screens/prose, and added two open questions (Cleared reason before goal 1; passkey
  storage before goal 2).
- 2026-12-09: eight open questions (all six before goal 1, plus plan-challenge scope and pulse scope) answered by
  the orchestrator under Benjamin's overnight delegation and recorded with `chose: orchestrator` and
  `asked: delegated`.
- 2026-12-09: `BRIEF.md` written and all four remaining goal-2/3 questions (screen words, admin ruling authority,
  PostgreSQL passkey store, two passkeys from the start) settled by the orchestrator under overnight delegation
  and recorded with `chose: orchestrator` and `asked: delegated`.
- On 2026-12-15 Benjamin [confirmed all twelve choices and approved graduation](decisions/2026-12-15-benjamin-confirms-the-twelve-choices-and-the-packet-graduates.md).
  The [first goal](../../goals/knowledge-domain/SPEC.md) has a [plan](../../goals/knowledge-domain/PLAN.md).
  Implementation waits for an active goal slot under the [brief](BRIEF.md#no-gos).
- On 2026-12-17 Benjamin [seeded the second goal](decisions/2026-12-17-knowledge-surfaces-is-seeded-now.md),
  [`knowledge-surfaces`](../../goals/knowledge-surfaces/SPEC.md), and settled its two open questions: the
  [routes mount on the site Worker](decisions/2026-12-17-knowledge-routes-mount-on-the-site-worker.md) and the
  [recheck runs hourly](decisions/2026-12-17-the-probe-recheck-runs-hourly.md).
- On 2026-12-29 the third goal, `knowledge-app`, was dropped with
  [the goal set](../ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).
