---
type: Goal
title: Endpoint services
description: "Round eight of the shape rules, carried out: each API group's endpoints become a Context.Service in SH-1's form (a hand-written shape, each endpoint named in its layer), the system endpoints and the activity count join them, a helper that builds a service's members follows SH-1 too, and service-shape:check reads both, with no change to what the API does."
status: active
from: explorations/ideal-architecture
---

# Endpoint services

Benjamin pointed at `packages/access/host/src/Access.http.ts` on 2026-11-29: the endpoint groups were left out of SH-1
(shape-rules R1). Round eight
([decision](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-eight-endpoints-and-split-twins.md))
settles what they become; [SH-1](../../docs/standards/shapes.md) states it. The steps are in [PLAN.md](PLAN.md).

## Objective

- The six endpoint groups (`identity`, `people`, `activity` in the access host; `items`, `imports`, `assistant` in the
  catalog domain) are each a `Context.Service<XEndpoints, XEndpointsShape>`. Each has a hand-written shape with a doc
  comment per endpoint and a `Layer.effect` that names each endpoint as a `const` and ends `return XEndpoints.of({ … })`.
- The two system endpoints are a `SystemEndpoints` service in `apps/inventory/src/server`. `activityCount` is an
  `ActivityCounter` service with one member, `count`, in the access host.
- `App.handlers.ts` yields each service and hands it to `handlers.handleAll(…)`. `App.layer.ts` provides the layers.
- `memoryUploads`, `memoryDrafts` and `memoryConfirms` name each member as `const m: ImportStoreShape["m"]` and end
  `return { m, … }` in shorthand.
- `service-shape:check` also reads a function whose return type is `XShape` or a `Pick` of it, and refuses one that
  does not name its members. It has no ledger and no new exception.

## Non-goals

- No change to what an endpoint does, answers or refuses, or to the contract.
- No change to how the ports are resolved: once, when the group's layer is built.
- No other service's shape. No other rule of the shape rules.

## Constraints

- One pull request, holding the code and the widened law (Benjamin, 2026-11-29, below), so the law starts with
  nothing to refuse.
- The file kinds stay: a domain's `.handler.ts` declares "what a group of endpoints does" and a host's `.http.ts`
  declares "the context's endpoints, served" (`Kinds.schema.ts`), so the services stay in the files that hold them.

## Answered, Benjamin's

2026-11-29, after round eight. "I chose; the agent recommended the same", each time:

- The work is this goal. `shape-rules` stays done.
- It lands as one pull request: the decision, the standards, the code and the widened law, with no ledger.
- This session builds it now.

## Acceptance

- [ ] Each of the eight is a service in SH-1's form, and `App.handlers.ts` hands each to `handleAll`.
- [ ] The three helpers name their members. `ImportStoreMemory` is unchanged in what it builds.
- [ ] `service-shape:check` refuses a member-building helper with an inline member, and a test proves it.
- [ ] `bun run check` passes.
- [ ] Seen on screen: signed in, People lists the organization, and the messy sample imports to the Result step.

## Decisions

- [Round eight](../../explorations/ideal-architecture/decisions/2026-11-29-shape-rules-round-eight-endpoints-and-split-twins.md)
- [SH-1](../../docs/standards/shapes.md)
