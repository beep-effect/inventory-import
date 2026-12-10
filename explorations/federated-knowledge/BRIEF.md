---
type: Brief
title: Brief
description: "Three goals, in order, for federated knowledge: a bitemporal WorkItem contract and domain proved in memory (knowledge-domain), the fourth model in apps/model with passkey-signed rulings, CLI propose and read-only MCP (knowledge-surfaces), and apps/knowledge with queue, versions, pulse and private measures (knowledge-app)."
---

# Brief

Written from the thirty-two decisions in [decisions/](decisions/), [report 07](research/07-the-lanes-merged-and-checked.md),
[report 08](research/08-a-divergent-run-on-six-frames.md) and the seven reviewed documents in
[design/](design/00-spine.md). Each rule below cites the decision that holds it.

## Problem

Agents and Benjamin work across dozens of goals, pull requests and plans in this repository, yet whether a numbered
goal step is currently blocked or cleared lives scattered across Markdown plans, pull request threads and chat
transcripts. No system records an evidence-backed claim about a step's state, separates what an agent proposes from
what Benjamin publishes, or preserves both what was true on a date (`validFrom`) and what was known on a date
(`recordedAt`) when a later correction changes or refutes an earlier claim.

Twelve capture documents ([CAPTURE.md](CAPTURE.md)) proposed a slice `@inventory/knowledge-domain` plus a six-plane
destination. Six research lanes, checked by sceptics ([report 07](research/07-the-lanes-merged-and-checked.md)), and
a six-frame divergent run ([report 08](research/08-a-divergent-run-on-six-frames.md)) grounded that proposal in this
repository's actual code and cut what does not fit:

- **What already exists here.** Three hosted models run in `apps/model` (`apps/model/src/Models.host.ts:41-46`,
  `apps/model/src/ModelRuntime.host.ts:26-29`) on `@alchemy.run/domain` 2.0.0-beta.88 (vendored in
  `vendor/alchemy/alchemy.run-domain-bd9d55b.tgz`) and Effect 4.2.1. `packages/catalog/domain` establishes the
  package layout, aggregate, transition, projection, query and `Prove` patterns. `packages/access` already ships
  Better Auth passkeys on PostgreSQL (`packages/access/host/src/Passkey.config.ts:18-31`), OAuth scopes
  (`packages/access/host/src/McpIssuer.config.ts:32,81,100`, `packages/access/host/src/DeviceGrant.config.ts:60,69-72`)
  and read-only MCP HTTP mounting (`packages/access/host/src/McpItems.http.ts:275-290`). `packages/knowledge/` and
  `apps/knowledge/` do not exist.
- **What the pilot builds.** One evidence-backed bitemporal claim domain for numbered goal steps
  ([D07](decisions/2026-12-09-a-work-item-is-a-goal-step.md)), where Benjamin and his agents
  ([D02](decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md)) propose `Blocked` or `Cleared`
  states with labelled evidence and machine-checked probes, Benjamin signs every ruling with a passkey touch
  ([D16](decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)), and every answer renders from structured
  fields and a closed vocabulary rather than agent prose
  ([D10](decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md)).

## Appetite

Three goals, each able to stop without the next ([D01](decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md),
[D03](decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md)):

- **Goal 1 (`knowledge-domain`).** About six pull requests, built test first in fifty-four ordered tests
  ([plan](design/06-build-vendor-and-phased-plan.md)): package and values, digest, as-of fold, aggregate, reads,
  and proofs plus Api surface. Adds no service, no host, no UI and no running cost; proved entirely in memory.
- **Goal 2 (`knowledge-surfaces`).** About five pull requests, eleven ordered tests: first the passkey WebAuthn
  assertion proof on a custom digest and the npm beta.88 block check, then `packages/knowledge/host`, the fourth
  model in `apps/model`, D1 projections, OAuth scopes, HTTP routes, `bun run beep knowledge` CLI, read-only MCP
  tools, the signing page and `ProbeRecheck.cron.ts`. If test 1 (the passkey proof) fails, goal 2 stops and returns
  to Benjamin as a new decision ([D16](decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)).
- **Goal 3 (`knowledge-app`).** About four pull requests: `apps/knowledge` (queue, versions, pulse, private
  measures page) and a paired run measuring whether reading accepted claims helps more than it hurts
  ([D05](decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md),
  [D15](decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md),
  [D18](decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md),
  [D19](decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md)).

## Sketch

