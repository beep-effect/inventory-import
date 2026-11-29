---
type: Brief
title: Brief
description: Two goals that make a failure say what it is to the person and to whoever debugs it, and make spans, logs and metrics carry ids, counts and outcomes, each with its standard, its laws and its half of a skill reference.
---

# Brief

## Problem

The server reports a defect well, and little else does. A chosen file can silently fail to be kept for a refresh. An
interrupt can read "Something went wrong", because 20 call sites squash the cause before `sayError` sees it. A crash
in the reader worker, at the Worker's entry or in the browser leaves no record. Every routine refusal is logged with
a stack ([research 03](research/03-repo-errors-audit.md)).

The telemetry layers are careful and stop short: nothing of the site Worker's own leaves a deployed stage, about 220
spans carry almost no attributes, log lines have no trace id, three metrics exist, and the words a person types into
search reach the HTTP span ([research 04](research/04-repo-logging-telemetry-teardown-audit.md),
[research 05](research/05-rich-spans.md)).

No law reads any of it, and the copied skill disagrees with the code in three rules, so the next change repeats the
shapes. What Effect 4 offers is in [research 01](research/01-error-primitives.md) and
[research 02](research/02-logging-otel-primitives.md).

## Appetite

`failures-said`: about a week, in pull requests of a day or less. `rich-telemetry`: about two weeks, the same way,
its export step waiting on nothing but a collector URL that is Benjamin's to set. A step that runs past two days is
reported and the rest waits.

## Sketch

Every step lands with its rule, its check and its lines of the skill reference in the same pull request.

### `failures-said`

1. **`sayCause`.** One function turns a `Cause` into words: an interrupt says nothing, a typed failure finds its
   words, a defect reads the "on our side" sentence with the trace id as a reference. The 20 `Cause.squash` sites
   move to it; a law refuses `Cause.squash` feeding words and `String(cause)`.
2. **Nothing swallowed silently.** `FileNotKept` is said in the Upload step and logged at Warn; every
   `Effect.ignore` and `.catch(() => {})` names a log level, by a law.
3. **Crashes leave a record.** The reader worker, `worker.onerror`, the Worker's entry when a layer fails to build,
   and the CLI's root go through `catchCause` or `tapCause`; a failure crossing our own boundary is
   `S.Defect({ includeStack: true })`, never in an HTTP body.
4. **Refusals declare their reporting.** Each 4xx error class: one line, no stack, Warn for 409 and 429. A law
   requires the declaration. `NotSentElsewhere` becomes a typed refusal; `Effect.die` takes an `Invariant` tagged
   error, never a string, by a law.
5. **The browser reports defects** through `/api/otlp` when telemetry is on, on the app's runtime, not a global
   `Effect.run*` (a law).
6. **A failed Confirm or take-back leaves an Activity entry**, written outside the failed transaction.
7. **Guidance.** `docs/standards/errors.md` extended; `references/observability-here.md` begun under the skill with
   its error half and an "In this repository" section saying which of rules 8, 26 and 36 hold here.

### `rich-telemetry`

1. **The foundation package** `packages/foundation/observability`: the span key registry, the metric label subset,
   the helpers `Span.before`, `Span.after` and `Span.outcome`, and the logging and reporter layer both Workers
   install (level, JSON, trace and span ids on every line, `tracerLogger` kept).
2. **Rich spans.** The fifteen spans of research 05 carry ids, counts by the five outcome words, sizes and
   `app.outcome`, in `Effect.fn`'s trailing-transform position; outlier and duplicated names fixed; search and
   filter parameters redacted. A law holds attribute keys to the registry.
3. **Outcomes logged once**, by ids: Confirm, take-back, sign-in, model calls. `ai.detail` in development only.
4. **Metrics** in the new `.metrics.ts` kind: model use, row outcomes, uploads, refusals; bounded labels, no tenant.
5. **The site Worker exports** under the model Worker's rule, with the authorization header, flushed under
   `waitUntil` with a timeout, off until a collector URL is set.
