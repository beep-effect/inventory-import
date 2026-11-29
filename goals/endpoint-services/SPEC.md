---
type: Goal
title: Endpoint services
description: "Rounds eight and nine of the shape rules, carried out: every API endpoint group names each endpoint as a const and returns them in shorthand, the system group joins them, a helper that builds a service's members names them as SH-1's layers do, and service-shape:check reads both, with no change to what the API does."
status: done
from: explorations/ideal-architecture
---

# Endpoint services

On 2026-11-29 Benjamin pointed at `packages/access/host/src/Access.http.ts`: SH-1 (shape-rules R1) had left the
endpoint groups out. [Round eight](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-eight-endpoints-and-split-twins.md)
made each group a service. The Effect profile's `lazyEffect` and `leakingRequirements` diagnostics refused that, and
[round nine](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-nine-endpoint-groups-name-their-members.md)
replaced it: a group names its endpoints, with no service and no shape of its own. [SH-1](../../docs/standards/shapes.md)
states both rounds. The goal keeps the name it was opened under. The steps are in [PLAN.md](PLAN.md).

## Objective

- The six endpoint groups (`identityEndpoints`, `peopleEndpoints` and `activityEndpoints` in the access host;
  `itemsEndpoints`, `importsEndpoints` and `assistantEndpoints` in the catalog domain) name each endpoint as a
  `const` and end `return { … }` in shorthand.
- The two system endpoints are a `systemEndpoints` value of the same form in `App.handlers.ts`. `activityCount`
  stays a single function value.
- Each helper that returns `XShape` or a `Pick` of it names its members as `const m: XShape["m"]` and ends
  `return { m, … }`: the three `ImportStoreMemory` helpers, the off-model `OpenRouter` (`offService`), and the
  stand-ins of `InfraSetup.test.ts` and `Mutants.test.ts`.
- `service-shape:check` reads both kinds and refuses a member written inline. It has no ledger and no new exception.

## Non-goals

- No change to what an endpoint does, answers or refuses, or to the contract.
- No other service's shape, and no other shape rule.
- No `Effect.gen` that is not an endpoint group (a test's fixture) is read.

## Constraints

- One pull request, holding the code and the widened law (Benjamin, 2026-11-29, below), so the law starts with
  nothing to refuse.
- No diagnostic of the Effect profile is silenced (round nine).

## Answered, Benjamin's

On 2026-11-29, after round eight, Benjamin chose each of these, and the agent recommended the same each time:

- The work is this goal. `shape-rules` stays done.
- It lands as one pull request: the decisions, the standards, the code and the widened law, with no ledger.
- This session builds it now.

## Acceptance

- [x] Each endpoint group and the system group name each endpoint, and `App.handlers.ts` hands each to `handleAll`.
- [x] The helpers name their members. What each builds is unchanged.
- [x] `service-shape:check` refuses an inline member of a helper or an endpoint group, and a test proves it.
- [x] `bun run check` passes (135 of 135 tasks, 2026-11-29).
- [x] Seen on screen (dev server on :5174, fresh local database): signed in as Dana Whitfield, Admin; People reads
  "Example Works (test) · 3 people"; "Use items_messy.csv" opened Review with Needs a decision 24, Cannot import 21,
  Ready 155 (All 200); "Import 155 items" reached Result with Imported 155, Not imported 45, Already there 0, All 200,
  each left-out row naming its column and value; Items reads "155 items", page 1 of 8.

## Decisions

- [Round eight](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-eight-endpoints-and-split-twins.md)
- [Round nine](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-nine-endpoint-groups-name-their-members.md)
- [SH-1](../../docs/standards/shapes.md)
