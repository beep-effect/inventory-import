---
type: Brief
title: Brief
description: "Four goals, in order, for the runtime under an app builder: a customer's workflow as a checked schema transition table stepped by one fixed reducer on the saga engine the model Worker already runs; an app's history in Cloudflare Artifacts; a published app in a Dynamic Worker per app and version; and one kit description drawn by React first. The domain waits for another packet's brief."
---

# Brief

Written from the decisions in [decisions/](decisions/) and from [report 01](research/01-the-runtime-lane-by-lane-and-checked.md).
Each rule below cites the decision that holds it. Benjamin said on 2026-12-09 that this brief matches
([decision](decisions/2026-12-09-the-brief-matches-and-the-goal-workflow-table-is-seeded.md)).

## Problem

A product in which people build their own apps over their own data must run five things the repository does not
run today: a workflow a customer defines and edits, a place where an app's history is kept, a sandbox for code an
agent wrote or an app a customer published, actors that hold one thing's state, and a screen kit that can be drawn
by more than one renderer. These are runtime questions; they can be answered before anyone knows which records the
product holds ([decision](decisions/2026-12-08-runtime-research-now-and-the-domain-after-the-brief.md)).

What the repository has, read in the code on 2026-12-09:

- **A saga engine.** The model Worker (`apps/model/src/ModelWorker.main.ts`) loads its runtime on the first event;
  `apps/model/src/ModelRuntime.host.ts` builds every model on `DomainCloudflare.layerDurableObjects`, so the catalog's
  two sagas (`packages/catalog/domain/src/Item/CreateItems.saga.ts`, `TakeBackItems.saga.ts`) and the two policies
  that start them (`WriteOnConfirm.policy.ts`, `TakeBackItemsOnTakenBack.policy.ts`) run on Alchemy's Durable Object
  engine. `@alchemy.run/domain` is 2.0.0-beta.88, installed from a pinned copy in `vendor/alchemy/`; effect is 4.2.1.
- **State machines as code.** An import's life is a tagged union with its rules
  (`packages/catalog/domain/src/Import/Import.state.ts`), proved with the domain library's `Prove`
  (`packages/catalog/domain/test/proving.ts`). Nothing a customer could edit.
- **A coarse rate limit** on Cloudflare's binding, 30 in 60 seconds an address
  (`apps/inventory/src/server/AddressLimit.service.ts`).
- **One screen kit on React**, `@inventory/ui` (`packages/foundation/ui-system/ui`), with its words set per context
  (`packages/review/src/Region/ReviewWords.data.ts`, `packages/catalog/web/src/Import/ImportWords.data.ts`), and two
  apps drawn directly on `effect/ui` (`apps/taxonomy`, `apps/docs`).
- **No sandbox, no store for an app's history, no customer-defined workflow.**

What is unknown or unsafe, from facts report 01 marks as checked:

- `Activity.retry` suspends a workflow durably only for a delay above `DurableClock.InMemoryThreshold`, 60 seconds by
  default; a shorter delay is slept in memory. No saga uses `Activity.retry` today (read in the code): the only
  retries are the two policies' own schedules on starting a saga, 200 milliseconds, doubling, three times, before
  the platform's redelivery. So the first durable retry a saga gains meets the threshold. Whether the vendored
  Alchemy build lowers it: unchecked (the report read a local checkout, which does not).
- The classic `effect/cluster` cannot run on Workers, and its Cloudflare adapter is experimental, with no verified
  live deployment and five `Sharding` methods that die.
- `HttpMiddleware.rateLimit` ships a memory store and a Redis store only.
- Every service the decisions chose is a beta: Artifacts (open beta since 2026-10-01), Dynamic Workers (open beta
  since 2026-03-24), the domain library itself, and every public module of `effect/ui`.

## Appetite

