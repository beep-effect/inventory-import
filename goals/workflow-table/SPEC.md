---
type: Goal
title: "workflow-table"
description: "A customer's workflow as data: a schema transition table that names only guards and actions from a catalogue, checked when it is saved, stepped by one fixed reducer, and run as an Effect workflow on the saga engine the model Worker already runs."
status: active
from: explorations/builder-runtime
---

# `workflow-table`

Seeded on 2026-12-09 from the [brief](../../explorations/builder-runtime/BRIEF.md), which Benjamin confirmed matches
([decision](../../explorations/builder-runtime/decisions/2026-12-09-the-brief-matches-and-the-goal-workflow-table-is-seeded.md)).
It is the first of the brief's four goals and is **not begun**: new goals enter one in, one out
([decision](../../explorations/ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)),
so it starts only when an active goal has closed. The research is
[report 01](../../explorations/builder-runtime/research/01-the-runtime-lane-by-lane-and-checked.md).
[PLAN.md](PLAN.md) has the steps.

## Objective

1. A workflow a customer defines is data in an Effect Schema: states, transitions, and on each transition the names
   of guards and actions from a catalogue. It holds no code
   ([decision](../../explorations/builder-runtime/decisions/2026-12-09-a-customers-workflow-is-a-schema-transition-table.md)).
2. A definition is checked when it is saved, and a refused save says why as data a screen can show: an unreachable
   state, an unknown guard or action, no ending state, two transitions on one state and event.
3. One pure reducer steps every workflow: a snapshot and an event give an outcome (moved, refused with its reason,
   or finished).
4. A running workflow finishes on the version of the definition it started on; a save never changes it mid-run
   ([decision](../../explorations/builder-runtime/decisions/2026-12-09-a-running-workflow-finishes-on-the-version-it-started-on.md)).
5. The runner is an Effect workflow on the engine that runs the platform's sagas, each catalogue action an activity
   ([decision](../../explorations/builder-runtime/decisions/2026-12-09-a-customers-workflow-runs-on-the-saga-engine.md)).
6. The platform's sagas gain retry schedules on that engine, and what is durable below the engine's in-memory
   threshold is written down, with the threshold lowered here or proposed upstream
   ([decision](../../explorations/builder-runtime/decisions/2026-12-09-sagas-stay-on-alchemys-engine.md)).

## Non-goals

- Hierarchy, parallel states and delays in the table: added when a workflow needs them.
- Any record, object type or domain action, and any choice of a system of record: they wait for another packet's
  brief. The goal uses a test catalogue.
- A screen for editing a workflow.
- Storing definitions in an app's repository: that is the goal `app-history`.
- XState, Cloudflare Workflows, `effect/cluster`, the Effect Cloudflare workflow engine.
- A change to the platform's own records: their states stay tagged unions in code.

## Constraints

- **Design order.** Schema first, then the `Context.Service` contract, then the implementation (`CLAUDE.md`). The
  schemas follow `docs/standards/schema-first.md`; every Effect import follows `docs/standards/effect-imports.md`.
- **A new package is made by the command**, `bun run beep create-package <name> --family <family>`, never by copying
  a sibling (`docs/standards/new-packages.md`). Its name and family are chosen at step 1 and recorded there.
- **No code in a workflow.** A transition names catalogue entries only; the reducer is fixed.
- **Pure first.** `checkDefinition` and `step` are pure functions with property tests before any service exists.
- **The engine is not changed without a reading of it.** Step 0 reads the vendored Alchemy build before a retry or
  an activity rests on it. A patch to the vendored build waits for `goals/alchemy-off-the-pin`.
- **Where checks run.** On a linked worker or hosted CI, never by default on the operator's workstation.

## Acceptance

- [ ] The schemas `WorkflowDefinition`, `WorkflowState`, `Transition`, `CatalogName`, `WorkflowEvent`,
      `DefinitionProblem`, `WorkflowSnapshot` and `StepOutcome` exist in the new package, and its tests decode a
      valid definition and refuse an invalid one; `bun run check` passes on CI.
- [ ] `checkDefinition` returns each of the four problems of objective 2 for a definition built to have it, and
      none for a valid one, in the package's tests.
- [ ] A property test holds over generated definitions and event sequences: `step` never leaves a snapshot in a
      state its definition does not hold, and a finished workflow refuses every further event.
- [ ] The first vertical slice passes in memory: a two-state workflow on a test catalogue is saved, a second is
      refused for an unknown action, and the first is stepped to its end through `WorkflowRunner`'s in-memory
      adapter.
- [ ] A definition saved as version 2 while a version 1 workflow runs leaves that workflow on version 1 to its
      end, in a test.
- [ ] On the engine's test layer, a workflow whose action fails once and succeeds on resume runs that action's
      effect once: the activity's result is journaled, not run twice. The test names what it found if not.
- [ ] A history file states what the vendored Alchemy build does with `DurableClock.InMemoryThreshold`, read from
      its source, and which retries of the platform's sagas are durable after this goal.
- [ ] The broken variants are seen to fail: a reducer that ignores a guard, and a check that skips reachability,
      each fail a named test.
- [ ] Every pull request of the goal names `goals/workflow-table` and is merged through
      `bun run beep pr merge <n> --wait --head <sha>`.
- [ ] `bun run beep goals done workflow-table` prints `goals/workflow-table: complete`.

## Decisions

All in [explorations/builder-runtime/decisions/](../../explorations/builder-runtime/decisions/), answered by Benjamin
on 2026-12-08 and 2026-12-09 (`bun run beep docs packet goals/workflow-table` lists them). The ones this goal
builds on:

- [A customer's workflow is a schema transition table](../../explorations/builder-runtime/decisions/2026-12-09-a-customers-workflow-is-a-schema-transition-table.md)
- [A customer's workflow runs on the saga engine](../../explorations/builder-runtime/decisions/2026-12-09-a-customers-workflow-runs-on-the-saga-engine.md)
- [Sagas stay on Alchemy's engine](../../explorations/builder-runtime/decisions/2026-12-09-sagas-stay-on-alchemys-engine.md)
- [A running workflow finishes on the version it started on](../../explorations/builder-runtime/decisions/2026-12-09-a-running-workflow-finishes-on-the-version-it-started-on.md)
- [Actors stay the domain host's objects, and no cluster yet](../../explorations/builder-runtime/decisions/2026-12-09-actors-stay-the-domain-hosts-objects-and-no-cluster-yet.md)
- [The brief matches](../../explorations/builder-runtime/decisions/2026-12-09-the-brief-matches-and-the-goal-workflow-table-is-seeded.md)
