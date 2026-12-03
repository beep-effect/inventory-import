---
type: Note
title: "rich-telemetry and failures-said, what is general"
description: The fixes of the two observability goals that are not about this app, listed for create-beep-app and beep-effect. Each is a proposal; Benjamin decides which go upstream.
about: explorations/observability
---

# What is general

The decision [fixes are built here, and the general ones are listed for upstream](../../explorations/observability/decisions/2026-11-29-here-first-upstream-listed.md)
asks for this list when the goals close. Everything in it is built and tested here. Nothing was sent anywhere: each
row is a proposal, and which become pull requests upstream is Benjamin's to decide.

## For create-beep-app (its telemetry module and its starter)

| What | Why it is general | Where it is here |
| --- | --- | --- |
| The trace id and span id on every log line, in each of the four formats | Effect's console loggers print neither, so a log line cannot be joined to its trace in any app made from the starter | `packages/foundation/primitive/observability/src/Logging.ts` (`loggers`, `traceOf`) |
| `Logger.layer` lists `Logger.tracerLogger`, or merges | `Logger.layer` replaces the whole set, so the starter's per-request exporter silently stopped log lines being span events | the law `loggers:check`; `apps/inventory/src/server/Telemetry.layer.ts` |
| The per-request telemetry scope closed on every exit | the starter's `begin` opens a scope with `Scope.make` that only the happy path closes; a build that dies leaves exporter fibers in the isolate | `apps/inventory/src/server/RequestTelemetry.service.ts` (`begin`), `App.layer.ts` (`toTracedServe`); the law `scopes:check` |
| Writes registered uninterruptible, reads left to stop, by the method the contract declares | Effect's router makes every route interruptible, and Cloudflare sends the disconnect by default from compatibility date 2026-11-17: an app made from the starter after that date can have a write stopped half-way with no code change | `apps/inventory/src/server/WhenLeft.rules.ts` (`finishingWrites`), `App.handlers.ts` |
| One logging layer for every Worker of the app, from two settings | the starter's second Worker had no level, no format and no reporter | `Logging.layer`; `apps/model` installs it as `ModelLogging` |
| The site Worker's export with an authorization header, a flush under `waitUntil` with a deadline, and one sampling rate per stage | the starter exported with no header and no bound on the flush | `apps/inventory/src/server/Telemetry.layer.ts`, `packages/infra/src/Inventory.stack.ts` |
| Query parameters a person types into are redacted on the HTTP span | Effect's server span records the query string | `RedactedParams`, `apps/inventory/src/server/Observability.layer.ts` |
| A refusal is one log line with no stack, at the level its error declares; a defect is one line with its stack and a reference the person is shown | the starter's reporter printed `Cause.pretty` for every failure, 4xx included | `logReporter` in `Logging.ts`; `RequestReference` in `Telemetry.layer.ts` |
| The browser's runtime disposed under hot reload | a re-run module built a second runtime: two DevTools sockets | `apps/inventory/src/web/lib/Api.runtime.ts` |
| The browser's exporters closed if they cannot be started | half-built exporters were left running | `apps/inventory/src/web/lib/Otlp.layer.ts` |

## For beep-effect (the kit, its laws and the skill)

| What | Why it is general | Where it is here |
| --- | --- | --- |
| A span-key registry, a metric-label subset of it, and helpers that take only those keys (`Span.before`, `after`, `outcome`, `note`, `under`, `line`; `Meter.put`, `Meter.read`) | any Effect app drifts into free-text attribute keys and unbounded labels | `@beep/observability` (`packages/foundation/primitive/observability`), written as a foundation package so it can move as it is |
| The laws: `squash`, `cause-string`, `swallow`, `reporting`, `die`, `runs`, `loggers`, `span-keys`, `metrics`, `scopes` | each reads only Effect's own API, nothing of this app | `packages/tooling/tool/cli/src/commands/Laws/Failures.check.ts` and `internal/failuresCode.ts` |
| The `.metrics.ts` module kind | where instruments live is a shape rule like the others | `Kinds.schema.ts` |
| `makeDrainableWorker`'s span has a name with no dot | the file is vendored from beep-effect, so the name is fixed there, not here | the vendored file; `goals/rich-telemetry/PLAN.md`, step 2's choices |
| The skill reference `observability-here.md` | its guidance is Effect's, with this repository's paths as the examples; the copied `SKILL.md` was not touched | `.agents/skills/effect-first-development/references/observability-here.md` |
| An interrupt is told apart from a failure before anything is said or logged (`Cause.hasInterruptsOnly`), and `Span.outcome` writes `interrupted` | the kit's `sayError` family said "something went wrong" for a Cancel | `packages/client/src/SayError.rules.ts`, `Span.rules.ts` |

## Found in Effect, not ours to fix

- `HttpRouter` makes a route interruptible by default while `HttpEffect.toWebHandler`'s own documentation says the
  effect "runs uninterruptibly by default": true of the handler it is given, not of a routed one. Worth a sentence
  in Effect's documentation.
- A fresh `Metric.MetricRegistry` is a native `Map`, so a test cannot isolate a registry in a repository that refuses
  native collections; tests here read a count before and after.
