---
type: Goal
title: Evidence and corrections for a goal step
description: Prove in memory what was known about a blocked step at two different times, including after a correction or withdrawal.
status: active
from: explorations/federated-knowledge
---

# Evidence and corrections for a goal step

## Objective

Answer two questions about the same numbered goal step. Was it blocked at noon on December 2 according to
what we knew that evening? What do we now know about that same noon after a correction on December 3?
Keep the evidence, the proposal and the reviewer's ruling distinct so that both answers remain reproducible.

This is the first goal in the [brief](../../explorations/federated-knowledge/BRIEF.md). The
[research](../../explorations/federated-knowledge/research/07-the-lanes-merged-and-checked.md) explains the
scope. The [plan](PLAN.md) tracks the work and the launch condition.

## Non-goals

Leave hosting, storage, HTTP, real passkey assertions, CLI and MCP access to `knowledge-surfaces`.
Leave screens and the paired trial to `knowledge-app`. No offline queue, retrieval service or new vendor dependency.

## Constraints

Keep the contract values and catalogs in `packages/knowledge/contract` and the model, rules, ports and
in-memory implementations in `packages/knowledge/domain`. Follow the
[domain design](../../explorations/federated-knowledge/design/02-domain-design.md), the catalog model's
patterns and the repository's existing Alchemy pin. Give each organization and step its own `WorkItem`.
Keep the event envelope when evolving state. Check the ruling digest in `decide`, where the command ID is available.

## Acceptance

Run `bun run check` in hosted CI for the [54 ordered tests](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md).

- [ ] `Exports.test.ts`, `Values.property.test.ts` and `Catalogs.test.ts` verify public exports, numbered step
  references, nonempty support, required time inputs and closed vocabularies. Only Blocked and Cleared are claimable.
- [ ] `Digest.property.test.ts` and `Digest.test.ts` prove evidence order leaves the proposal digest unchanged
  and bind each ruling to its organization, proposal, reviewed head, action and command ID.
- [ ] `AsOf.property.test.ts` answers Blocked for T-17 at December 2 noon as known at 18:00 that day and
  Not blocked as known at 10:00 on December 3. Cover Changed, Refuted, withdrawal and missing history.
- [ ] `WorkItem.story.test.ts` and `Separation.story.test.ts` enforce signed human admin rulings, current heads,
  probe requirements, replay safety and final withdrawal. Acceptance closes matching pending proposals only
  when the state and full dependency reason including its target match.
- [ ] `Reads.story.test.ts` exercises all eight reads. Only the review queue returns proposal notes, agents
  cannot open evidence, and the pulse counts each open step once without per-agent figures.
- [ ] `Api.test.ts` exposes four commands on the server and only reads on the member API.
  `WorkItem.prove.test.ts` proves all eight transition rules and `Knowledge.verify.test.ts` checks the model lock.

## Decisions

- [Benjamin confirmed the twelve choices and approved graduation on 2026-12-15](../../explorations/federated-knowledge/decisions/2026-12-15-benjamin-confirms-the-twelve-choices-and-the-packet-graduates.md)
- [One aggregate per step](../../explorations/federated-knowledge/decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md)
- [Correction semantics](../../explorations/federated-knowledge/decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md)
- [Evidence for clearance](../../explorations/federated-knowledge/decisions/2026-12-09-every-cleared-carries-a-witness.md)
- [Self-acceptance still takes two steps](../../explorations/federated-knowledge/decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md)