Four goals, each able to stop without the next. The first, `workflow-table`, is about six pull requests of about
half a day each; one that runs past a day is reported and the rest of the goal waits. Its first three pull requests
are worth having alone: a customer's workflow as data, checked on save and stepped by a pure reducer, proved in
memory with no service added. `app-history` and `app-sandbox` are about four pull requests each; `kit-description`
about five. These are appetites, not measurements.

Running cost, from report 01's checked prices: Artifacts includes 10,000 operations a month, then $0.15 for each
1,000; Dynamic Workers include 1,000 unique Workers a month, then $0.002 for each Worker a day. Both need Workers
Paid; whether the account is on it is unchecked. The first goal adds no service and no cost.

## Sketch

The runtime as the decisions settle it, in the repository's design order: schema first, then the
`Context.Service` contract, then the implementation.

```text
request ─▶ edge Worker ─▶ core: the domain model, whose actions are the only write path
                              │
                              ├─▶ platform sagas ─┐
                              │                   ├─▶ Alchemy's Durable Object engine (one engine)
                              ├─▶ customer workflow: schema table ─▶ one reducer ─┘
                              │
                              └─▶ published app: Dynamic Worker per app and version,
                                   no network, one binding (the action API)
app history: one Artifacts repository per app (branch = draft with preview; GitHub mirror for export)
screens: one description ─▶ React renderer now; effect/ui renderer when stable
```

**A customer's workflow is a schema transition table.** States and transitions are data in an Effect Schema. A
transition names only guards and actions from a catalogue; one fixed reducer runs every workflow; a workflow is
checked when it is saved. Hierarchy, parallel states and delays are added when a workflow needs them
([decision](decisions/2026-12-09-a-customers-workflow-is-a-schema-transition-table.md)). The platform's own records
stay tagged unions in code, as `Import.state.ts` is.

**It runs on the saga engine.** The reducer steps a workflow as an Effect workflow on the engine that runs the
platform's sagas: one engine to run, test and observe
([decision](decisions/2026-12-09-a-customers-workflow-runs-on-the-saga-engine.md)). **That engine stays Alchemy's**;
retry schedules are added to the sagas there, and a short retry is not durable until the threshold is lowered,
upstream or by us ([decision](decisions/2026-12-09-sagas-stay-on-alchemys-engine.md)).

**An app's history is one Artifacts repository.** A branch is a draft with its own preview, a merge publishes, and a
code revert never rewinds records. GitHub is a mirror a customer may export to
([decision](decisions/2026-12-09-an-apps-history-is-kept-in-cloudflare-artifacts.md)).

**A published app is a Dynamic Worker,** loaded by app and version when a request arrives, with the same limits and
the one binding that code an agent wrote gets: one mechanism for both
([decision](decisions/2026-12-09-a-published-app-runs-in-a-dynamic-worker.md)).

**Actors stay the domain host's objects:** one Durable Object for each model instance; no `effect/cluster` until its
Cloudflare adapter has a verified deployment
([decision](decisions/2026-12-09-actors-stay-the-domain-hosts-objects-and-no-cluster-yet.md)).

**One kit, described once.** Tokens, words, states and accessibility are one description, drawn by React first and
by `effect/ui` once its modules are no longer experimental; what is shared is logic and description, never markup
([one kit](decisions/2026-12-08-one-kit-two-renderers.md),
[order](decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)).

The schemas the first goal defines, one line each:

- `WorkflowDefinition`: a workflow's id, version, states, initial state and transitions.
- `WorkflowState`: a state's name and whether it ends the workflow.
- `Transition`: from a state, on an event, under named guards, doing named actions, to a state.
- `CatalogName`: the name of a guard or an action, valid only when the catalogue holds it.
- `WorkflowEvent`: an event's name and its payload, decoded by the schema the catalogue gives it.
- `DefinitionProblem`: a tagged union of what a save refuses (an unreachable state, an unknown guard or action, no
  ending state, two transitions on one state and event), data the saving screen shows.
- `WorkflowSnapshot`: one running workflow: its definition and version, its current state and the steps taken.
- `StepOutcome`: a tagged union: moved, refused with its reason, or finished.

