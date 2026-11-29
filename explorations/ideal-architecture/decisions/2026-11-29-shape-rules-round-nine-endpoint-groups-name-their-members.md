---
type: Decision
title: "Shape rules, round nine: an endpoint group names each endpoint, with no service and no shape of its own"
date: 2026-11-29
state: answered
reversal: "Take the endpoint-group clause out of SH-1 and out of service-shape:check; the groups' named consts can stay."
---

Question: round eight made each API endpoint group a `Context.Service` with a shape written by hand. Built, it fails
two diagnostics of the Effect language service that `tsconfig.base.json` sets to `error`:

- `lazyEffect`, in 21 places: a member such as `readonly list: () => Effect.Effect<…>` is a zero-argument function
  returning an Effect. The diagnostic fires on the interface too, so a shape with no service fails the same way.
- `leakingRequirements`, for the people, imports and items groups: every member requires `CurrentActor`, which the
  identity middleware gives per request, so no layer can supply it.

Nothing in `packages/` or `apps/` silences either diagnostic, and the scratchpad's check refuses the comments that
would. Each group's contract is already written once, in its HttpApi contract, and `handleAll` holds the code to it,
so a shape interface would write it a second time.

Answer: I chose against round eight's first three answers; the agent recommended the same.

- An endpoint group stays an `Effect.gen` value that the app hands to `handlers.handleAll(…)`. It names each
  endpoint as its own `const` (`const list = Effect.fn("items.list")(…)`) and ends `return { list, page, … }` with
  shorthand properties only. The contract is the HttpApi contract. There is no `XEndpointsShape` and no service.
- The system group in `App.handlers.ts` becomes a `systemEndpoints` value of the same form, handed to `handleAll`
  as the others are.
- `activityCount` stays a single function value. It is not a group.
- `service-shape:check` reads the object a `const …Endpoints = Effect.gen(…)` returns and every object handed to
  `handleAll`, and refuses an `Effect.fn` or `Effect.fnUntraced` written inline in either. An `Effect.gen` that is not
  an endpoint group (a test's fixture) is not read: the rule is about endpoint groups.

Round eight's fourth answer stands: a helper that builds some of a service's members (its return type is `XShape` or a
`Pick` of it) names each member as `const m: XShape["m"]` and ends `return { m, … }`.

Rejected: keeping the services and marking each `@effect-leakable-service`, with zero-parameter endpoints taking the
request `handleAll` passes (the first suppressions in the packages, 40 test calls given a stub request, and the
contract written twice); keeping the services and turning both diagnostics off per file with `@effect-diagnostics`
(a file-wide hole in the Effect profile).

Reverse: see `reversal` above.
