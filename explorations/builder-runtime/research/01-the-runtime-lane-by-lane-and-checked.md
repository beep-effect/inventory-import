---
type: Research
title: "The runtime, lane by lane and checked"
description: "What an app builder could run on, question by question: what three research lanes chose, what sceptics confirmed or corrected, what Benjamin decided, what is deferred, and what nobody checked."
---

# The runtime, lane by lane and checked

Three lanes researched the six questions of the [packet](../README.md) on 2026-12-08 and 2026-12-09: Claude Fable
5.2 at medium with its deep-research skill ("Fable"), Gemini 4 Neon at xhigh through Antigravity ("Gemini"), and
Grok 4.7 at xhigh through its own CLI with X search ("Grok"). Their reports held 288 distinct claims. The 85 that
choices lean on most went to sceptics in seven batches, one Claude Fable 5.2 sceptic a batch, who read each
against its primary source on 2026-12-09: 80 confirmed, 5 corrected, 0 refuted, 0 unverifiable. The other 203
claims were not checked.

The rule of this report: a choice rests only on a claim a sceptic confirmed or corrected, and the corrected fact
is the one used. Anything else is marked "said by <lane>, unchecked". Where the lanes differ and no checked fact
settles it, the choice is left open and named as a question. Nothing was installed or run. No sceptic read this
repository's own code; the two statements about what it runs today were read in the code afterwards and are
marked so.

In the tables, "checked" covers the row's facts unless a cell says otherwise. "DO" is a Durable Object.

## 1. Actors