The contracts, one line each:

- `WorkflowCatalog`: the guards and actions a workflow may name, each with its payload schema, and running them.
- `WorkflowDefinitions`: save a definition only after it is checked, and read one by id and version.
- `WorkflowRunner`: start a workflow, send it an event, read its snapshot; the implementation is an Effect workflow
  on the engine.

Two pure functions sit under them: `checkDefinition` (a definition to its problems) and `step` (a snapshot and an
event to an outcome), the reducer.

## What waits

Everything that is domain design is out of this brief and waits for another packet's brief: the system of record (D1,
or a Durable Object for each instance with D1 as a projection), the object types, the warehouse and resource-planning
domain, provenance, the agent inside the product
([decision](decisions/2026-12-08-the-agent-slice-is-an-agent-inside-the-product.md)) and the integrations. No goal
here designs any of it. Where a runtime part needs a domain answer, such as which actions the action API offers or
which actions a workflow's catalogue holds, it uses a test catalogue and one read-only action, and says so.

## Rabbit holes

- **The retry threshold.** A retry under a minute would be slept in memory on Alchemy's engine as it is set up
  today, so an isolate that dies mid-retry loses it. Lowering it ourselves means a patch carried on the vendored Alchemy, which stays now that
  `goals/alchemy-off-the-pin` is dropped; proposing it upstream means waiting. The
  goal's step reads the vendored build first.
- **`effect/cluster` on Workers.** The classic cluster locks shards through PostgreSQL or MySQL and runs a fleet of
  runners. The adapter keeps an entity alive by re-arming its alarm every 30 seconds by default, and may break in
  patch releases. Not touched.
- **`HttpMiddleware.rateLimit`** needs a `RateLimiterStore`; only memory and Redis stores ship. A store on a Durable
  Object is ours to write. Whether it could replace `AddressLimit` is unchecked.
- **XState 6** is a beta (6.0.0-beta.12); its JSON cannot yet hold every part of a machine. The table borrows no
  part of it.
- **One alarm a Durable Object.** Two timers on one record would share it; this is why a workflow is stepped on the
  engine, not from its object's alarm.
- **Checking a table.** Walking the graph on save is said by one lane, unchecked; no tool known to the report
  checks a Schema transition table. `checkDefinition` is ours, with its own tests.
- **A definition changed under a running workflow.** A snapshot carries its definition's version so that a save
  never changes a workflow mid-run. A running workflow finishes on the version it started on, and nothing is
  migrated ([decision](decisions/2026-12-09-a-running-workflow-finishes-on-the-version-it-started-on.md)).
- **An action replayed.** Each catalogue action runs as an activity on the engine; that an activity's result is
  journaled and not run twice on resume is how Effect's workflows are designed, and is unchecked on Alchemy's engine
  as vendored. The first slice tests it.
- **Dynamic Workers' caps.** At most 4 distinct Dynamic Workers in flight for one Worker request and 10 for one
  Durable Object; no operating system; `globalOutbound: null` cuts the network, and `cpuMs` and `subRequests` can be
  lowered per call. A unique Worker is billed by the day, and each app version loaded is a distinct Worker
  (inferred from "per app and version", unchecked).
- **Artifacts' limits.** 1 GB a repository; a beta; one vendor. A repository is plain git, so history can leave.
- **The kit is moving.** `goals/ui-sdk-migration` rewrites every component of `@inventory/ui` in one pull request. A
  description written against today's components would be rewritten with them.

## No-gos

- No `effect/cluster` and no Effect Cloudflare adapter.
- No XState, no Cloudflare Workflows, no Dynamic Workflows, no Workers for Platforms, and no sandbox from a second
  vendor.
- No code in a workflow: a transition names catalogue entries only.
- No database credentials in an app or in agent-written code; its only way to write is the action API.
- No record, object type or domain action designed here, and no system of record chosen.
- No change to the platform's own records: their states stay tagged unions in code.
- No `effect/ui` renderer yet, and no change to the taxonomy browser or the documentation site.
- GitHub is never the store of an app's history.
- No goal launched by this brief. New goals enter one in, one out
  ([decision](../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)): a goal
  starts only when an active goal has closed. The Map orders them.

