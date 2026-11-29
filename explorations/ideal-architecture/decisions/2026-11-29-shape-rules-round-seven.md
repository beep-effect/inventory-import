---
type: Decision
title: "Shape rules, round seven: apps/inventory's four layers with no members are R1 exceptions"
date: 2026-11-29
state: answered
reversal: "Remove the four entries from serviceShapeExceptions in packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts and settle each layer another way (for Collector, a service with one named member)."
---

Question: how to settle the last four places of `apps/inventory`'s lane (shape-rules step 5). R1 wants a service's
layer to name each member and end `return X.of({ member, … })`. These four layers build a service that is not an
object of members:

- `src/server/SameOrigin.layer.ts`: the `SameOrigin` HTTP middleware, a function.
- `src/server/Telemetry.layer.ts` and its twin in `test/server/RequestTelemetry.test.ts`: `Collector`, a
  `Context.Reference` whose value is an `Option` of an exporter function.
- `test/web/traceContext.test.ts`: a test `HttpClient` built with `HttpClient.make`; rebuilding it with `X.of` would
  drop the prototype methods (`.get()` calls `this.execute`).

Answer: all four are R1 exceptions, named in `serviceShapeExceptions` with those reasons, as rounds five and six named
the other middleware layers, `InfraStage` and the D1 binding. No code changes. "I chose; the agent recommended the
same."

Rejected: making `Collector` a service with one named member (every reader of it changes for no change in what it
does) and leaving the four in the ledger (the shape-rule ledgers could not be deleted, so step 7 could not close).