| Option | Version, licence or price | Gives | Lacks | Checked |
| --- | --- | --- | --- | --- |
| `effect/cluster` with runners | effect 4.2.1; MIT (unchecked) | Entities, singletons, sharding, a SQL mailbox (export list said by Fable and Gemini, unchecked) | Every module is `@stability unstable`. `SqlRunnerStorage` takes shard locks as PostgreSQL or MySQL advisory locks by default. That it needs Node is said by Fable, unchecked | Checked |
| `@effect/platform-cloudflare` (`CloudflareCluster`) | 4.2.1, on npm since 2026-12-06; MIT (unchecked) | One DO per entity instance, by type and id, across four DO classes. `AlchemyCloudflareCluster.make` registers them inside an Alchemy `Cloudflare.Worker` | Experimental: "Its APIs may change in patch releases." Its README says "The live deployment smoke has not yet been verified." No shard routing, shard locks or runner fleet. `Sharding.getSnowflake` dies as unsupported; `Sharding.send`, `sendOutgoing`, `notify` and `pollStorage` die as not implemented. An entity holding `Entity.keepAlive` re-arms its alarm every 30 seconds by default | Checked |
| `@alchemy.run/domain` on DOs | 2.0.0-beta.88, npm `latest` since 2026-12-03; Apache-2.0 (unchecked) | One model runs in memory for tests and on Cloudflare, Rivet or Effect Cluster in production. Since beta.87 a model is one DO class and every instance is its own object | A beta. Its ontology package exists only in pull request 3873, an open draft (GitHub marks it one; its author's post of 2026-12-07 does not call it that, as Grok said) | Checked |
| A bare DO | Workers Paid; prices unchecked | 10 GB of SQLite an object on Paid (1 GB on Free), one alarm at a time, retried up to 6 times, point-in-time recovery over 30 days | A typed protocol (said by Fable, unchecked) | Checked |

Sources: <https://github.com/Effect-TS/effect/tree/5a7df87056d26cb7721133704e89a037cb3dd60f/packages/platform/cloudflare>,
<https://developers.cloudflare.com/durable-objects/platform/limits/>, <https://alchemy.run/domain/>.

**The lanes.** All three stay off the runner-and-shard cluster on Workers. Fable adopts Effect's adapter now for
one use: one entity per organization, holding its model-call allowance or rate-limit counter. Gemini and Grok put
the domain host first, with one object per aggregate instance, and keep Effect's adapter as the runner-up.

**Why this repository does not use `effect/cluster`.** From the checked claims: the classic cluster cannot run
on Workers: its storage locks shards through PostgreSQL or MySQL and its runners are a fleet of processes. The
form that can, `CloudflareCluster`, is experimental, has no verified live deployment, and leaves five `Sharding`
methods dead. And an actor's work already has a home: the domain library puts each model instance in its own DO
and names Effect Cluster as a production host, so the model keeps a way onto a cluster later.

**The overlap.** An entity on the adapter is a DO, with Effect's entity protocol on top.

**Concluded:** no runner-and-shard cluster. **Decided** by Benjamin on 2026-12-09:
[actors stay the domain host's objects](../decisions/2026-12-09-actors-stay-the-domain-hosts-objects-and-no-cluster-yet.md),
and Effect's adapter waits for a verified deployment.

## 2. Durable work

| Option | Version, licence or price | Gives | Lacks | Checked |
| --- | --- | --- | --- | --- |
| Alchemy's DO workflow engine | `@alchemy.run/domain` 2.0.0-beta.88 | `layerDurableObjects` provides a `WorkflowEngine`. Each execution is one DO with its journal in SQLite. A saga is built with `Workflow.make` from `effect/workflow` | A beta. Whether it sets the in-memory sleep threshold was not checked | Checked |
| Effect's `CloudflareWorkflowEngine` | `@effect/platform-cloudflare` 4.2.1 | Sets `DurableClock.InMemoryThreshold` to zero, so every sleep is durable | Experimental, as the whole package | Checked |
| Cloudflare Workflows | Paid: 500,000 steps a month, then $0.80 per 100,000; retries not counted | `step.sleep` up to 365 days | Cannot be deployed to Workers for Platforms namespaces | Checked |
| `HttpMiddleware.rateLimit` | effect 4.2.x; merged 2026-12-02 | Takes a `RateLimiter` from `effect/persistence` and calls its `consume` before the handler | The only `RateLimiterStore` layers are `layerStoreMemory` and `layerStoreRedis` | Checked |
| Cloudflare's Rate Limiting binding | Price unchecked | A counter at the edge | Approximate, counted per location, periods of 10 or 60 seconds only | Checked |

Sources: <https://github.com/Effect-TS/effect/blob/5a7df87056d26cb7721133704e89a037cb3dd60f/packages/effect/src/workflow/Activity.ts>,
<https://developers.cloudflare.com/workflows/reference/pricing/>,
<https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>.

**The corrected fact.** All three lanes said `Activity.retry` with a `schedule` suspends the workflow. It does so
only for a delay above the in-memory threshold, 60 seconds by default; a shorter delay is slept in memory as an
activity. Effect's Cloudflare engine sets the threshold to zero, so there every delay suspends. The feature
shipped in 4.2.0.

**The lanes.** Fable keeps Alchemy's DO engine and adds retry schedules to the sagas. Gemini runs sagas on
`CloudflareWorkflowEngine` and tenant automations on Cloudflare Dynamic Workflows. Grok runs sagas on "the host's"
engine and steps a customer process from its object's alarm. All three put the rate-limit counter in a DO. Fable
says `rateLimit` could then replace the app's `AddressLimit` wrapper (said by Fable, unchecked). No lane named
code that retry schedules would replace.

**This repository today.** The model Worker builds its hosts with `DomainCloudflare.layerDurableObjects`
(`apps/model/src/ModelWorker.main.ts`, read on 2026-12-09), so its sagas run on Alchemy's DO engine. The local
Alchemy checkout (commit `72ad0bc4d3`, 83 commits behind upstream) nowhere names `InMemoryThreshold`, so on that
engine a retry delay under a minute is slept in memory. Upstream was not read for this.

**Concluded:** `HttpMiddleware.rateLimit` works here only over a `RateLimiterStore` we write on a DO. A retry
delay under a minute is durable only on an engine that lowers the threshold. **Decided** by Benjamin on
2026-12-09: [sagas stay on Alchemy's engine](../decisions/2026-12-09-sagas-stay-on-alchemys-engine.md), and
[a customer's workflow runs on it too](../decisions/2026-12-09-a-customers-workflow-runs-on-the-saga-engine.md).

## 3. State machines

| Option | Version, licence | Serializable | Checkable | Lacks | Checked |
| --- | --- | --- | --- | --- | --- |
| XState 6 JSON | 6.0.0-beta.12 of 2026-12-08, a prerelease | `machineToJSON` and `machineFromJSON` are public. A definition is fully portable only with no `@code` expressions; code runs only when an evaluator is supplied | A CLI (`inspect`, `validate`, `simulate`, `test`, `replay`, `diff`) works on JSON and runs no application code | A beta: "APIs and behavior may change" | Checked |
| `@xstate/test` | 2.0.0-beta.7, needs `fast-check` | | Sends generated event sequences to the machine and the implementation and fails when they differ | Itself a beta | Checked |
| A transition table in Effect Schema, one reducer | Ours to write | Yes, by design | By walking the graph on save (said by Fable, unchecked) | Hierarchy, parallel states, delays | Not a claim |
| A tagged union in code, with `Prove` | `@alchemy.run/domain` 2.0.0-beta.88 | No, it is code | `Prove` loads `z3-solver` and `oxc-parser` when it runs | A user cannot edit it | Checked |
| `effect-machine` 0.32.2 and `@typeonce/effect-machine` 0.48.0 | Two libraries by different authors, both for Effect 4 | Unchecked | Unchecked | Both pre-1.0, neither an Effect-TS package | Versions checked |

Sources: <https://stately.ai/docs/xstate/v6/serialization>, <https://stately.ai/docs/xstate/v6/model-based-testing>,
<https://registry.npmjs.org/xstate>.

**The corrected fact.** Gemini said XState 6's JSON omits inline actors, runtime schemas, state `input` and
`choice` functions. Two things were merged. Omitted from the JSON: actor logic objects (inline actors), runtime
schemas and class instances. Not yet representable, so not fully portable: state `input`, `enq.listen`,
`enq.subscribeTo` and `choice` functions. Inline functions are kept as `@code` text. Effect 4.2.1 has no machine
module.

**The lanes.** All three: a customer's workflow is data with no closures, checked before save, and the platform's
own records stay tagged unions in code. Fable takes the Schema table, Grok XState 6 JSON; Gemini allows either.

**Concluded:** the core stays a tagged union. Any customer form forbids `@code`. **Decided** by Benjamin on
2026-12-09: a customer's workflow is
[a schema transition table](../decisions/2026-12-09-a-customers-workflow-is-a-schema-transition-table.md).

## 4. Sandboxes

| Option | Status, price | Isolates | Lacks | Checked |
| --- | --- | --- | --- | --- |
| Dynamic Workers | Open beta since 2026-03-24. 1,000 unique Workers a month, then $0.002 per Worker per day | A V8 isolate, "a few milliseconds" to start (vendor). `globalOutbound: null` cuts the network; `cpuMs` and `subRequests` can be lowered per call | A beta. 4 distinct Dynamic Workers in flight per Worker request, 10 per DO. No operating system | Checked |
| Workers for Platforms | $25 a month, 1,000 scripts, then $0.02 a script | A script per tenant in a dispatch namespace | Cloudflare Workflows cannot deploy there. Its outbound Worker does not see binding traffic (said by Fable, unchecked) | Checked |
| Cloudflare Containers, Sandbox SDK | Generally available since 2026-04-13; rates unchecked | A microVM with its own kernel and network per instance | Cold start of 1 to 3 seconds (said by Fable, unchecked) | Checked |
| Modal, Vercel Sandbox, E2B, Daytona, Fly Sprites, WebContainers | Modal sandbox CPU: $0.00003942 per physical core per second | Various | A second vendor each | Unchecked, but for Modal's price (corrected) |

Sources: <https://developers.cloudflare.com/dynamic-workers/pricing/>,
<https://developers.cloudflare.com/dynamic-workers/platform/limits/>,
<https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/pricing/>.

**The corrected fact.** Gemini's Modal rate, $0.0000131 per core per second, is the list rate for preemptible
functions; sandboxes are billed at three times list, as Fable said.

**The lanes.** All three stay on Cloudflare, run agent-written code in a Dynamic Worker whose only binding is the
action API, and keep a container for a shell or a build. Fable and Gemini also run a published app as a Dynamic
Worker; Grok publishes it as a Workers for Platforms script.

**Concluded:** agent-written code runs in a Dynamic Worker with no network and no database
binding. **Decided** by Benjamin on 2026-12-09:
[a published app runs the same way](../decisions/2026-12-09-a-published-app-runs-in-a-dynamic-worker.md), as a
Dynamic Worker for each app and version.

## 5. Git

| Option | Status, price | Gives | Lacks | Checked |
| --- | --- | --- | --- | --- |
| Cloudflare Artifacts | Open beta since 2026-10-01, Workers Paid. 10,000 operations a month, then $0.15 per 1,000; billed since 2026-11-19 | Each repository is a DO with files in its SQLite. A push to a non-production branch creates or updates a Workers Preview | A beta. 1 GB a repository | Checked |
| `@alchemy.run/git` | 2.0.0-beta.88 | A git server on DOs and R2 that we own | Issues, reviews, checks, previews | Said by Fable and Gemini, unchecked |
| A repository per app on GitHub | Not researched | Review and CI | A second vendor; rate limits on agent writes | Said by Fable and Grok, unchecked |

Other builders, all checked: v0 makes a working branch per chat with its own preview, publishes through a pull
request, and treats a connected GitHub repository as the source of truth. Retool and Superblocks change apps
through pull requests. A Lovable revert restores code only.

Sources: <https://developers.cloudflare.com/artifacts/platform/limits/>, <https://v0.app/docs/github>,
<https://docs.lovable.dev/features/projects/history>.

**The lanes.** All three: one repository per app, a preview per branch, and records never rewound by a code
revert. Fable and Gemini keep it in Artifacts, Grok on GitHub.

**Concluded:** an app is one repository with a preview per branch; data history is kept apart from code
history. **Decided** by Benjamin on 2026-12-09: the repository is kept in
[Cloudflare Artifacts](../decisions/2026-12-09-an-apps-history-is-kept-in-cloudflare-artifacts.md), with GitHub as
a mirror for export.

## 6. One kit, two renderers

| Option | Version, status | Gives | Lacks | Checked |
| --- | --- | --- | --- | --- |
| `effect/ui` | effect 4.2.1; every public module `@stability experimental`, the `testing` module included | The renderer talks only to a public `Host`. Logic written once with `.logic(...)` on `Component.define(...)` is finished per host by `Html.component` or `OpenTui.component` | A React host. The kit is bound to HTML: `Dialog` imports `html/Html.ts` and its parts are typed to `div`. May break in patch releases | Checked |
| DTCG tokens | Format 2025.10, called stable; not a W3C recommendation | A token file format | | Checked |
| A2UI | v1.0 is `current`; home is `a2ui-project/a2ui` | A screen document with a widget catalogue. Renderers for React, Lit, Angular, Flutter and SwiftUI accept v1.0 | An Effect binding (unchecked) | Checked |
| json-render | `@json-render/core` 0.24.0 (unchecked) | One catalogue across React, Vue, Svelte, Solid and React Native | An Effect binding (unchecked) | Checked |

Sources: <https://github.com/Effect-TS/effect/blob/5a7df87056d26cb7721133704e89a037cb3dd60f/packages/effect/src/ui/Renderer.ts>,
<https://www.designtokens.org/tr/2025.10/format/>, <https://a2ui.org/concepts/sdks/>.

**The corrected fact.** Grok said A2UI's page lists "stable v1.0" React, Lit and Angular renderers. The page never
says "stable"; the column is the protocol versions a renderer accepts.

**The lanes.** All three: `effect/ui` is not the screen document; the description holds token names, words,
states and accessibility; each renderer implements each widget itself. Fable builds both renderers now. Gemini
and Grok build a catalogue document drawn by React and defer the second.

**Concluded:** the [decision](../decisions/2026-12-08-one-kit-two-renderers.md) can be met. What is shared is
logic and description, never markup, because the `effect/ui` kit emits HTML parts of its own. **Decided** by Benjamin on
2026-12-09: [the description and the React renderer first](../decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md),
the `effect/ui` renderer once its modules are no longer experimental.

## 7. How others built the whole

| Product | The contract | Versions | What went wrong | Checked |
| --- | --- | --- | --- | --- |
| Palantir Foundry | An action is one transaction that changes one or more objects. The Ontology SDK is generated from the subset of the ontology an app needs | Global Branching runs actions on a branch without writing to main | Nothing published | Checked |
| Replit | The app's database (unchecked) | Checkpoints as commits (unchecked) | Separate development and production databases came on 2025-07-21 | Checked |
| Lovable | A Supabase schema (unchecked) | A revert restores code only | CVE-2025-48757, row-level security, disputed by the supplier | Checked |

**The lanes.** All three pick Foundry's shape: a small model as the contract, actions as the only write path for
people and agents, a generated client scoped to the app, and no database credentials in an app or an agent.

**Concluded:** actions are the only write path, as section 4 also found.

## A sketch

This is a sketch. It follows the six decisions of 2026-12-09; the one "or" left is the deferred question below.

A Worker at the edge authenticates a request and sends it to the core or to a customer's app. The core is the
domain model: its actions are the only way a person, an agent or an app changes a record. Records live in D1, or
in one DO per instance with D1 as a read model. Platform sagas are Effect workflows on Alchemy's DO engine. A rate
limit is `HttpMiddleware.rateLimit` over a store we write on a DO. A customer's workflow is data in the app's
repository, a Schema transition table, checked on save and stepped by the same engine. Code an agent wrote runs in
a Dynamic Worker with no network and one binding, the action API. A published app runs the same way. A build that
needs a shell runs in a container. Each app is one repository in Artifacts: a branch is a draft with a preview, a
merge publishes, and a revert never touches records. Screens come from one description, drawn
by React first and by `effect/ui` once its modules are no longer experimental.

## Open questions for Benjamin

Eight questions came out of the lanes. Benjamin answered seven by dialog on 2026-12-09, each linked in its section
above: the first actor, the saga engine, where a customer's workflow runs, its form, where a published app runs,
where an app's history is kept, and when the second renderer is built. None is open. One is deferred.

**Deferred: what is the system of record?** D1 with DOs for coordination (Fable), or one DO per instance with D1 as
a projection (Gemini and Grok). Where records live is domain design, and the domain
[waits for the brief](../decisions/2026-12-08-runtime-research-now-and-the-domain-after-the-brief.md) of the map.

## What was not checked

No sceptic read these, and a later decision might rest on them:

- The `AddressLimit` wrapper of this repository, and whether `HttpMiddleware.rateLimit` could replace it.
- Whether Alchemy's DO engine lowers the in-memory sleep threshold upstream; the local checkout does not.
- `ClusterWorkflowEngine.layer`, `ClusterCron`, `BrowserHost.defineElement`, `Entity.client` and Alchemy's
  `NativeEngine`: named by lanes, read by no sceptic.
- That classic cluster programs need Node.
- DO prices: rows written, requests, duration, and that each `setAlarm()` is a row written.
- `@alchemy.run/git` and `@alchemy.run/effect-cluster` in full; GitHub as a store was not researched by any lane.
- The API and quality of both `effect-machine` libraries; whether any tool checks a Schema transition table.
- Every sandbox vendor other than Cloudflare, except Modal's CPU rate.
- Whether each of the 58 `effect/ui` kit modules is a port of a Base UI component; the method is confirmed.
- `@cloudflare/dynamic-workflows` beyond its version (0.1.1, two releases, both of 2026-04-30).