## Map

| Goal | Part | Built on |
| --- | --- | --- |
| `workflow-table` | First vertical slice: the schemas above, `checkDefinition` and `step`, with a two-state workflow on a test catalogue, saved, refused for an unknown action, and stepped to its end in memory | NET-NEW package (its name and family chosen at step 1 with `bun run beep create-package`); `Import.state.ts` read for the union style; `@beep/schema` `LiteralKit` |
| | `WorkflowCatalog`, `WorkflowDefinitions`, `WorkflowRunner` contracts and in-memory adapters | NET-NEW; the port style of `packages/catalog/domain/src/Confirm/ConfirmPlanStore.port.ts` |
| | The runner as an Effect workflow on the engine, each action an activity | `CreateItems.saga.ts` (`Domain.Saga`, `Activity.make`); `ModelRuntime.host.ts` (`layerDurableObjects`); `Catalog.model.ts` (the handlers that need `WorkflowEngine`) |
| | Retry schedules on the sagas, and the threshold lowered or proposed upstream | `WriteOnConfirm.policy.ts`, `TakeBackItemsOnTakenBack.policy.ts`; `vendor/alchemy/`; no longer waits for `goals/alchemy-off-the-pin`, which is dropped |
| `app-history` | First slice: create one app's repository, commit a `WorkflowDefinition` to it, read it back at that version | NET-NEW Artifacts binding and an `AppRepository` contract (`AppId`, `AppVersion`, `AppBranch`); the stack in `packages/infra/src/Inventory.stack.ts` |
| | A branch as a draft with its preview; export to a GitHub mirror | NET-NEW; `packages/infra/src/GitHub.stack.ts` as the stack's precedent for GitHub |
| | `WorkflowDefinitions` stored in the app's repository | `workflow-table`'s contract, a second adapter |
| `app-sandbox` | First slice: a Worker loads one app at one version into a Dynamic Worker with no network and one binding that offers one read-only action | NET-NEW loader Worker and `AppLoader` contract (`PublishedApp`, `SandboxLimits`); `ModelWorker.main.ts` as the pattern for an Alchemy `Cloudflare.Worker`; the stack |
| | The same mechanism for code an agent wrote | NET-NEW |
| | The action API's real actions | later, when the domain's brief names them |
| `kit-description` | First slice: one component (the status pill) as one description of tokens, words, states and accessibility, drawn by React, with its words from the existing word sets | `@inventory/ui` (`theme.css`, `Theme.data.ts`, `StatusPill.component.tsx`); `ReviewWords.data.ts`, `ImportWords.data.ts`; NET-NEW `ComponentDescription` schema |
| | Every kit component described | the components as `ui-sdk-migration` leaves them |

Later, when `effect/ui`'s modules are no longer experimental: its renderer, from the same description. Later, when
Effect's Cloudflare adapter has a verified deployment: a named use of `effect/cluster`, by a new decision. Later,
when a workflow needs them: hierarchy, parallel states and delays in the table. Later, when an app needs a shell or a
build: a container. Later, when a limit needs an exact count: `HttpMiddleware.rateLimit` over a store on a Durable
Object.

**Which goal is first.** `workflow-table`: the most rests on it (the repository stores
definitions, the sandbox's actions are its catalogue's), it adds no service, no beta and no cost, and its first three
pull requests are proved in memory. `kit-description` comes last, after `ui-sdk-migration` is done. Two orders of
the middle are defensible. History before sandbox, as listed: an app is loaded by its version, and a version is a
commit. Sandbox before history: Dynamic Workers carry the most unknown limits, and a first slice can load an app
from a string, so the risk is spent early. Benjamin chose the first
([decision](decisions/2026-12-09-the-apps-history-is-built-before-the-sandbox.md)).
