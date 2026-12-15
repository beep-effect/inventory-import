---
type: Exploration
title: Builder runtime
description: What an app builder runs on (actors, durable workflows, sandboxes, git, state machines, a screen kit drawn by two renderers), read from Effect, Alchemy and Cloudflare before any domain is designed.
status: graduated
stage: graduated
next: "workflow-table and app-history are done; app-sandbox is seeded and active, with kit-description saved for the next wave."
---

# Builder runtime

Benjamin's list of wanted work asks why this repository does not use `effect/cluster`, and asks for durable
schedules, state machines, sandboxes, git and actors on Durable Objects ([capture](CAPTURE.md)). Those are
questions about a runtime: what a product in which people build their own apps over their own data would run on.
They can be answered before anyone knows which records such a product holds.

The domain is out of this packet. Which records, links and actions exist, the full WMS and ERP design, the agent a
person of the app talks to and the integrations are designed after the brief of the map of the target app, which
is kept in a private repository
([decision](decisions/2026-12-08-runtime-research-now-and-the-domain-after-the-brief.md)).

## The questions

1. **Actors.** What does `effect/cluster` give (entities, singletons, sharding, a mailbox) and what does a
   Durable Object give, and where do they overlap? Why is neither used here today, and what would the first use
   be? The [alchemy-domain packet](../alchemy-domain/README.md) read the cluster concepts of
   `@alchemy.run/domain`; this starts from its reports.
2. **Durable work.** Durable schedules in `Activity.retry`, workflows that outlive a request, and
   `HttpMiddleware.rateLimit` (new in Effect 4.2): what each replaces in this repository.
3. **State machines.** Statecharts for an import, a document or a workflow a person defines: XState 6, a tagged
   union with a transition function, or the model's own decisions. Which is serializable, which can be checked,
   and which a builder's user can edit.
4. **Sandboxes.** Where code that a builder's user (or an agent on their behalf) wrote runs: an isolate per app,
   a container, a dispatch namespace. What each isolates and what each costs.
5. **Git.** Whether an app built in the product is a repository (history, branches, review, roll-back), and what
   holds it.
6. **One kit, two renderers.** Whether the screen kit's components can be one description (tokens, words, states)
   drawn by a package on `effect/ui` and a package on React
   ([decision](decisions/2026-12-08-one-kit-two-renderers.md)).

No technology already in the repository is assumed to stay; each question compares what is here with what else
exists.

## Research

| Report | Headline |
| --- | --- |
| [01 The runtime, lane by lane and checked](research/01-the-runtime-lane-by-lane-and-checked.md) | Three lanes, 288 distinct claims, 85 read by sceptics: 80 confirmed, 5 corrected. The classic `effect/cluster` cannot run on Workers and its Cloudflare adapter is experimental. `Activity.retry` is durable only above a threshold. XState 6 is a beta whose JSON cannot hold every part of a machine. Agent-written code and published apps run in Dynamic Workers. Benjamin answered seven questions it raised; one is deferred to the domain. |

## Decisions

`bun run beep decisions list explorations/builder-runtime` prints them.

- [Runtime research now and the domain after the brief](decisions/2026-12-08-runtime-research-now-and-the-domain-after-the-brief.md)
- [One kit, two renderers](decisions/2026-12-08-one-kit-two-renderers.md)
- [The agent slice is an agent inside the product](decisions/2026-12-08-the-agent-slice-is-an-agent-inside-the-product.md)
- [A customer's workflow is a schema transition table](decisions/2026-12-09-a-customers-workflow-is-a-schema-transition-table.md)
- [An app's history is kept in Cloudflare Artifacts](decisions/2026-12-09-an-apps-history-is-kept-in-cloudflare-artifacts.md)
- [Sagas stay on Alchemy's engine](decisions/2026-12-09-sagas-stay-on-alchemys-engine.md)
- [A customer's workflow runs on the saga engine](decisions/2026-12-09-a-customers-workflow-runs-on-the-saga-engine.md)
- [A published app runs in a Dynamic Worker](decisions/2026-12-09-a-published-app-runs-in-a-dynamic-worker.md)
- [Actors stay the domain host's objects and no cluster yet](decisions/2026-12-09-actors-stay-the-domain-hosts-objects-and-no-cluster-yet.md)
- [The description and React first, and effect/ui when stable](decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)
- [A running workflow finishes on the version it started on](decisions/2026-12-09-a-running-workflow-finishes-on-the-version-it-started-on.md)
- [The app's history is built before the sandbox](decisions/2026-12-09-the-apps-history-is-built-before-the-sandbox.md)
- [The brief matches, and the goal workflow-table is seeded](decisions/2026-12-09-the-brief-matches-and-the-goal-workflow-table-is-seeded.md)

Two decisions of the [architecture log](../ideal-architecture/README.md) bound this packet: new goals enter
[one in, one out](../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md), and
its research [starts now on three lanes](../ideal-architecture/decisions/2026-12-08-the-two-packets-research-starts-now-on-three-lanes.md).

## Trail

- 2026-12-08 — Opened from Benjamin's answers by dialog. Three decisions recorded. Research lanes started.
- 2026-12-09 — Three lanes reported 288 distinct claims; sceptics read 85 of them against primary sources. Benjamin
  answered two questions the lanes raised: a customer's workflow is a schema transition table, and an app's history
  is kept in Cloudflare Artifacts.
- 2026-12-09 — Report 01 written. Benjamin answered four more: sagas stay on Alchemy's engine, a customer's
  workflow runs there too, a published app runs in a Dynamic Worker, and no `effect/cluster` yet. Then a seventh:
  the description and the React renderer first, `effect/ui` when stable.
- 2026-12-09 — The [brief](BRIEF.md) written: four goals in order (`workflow-table`, `app-history`, `app-sandbox`,
  `kit-description`), the domain left to another packet's brief. Benjamin answered two questions it raised: a
  running workflow finishes on the version it started on, and the app's history is built before the sandbox.
- 2026-12-09 — Benjamin said the brief matches. The packet graduated; the goal
  [workflow-table](../../goals/workflow-table/SPEC.md) is seeded from it and not begun.
- 2026-12-15 — After `workflow-table` and `app-history` closed, Benjamin answered
  [the next-wave decision](../../decisions/2026-12-15-start-app-sandbox-and-catalog-and-shacl.md) to seed and start
  [app-sandbox](../../goals/app-sandbox/SPEC.md) and hold `kit-description` for the next wave.