```text
agent CLI (knowledge:propose) ─▶ Propose route (reads probes, labels authorship, digests) ─┐
                                                                                           ▼
Benjamin + passkey touch ─▶ Accept / Reject / Withdraw routes ──────────────────▶ WorkItem aggregate
                                                                                  (1 instance per step,
ProbeRecheck.cron.ts ─▶ submits Recheck challenges (never mutates versions) ────▶  apps/model, 4th model)
                                                                                           │
                                                    ┌──────────────────────────────────────┤
                                                    ▼                                      ▼
                                          VersionRows / ProposalRows             GetWorkItemVersions (View)
                                          (D1 projections + queries)                       │
                                                    │                                      ▼
                                                    ├─▶ apps/knowledge (queue, pulse, versions, private measures)
                                                    └─▶ KnowledgeMemberApi (CLI + read-only MCP, on demand only)
```

- **Aggregate and bitemporal model.** One `WorkItem` aggregate instance per `(organizationId, workItemRef)`
  ([D06](decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md)), four commands (`SubmitProposal`,
  `AcceptProposal`, `RejectProposal`, `WithdrawPublication`), five events (`ProposalSubmitted`, `ProposalAccepted`,
  `PublicationVersionPublished`, `ProposalRejected`, `PublicationWithdrawn`), eight reads. Versions are open-ended
  with `validFrom` and `recordedAt`; corrections are `Changed` or `Refuted`
  ([D09](decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md)). Future `validFrom`
  is refused with `StartsInTheFuture` ([D26](decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md)).
- **Closed vocabulary and zero agent prose in publications.** Claims are `Blocked` or `Cleared` only, never
  `Unknown` ([D24](decisions/2026-12-09-unknown-is-not-a-claimable-state.md)). Six dependency reason codes
  (`WaitsOnPullRequest`, `WaitsOnGoal`, `WaitsOnStep`, `WaitsOnDecision`, `CheckFailing`, `WaitsOnBenjamin`)
  ([D21](decisions/2026-12-09-the-pilot-starts-with-six-reason-codes.md)); `Cleared` reuses the same dependency
  reason code rendered in cleared tense ([D22](decisions/2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code.md)).
  Rejections use six closed return reasons only ([D25](decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md)).
  Accepting a proposal closes other pending proposals on the same item with the same state and full dependency
  reason (including target) as `AlreadyPublished` in the same commit
  ([D23](decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md)).
- **Evidence, probes and signing.** One support set per proposal with server-assigned authorship labels
  (`Independent`, `SelfSourced`, `AuthorUnknown`)
  ([D11](decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md)). Five closed probes
  (`PullRequestState`, `GoalDone`, `CheckConclusion`, `FileDigestAtHead`, `DecisionAnswered`); every `Cleared`
  carries a holding probe unless Benjamin proposes it himself
  ([D12](decisions/2026-12-09-every-cleared-carries-a-witness.md),
  [D13](decisions/2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md)). Only probes on cited
  evidence raise plan challenges ([D27](decisions/2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge.md)).
  Benjamin's own claims still take two steps and record `SelfAccepted`
  ([D17](decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md)).
- **Surfaces.** Agents propose through `bun run beep knowledge propose` with `knowledge:propose`
  ([D14](decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md)) and read accepted claims on
  demand only ([D15](decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)). `GetPulse` counts
  open steps of active goals ([D28](decisions/2026-12-09-the-pulse-counts-open-steps-of-active-goals.md)). Full
  schemas, file layout and test order live in [design/00-spine.md](design/00-spine.md) through
  [design/06-build-vendor-and-phased-plan.md](design/06-build-vendor-and-phased-plan.md).

## Rabbit holes

- **WebAuthn assertion over a ruling digest.** `packages/access` uses Better Auth's passkey plugin for sign-in, not
  per-ruling challenge signing. Goal 2 proves a real passkey assertion over `rulingDigest` in test 1 before any
  surface code lands; failure stops goal 2 for a new decision.
- **Passkey store and recovery.** `Passkey.config.ts:28` stays on `PluginStores.Enum.Postgres`
  ([D31](decisions/2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store.md)), ruling authority is scoped
  to organization admins with a registered passkey
  ([D30](decisions/2026-12-09-any-organization-admin-with-a-passkey-can-rule.md)), and the pilot plans for two
  passkeys registered from the start
  ([D32](decisions/2026-12-09-plan-for-two-passkeys-from-the-start.md)) with the screen vocabulary adopted as
  specified ([D29](decisions/2026-12-09-adopt-the-recommended-screen-vocabulary.md)).