6. **Teardown.** The per-request scope guarded on every exit (a law for scopes opened by hand); reads stop when the
   client leaves and writes finish; one browser runtime under hot reload.
7. **Guidance.** `config-and-logs.md` promoted from draft with its checks; the reference's telemetry half; the list
   of general fixes for create-beep-app and beep-effect.

## Rabbit holes

- `[ErrorReporter.ignore]` and a severity key on an `S.TaggedError` class are not yet type-checked here
  (`failures-said` step 4 proves it first). `ErrorReporter`, `effect/observability` and `effect/devtools` are marked
  unstable upstream.
- A tagged error with no `message` field has an empty message, which every reporter and `Cause.pretty` then print.
- `Cause.pretty` follows a wrapped cause: a cause field must never hold row content.
- Where `orDie` sits against `Span.outcome` decides whether a failure reads refused or defect.
- The metric registry is one map per isolate; a per-request cumulative export would report wrong totals.
- What a Worker is told when a connection drops is not measured; step 6 measures before it builds.
- `Logger.layer` replaces the loggers and drops `tracerLogger` unless told to merge.
- The Activity entry for a failure touches the Activity model, and its words are Benjamin's.

## No-gos

No rewrite of the copied `SKILL.md`. No single span name form. No tenant or import id as a metric label. No stack,
row content or search text in anything that leaves the server for a browser or a collector. No DevTools in a
deployed Worker. No collector chosen here. No law for span names, metric names or log keys beyond the registry.

## Deferred

- The collector's vendor, sampling per stage and retention: until Benjamin names a collector.
- The words and reload behaviour when a code chunk is missing after a deploy: not this packet's.
- Whether `NotSignedIn` splits into its two causes, and whether the production console shows warnings when
  telemetry is off: asked in the goal that reaches them.

## Map

| Part | Goal | Exists or new |
| --- | --- | --- |
| `sayCause`, the squash and `String(cause)` laws | `failures-said`, step 1 (the first slice) | changes `packages/client/src/SayError.rules.ts` and 15 files; laws NET-NEW in `packages/tooling/tool/cli/src/commands/Laws` |
| Swallows said and logged | step 2 | changes `SavedProgress.hook.ts`, `ReviewDraft.atoms.ts`, the Upload step; law NET-NEW |
| Crash records, `S.Defect` | step 3 | changes `reader.worker.ts`, `worker.main.ts`, `bin.main.ts` |
| Refusal reporting, `NotSentElsewhere`, `Invariant` | step 4 | changes about 30 error classes, `Member.atoms.ts`; laws NET-NEW |
| Browser defect reporter | step 5 | NET-NEW beside `apps/inventory/src/web/lib/Telemetry.layer.ts` |
| Failed Confirm in Activity | step 6 | changes `packages/kernel/src/Activity.schema.ts` and the import store |
| Standard and reference, error half | step 7, and each step | changes `docs/standards/errors.md`; reference NET-NEW |
| Foundation package, shared layer | `rich-telemetry`, step 1 (its first slice) | NET-NEW; replaces parts of `apps/inventory/src/server/Observability.layer.ts`; `apps/model` gains it |
| Rich spans, redaction, key law | step 2 | changes the fifteen spans of research 05 |
| Outcome logs, `ai.detail` | step 3 | changes `importConfirm.ts`, the model gateway |
| `.metrics.ts` kind and instruments | step 4 | changes `Laws/Kinds.schema.ts`, `Answerer.adapter.ts`; instruments NET-NEW |
| Site Worker export | step 5 | changes `packages/infra/src/Inventory.stack.ts`, `Telemetry.layer.ts` |
| Teardown and client abort | step 6 | changes `RequestTelemetry.service.ts`; law NET-NEW |
| Standard promoted, reference, upstream list | step 7, and each step | changes `docs/standards/config-and-logs.md` |
| Later, when a collector is named | sampling, retention, alerts on `app.outcome = defect` | NET-NEW |
