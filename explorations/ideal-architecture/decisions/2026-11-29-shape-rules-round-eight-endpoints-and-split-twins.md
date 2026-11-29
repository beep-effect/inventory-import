---
type: Decision
title: "Shape rules, round eight: endpoint groups are services, and a helper that builds members follows SH-1"
date: 2026-11-29
state: answered
reversal: "Turn each endpoint service back into an Effect.gen value handed to handleAll, drop ActivityCounter and SystemEndpoints, take the helper clause out of SH-1 and out of service-shape:check."
---

Question: SH-1 (shape-rules R1) covered every layer that builds a `Context.Service`, and `service-shape:check` reads
only those. Two places build a group of members another way, so nothing read them:

- **Endpoint groups.** Six `Effect.gen` values return an object literal with `Effect.fn` members written inline, which
  `apps/inventory/src/server/App.handlers.ts` hands to `handlers.handleAll(…)`. They are `identityEndpoints` (3),
  `peopleEndpoints` (4) and `activityEndpoints` (1) in `packages/access/host/src/Access.http.ts`, and
  `itemsEndpoints` (4), `importsEndpoints` (6 or more) and `assistantEndpoints` (1) in `packages/catalog/domain`.
  Two more are related: `activityCount`, a single function resolved once for the system status, and the two system
  endpoints written inline in `App.handlers.ts`.
- **Twin parts built by helpers.** `memoryUploads`, `memoryDrafts` and `memoryConfirms`
  (`packages/catalog/domain/src/internal/`) each return a `Pick<ImportStoreShape, …>` object literal with inline
  `Effect.fn` members. `ImportStoreMemory` rebinds each member (`const listPast: ImportStoreShape["listPast"] =
  confirms.listPast`), which passes the law, but the code for a member is not written under its name.

Answer: I chose each; the agent recommended the same each time.

- **An endpoint group is a service.** Each group becomes `class XEndpoints extends Context.Service<XEndpoints,
  XEndpointsShape>()("…")`, built by a `Layer.effect` in the package that holds it today (the access host, the
  catalog domain). The layer names each endpoint `const add: PeopleEndpointsShape["add"] = Effect.fn("people.add")(…)`
  and ends `return PeopleEndpoints.of({ list, add, … })`. `App.handlers.ts` yields the service and hands it to
  `handleAll`, and `App.layer.ts` provides the layers. The ports are still resolved once, when the layer is built. The
  existing `service-shape:check` reads them with no new detection. Rejected: a shape with no service
  (`return { … } satisfies XShape`), which needs a second form in the law for something that is a service in all but
  name; and naming the six as exceptions, which leaves each group's contract unreadable in one place.
- **The shape is written by hand.** Each `XEndpointsShape` member has a doc comment and a written type, for example
  `readonly add: (request: { readonly payload: AddPerson }) => Effect.Effect<AddPersonOutcome, Forbidden,
  CurrentActor>`. Drift from the contract still fails the type-check in `App.handlers.ts`, because `handleAll` checks
  each handler against the app's group. Rejected: a type derived from the contract group, since the app's group (its
  prefix and middleware) is not the package's (as `Access.http.ts` notes), and a derived type has no doc comment per
  member.
- **System and the activity count join.** The two system endpoints become a `SystemEndpoints` service in
  `apps/inventory/src/server`, built like the others. `activityCount` becomes a one-member service,
  `ActivityCounter` with `count`, in the access host. Round seven rejected one-member services for `Collector`
  because every reader would change; `activityCount` has one reader, the system status. Rejected: keeping
  `activityCount` as a function value under a named exception; leaving both as they are.
- **A helper that builds members follows SH-1.** A function whose return type is `XShape` or a `Pick` of it writes
  each member as `const m: XShape["m"] = …` and ends `return { m, … }` with shorthand properties only, as a layer
  does. The layer that uses it keeps its rebinding. `service-shape:check` reads such a function too. The split stays,
  because `ImportStoreMemory` in one layer would run to about a thousand lines. Rejected: writing every member inline
  in the layer; leaving the helpers as they are.

Reverse: see `reversal` above. Code already written as a service keeps working as a value handed to `handleAll`.

Superseded in part, the same day: [round nine](2026-11-29-shape-rules-round-nine-endpoint-groups-name-their-members.md)
replaces the first three answers, because the services failed the Effect profile's `lazyEffect` and
`leakingRequirements` diagnostics. The fourth answer, the member-building helpers, stands.