- **Vendored `@alchemy.run/domain` differences.** `Aggregate.ts:133-141` `Transition` receives no `commandId` (so
  SHA-256 `rulingDigest` verification belongs in `decide`, not `Transition`), and `catalog`'s `evolveBy` drops the
  third `envelope` argument (so `packages/knowledge/domain` uses a 3-argument helper).
- **Retention and 31-day bitemporal reads.** `apps/model` inherits platform-wide `modelRetention`; goal 2 verifies
  that a 31-day-old `knownAt` query still answers against Durable Object storage.
- **No local checks on this host.** All type-checking, tests, `docs:check` and `fallow` run in hosted CI.

## No-gos

- No offline submit queue in the pilot ([D20](decisions/2026-12-09-the-pilot-has-no-offline-queue.md)).
- No write MCP server in the pilot ([D14](decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md)).
- No session-start injection of claims before the paired run proves net value
  ([D15](decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)).
- No bulk accept and no queue caps before a month of measured review load
  ([D18](decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md)).
- No per-agent numbers on the pulse ([D19](decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md)).
- No agent prose or evidence excerpts in published versions or model reads
  ([D10](decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md)).
- No new vendored packages; `@alchemy.run/domain` stays on the repository's existing pin.
- No goal launched by this brief until the packet graduates and an active goal slot opens.

## Map

| Goal | Part | Built on |
| --- | --- | --- |
| `knowledge-domain` | First vertical slice: `packages/knowledge/contract` (`ProposalId`, values, closed `Reason` / `ReturnReason` / `WorkItemAnswer` / `ProbeAnswer` catalogs) and `packages/knowledge/domain` (`Digest.rules.ts`, `AsOf.rules.ts`, `WorkItem` aggregate, 5 events, 8 reads, `Prove` suite, 54 ordered tests) | NET-NEW packages (`bun run beep create-package knowledge --family context --layer contract` and `--layer domain`); `packages/catalog/domain` patterns (`Item.aggregate.ts`, `Item.transition.ts`, `ItemRows.projection.ts`, `ImportOutcomes.query.ts`, `CatalogServer.api.ts`); `@alchemy.run/domain` 2.0.0-beta.88 |
| `knowledge-surfaces` | First vertical slice: passkey assertion proof over `rulingDigest` (test 1) and npm beta.88 block check (test 2); then `packages/knowledge/host`, 4th model in `apps/model`, D1 tables/projections, HTTP contract/handlers, `knowledge:propose` / `knowledge:read` scopes, `bun run beep knowledge` CLI, read-only MCP, signing page, `ProbeRecheck.cron.ts` (11 ordered tests) | NET-NEW `packages/knowledge/host`; `apps/model/src/Models.host.ts`, `apps/model/src/ModelRuntime.host.ts`; `packages/access/host/src/Passkey.config.ts`, `McpIssuer.config.ts`, `DeviceGrant.config.ts`, `McpItems.http.ts`; `ConfirmPlanSweep.host.ts` |
| `knowledge-app` | First vertical slice: `apps/knowledge` with Needs you queue, One step's versions, Pulse, Opening evidence, Private measures page; paired run against live steps | NET-NEW `apps/knowledge`; `@inventory/ui`; `docs/ui.md`; `packages/knowledge/contract` and `packages/knowledge/host` |

**Later, each when its gate is met** ([D01](decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md)):
an offline submit queue (when a machine works disconnected, [D20]); a second person who rules (when Benjamin names
one, [D02]); private and released sources (when a second reader exists, [D11]); a write MCP server (once the CLI
route is proven, [D14]); session-start claim list (when the paired run counts more rescues than regressions, [D15]);
a queue cap (after a month of measures, [D18]); bounded versions with an end (by new decision, [D09]); keyword or
vector retrieval (by measured miss rate, [report 07]); Markdown/JSON-LD/PROV-O exports (when a non-model reader
admits it); epistemics and text ports (when `goals/knowledge-substrate-ports` merges).

**Which goal is first.** `knowledge-domain`: all twelve spine design questions are settled ([D21] to [D32]), it
adds no service or running cost, and its fifty-four tests prove the bitemporal fold, probe rules, signing digest
check and Api surface in memory before any host, passkey or UI work begins.

[D01]: decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md
[D02]: decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D11]: decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D14]: decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md
[D15]: decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md
[D18]: decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[D09]: decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D20]: decisions/2026-12-09-the-pilot-has-no-offline-queue.md
[D21]: decisions/2026-12-09-the-pilot-starts-with-six-reason-codes.md
[D26]: decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md
[D32]: decisions/2026-12-09-plan-for-two-passkeys-from-the-start.md
[report 07]: research/07-the-lanes-merged-and-checked.md
