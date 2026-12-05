---
type: Standard
title: Settings, logs and traces
description: Settings and secrets come through Effect Config on the server, a missing setting turns its feature off, and logs, failures and spans are useful without leaking anything.
tags: [effect, cloudflare, security]
status: stable
reach: kit
---

## Settings

- **Every setting and secret is read through `effect/Config`** on the server, from a `ConfigProvider` built from the
  Worker's `env` (`ConfigProvider.fromUnknown(env)`); secrets as `Config.Redacted`, so a log never prints them.
  Bindings such as the database stay on `env`. Check: no `env.SOME_SETTING` read outside the one place that builds
  the provider.
- **The browser reads only public `VITE_*` flags.** Anything the browser reads is public: never a secret, never a
  value that must be checked on the server. Check: no key or secret name under `import.meta.env` in `src/web`.
- **A feature whose setting is missing is off, and says so**: the AI features without a key, the breached-password
  check outside production, telemetry and the developer tools unless configured. The one command in the README still
  runs everything else. Check: with an empty `.dev.vars`, the app starts and the status screen names what is off.

## Logs

- **Logs go through `Effect.log*` and `effect/Logger`**, never `console`. JSON in production, readable in
  development. Check: `rg "console\." src/server` finds nothing.
- **The level and format are settings**: `LOG_LEVEL` and `LOG_FORMAT`, read through `Config.LogLevel` and
  `Config.Literals`, with a comment beside them that lists the valid values (`All`, `Fatal`, `Error`, `Warn`,
  `Info`, `Debug`, `Trace`, `None`; `pretty`, `json`, `logfmt`, `structured`), in `logSettings` of `@beep/observability/Logging` and
  `.dev.vars.example`. Check: `LOG_LEVEL=Debug` shows debug lines and
  `LOG_LEVEL=Warn` hides info lines (the second is a test in `apps/inventory/test/server/Observability.test.ts`).
- **Both Workers install one logging layer**: `Logging.layer` of `@beep/observability/Logging`, the site's through
  `src/server/Observability.layer.ts` and the model's as `ModelLogging`. It reads the two settings, installs the
  console logger of the format and the failure reporter. Check: `apps/model/test/Logging.test.ts` holds that the
  model's Worker honours `LOG_LEVEL` and `LOG_FORMAT` and reports a defect as one Error line.
- **Every line logged inside a span carries its trace id and span id**: the fields `trace_id` and `span_id` in
  `json` and `structured`, two more pairs in `logfmt`, a last part of the message in `pretty`. A line outside a span
  carries neither. Check: a test for each Worker and one for each format
  (`packages/foundation/primitive/observability/test/Logging.test.ts`).
- **A log line stays an event on its span.** `Logger.layer` replaces the whole set of loggers, so a server layer
  lists `Logger.tracerLogger` or passes `mergeWithExisting: true`. Check: `bun run beep laws loggers`.
- **A log names who acted and what failed, never what is secret**: no key, cookie, token or row content beyond ids.
  Check: a server test reads the app's logs through `TestConsole` (the shared harness, `TestFetch`, hands the app the
  test's `Console`) and holds that a refused request's log names who acted and what failed, and holds no secret
  ([server logs reach TestConsole](../../explorations/effect-test-services/decisions/2026-11-29-server-logs-reach-testconsole.md)):
  `apps/inventory/test/server/RefusalLines.test.ts`, for a viewer's write (the actor's id, the refused method, path
  and error, and none of the request's cookie, token or body), and `apps/inventory/test/server/Security.test.ts`, for a
  write another site asked for, which is refused before identity is read, so who acted is the site the browser named.
- **Log details are a Cause or a declared tagged error with bounded fields.** A tagged error can render every
  field, and a Cause can render nested messages and stacks. For failures from storage, auth or a model transport,
  log the error tag and the operation. These drivers can include input in their own errors. Use literal registry keys
  with `Effect.annotateLogs` and `Span.logAnnotations` for a computed record. Keep `Redacted.value` out of templates,
  `String()`, logs and spans. Decode options leave `reportInput` off. The checks are in
  `bun run beep laws logging-privacy`, with synthetic D1 write and model binding failure tests that inspect JSON logs.
- **An outcome a person could ask about is logged once, by ids and counts**: a Confirm ("Confirm wrote the
  import", or "Confirm wrote nothing" with why in `import.result`), a take-back, a write to sign-in ("Auth request
  answered", by the endpoint's template and the status), a model's answer ("Model answered" with the model, the
  tokens, the cost and whether a fallback answered, or "Model did not answer" with `error.type`) and the day's
  allowance used up. Each is one Info line written by `Span.line` of `@beep/observability/Span`, where the outcome
  is known, with keys from the registry alone: never a file's name, an email or a value of the file. Check:
  `apps/inventory/test/server/RichSpans.slow.test.ts` (Confirm and take-back, on the real store),
  `packages/drivers/better-auth/test/BetterAuth.layer.test.ts`, `packages/drivers/openrouter/test/OpenRouter.test.ts`
  and `apps/inventory/test/server/ModelGateway.test.ts`.
- **The provider's own error text is logged in development only** (`ai.detail`, with the key replaced): it can
  quote a row of the person's file. A production build logs the failed attempt's model and `error.type` and never
  the text (`providerText` of `OpenRouterSettings`, set from the build in `src/server/Model.layer.ts`). Check: the
  test "a deployed stage" in `packages/drivers/openrouter/test/OpenRouter.test.ts`.

## Failures

- **Failures are reported through `effect/ErrorReporter`**. The Worker console retains the formatted cause. The site's, browser's and model event exporters retain the error type and correlation fields. Effect writes an empty exception message and a stack header containing only the type. Original messages, nested causes and stack frames stay out of those OTLP records. Check: a request that dies shows one report with its cause in the log (a test in
  `apps/inventory/test/server/Observability.test.ts`), and a sentence on screen.
- **Errors accumulate where they can** (`Effect.partition`, `Effect.validate`): a loop over rows or fields collects
  every failure before it answers ([errors](errors.md)). Check: a test with two bad inputs gets both back.
- **Teardown is honest**: resources are scoped and their finalizers run where the runtime runs them. A Worker isolate
  can be dropped without a hook, and the code says so where that matters. Check: the comment sits beside the layer.
  What a request's own scope and a client that leaves are held to is under [Teardown](#teardown).

## Traces

- **A span attribute's key comes from the one registry**, `SpanKey` of `@beep/observability/Keys`: OpenTelemetry's
  name where one exists (`db.*`, `gen_ai.*`, `http.*`, `error.type`), the domain library's own where our span says
  what its spans say (`domain.correlation_id`), and `import.`, `upload.`, `items.`, `auth.` and `app.` otherwise. A
  key holds an id, a count, a size or a word from a fixed set, never row content, search text, a name or a secret.
  Row counts use the five outcome words (`import.rows.ready`, `.needs_a_decision`, `.cannot_import`, `.left_out`,
  `.already_there`). The Items model’s stable item key in `domain.id` and `domain.stream` is the one row value the domain library
  sends. Treat that span as tenant data. [Decision](../../explorations/ideal-architecture/decisions/2026-12-03-an-items-key-in-domain-id-is-the-one-row-value-in-telemetry.md).
  Check: `SpanAttributes` makes another key a type error (a
  `@ts-expect-error` in `test/Keys.test.ts` of the package holds it).
- **A metric label comes from the subset** `MetricLabel`: bounded words only, never an id. Check: the same test
  holds that every label is a span key and none ends `.id`.
- **Attributes are written through the span helpers** (`@beep/observability/Span`), three of them in the
  trailing-transform position of `Effect.fn`: `Span.before` for what is known before the work, `Span.after` for
  what only the answer knows, `Span.outcome` for `app.outcome` (`Ok`, `Refused`, `Defect`, `Interrupted`) and
  `error.type` (a typed failure's name, never its message). `Span.outcome` goes after `Effect.orDie`, so it says
  what the caller gets. `Span.note` writes from inside a body what is only known part-way, `Span.under` writes on
  every span beneath (who acts), and `Span.onRequest` on the request's own span as well as the current one (the flow a
  command it sent starts, `namesFlow` in `src/server/Models.service.ts`). Check: `test/Span.test.ts` of the package
  reads each from a recorded span.
- **No attribute is written by hand**: never `Effect.annotateCurrentSpan`, `Effect.annotateSpans` or an
  `attributes` among a span's options, which take any key. Check: `bun run beep laws span-keys`.
- **The spans of an import say ids, counts, sizes and how the work ended**: an upload its rows, pieces and
  characters; a confirm the import, its revision and its rows by the five outcome words, adding up to
  `import.rows`; the write what it stored for each row (`.created`, `.updated`, `.already_there`,
  `.not_imported`); a take-back how many confirms; a model call the model asked and the one that answered, tokens,
  cost and whether it was a fallback; a database batch its statements and rows. An answer that wrote nothing
  (closed, moved, used up, gone) reads `refused`. Check: `apps/inventory/test/server/RichSpans.slow.test.ts`, on
  the messy sample and a fresh database.
- **What a person typed never reaches a span.** Effect's HTTP span records the query string, so the parameters a
  person types into (`typedItemQueryParams` of the catalog's contract: `search`, `filters`) read `REDACTED` through
  the Items endpoint's `HttpApi.RedactedNames` annotation and the Worker's `RedactedParams` layer. The layer also
  covers early failures and masks `row`. Our spans say how many words and filters, never which. The client's address
  and user agent stay. Add new typed query fields to the contract's list. The browser test in
  `apps/inventory/test/web/Telemetry/traceContext.test.ts` and the Worker test in
  `apps/inventory/test/server/RequestTelemetry.test.ts` read every span attribute of a search.
- **A span's name takes one of three forms, each marking a layer**: `Service.method` (adapters, drivers, services),
  `group.endpoint` (handlers), `Aggregate.Block` (domain commands). A name with no dot is not written. Two things
  never share a name; the implementations of one service method (its live layer and its in-memory, test or off
  layer) do. Check: review; no law reads names.

- **A span on every service call and on every sign-in call** (`Effect.fn("Service.method")`). Browser telemetry goes
  through our own origin, never straight to a third party. Check: one request shows its service spans in the log.
- **Start local telemetry on demand.** `bun run beep app telemetry up` starts this checkout's Grafana and collector
  in Docker. The root Inventory dev stack picks up the collector for browser, site and model telemetry. The model
  uses the service name `inventory-model`. For a manually managed collector, set `OTEL_EXPORTER_OTLP_ENDPOINT` and
  the optional secret `OTEL_EXPORTER_OTLP_HEADERS` in `apps/inventory/.dev.vars`. Check: `bun run dev` starts with
  Docker stopped and can switch to the private collector when it comes up. [Local development in a worktree](../local-development.md)
- **Site Worker exports in a deployed stage.** Staging and production use the same optional collector as the model
  Worker and Cloudflare. The stack binds the URL and optional authorization as `OTEL_EXPORTER_OTLP_ENDPOINT` and
  `OTEL_EXPORTER_OTLP_HEADERS`, keeping the header secret. One stage variable, `TELEMETRY_TRACE_SAMPLING_RATE`
  (0 to 1, default 1), sets the site Worker's OTLP trace rate and Cloudflare's head sampling. The site Worker's
  OTLP logs and metrics still export at rate zero. Each request schedules its own flush under `waitUntil` after
  the router answers. The three signals close concurrently, with three seconds per signal and a four-second
  deadline for waiting on scope closure, after up to two seconds for open spans to end.
- **Effect DevTools in development, in the browser and in the Worker.** `VITE_EFFECT_DEVTOOLS=true bun run dev` sends
  the browser's spans to the Effect DevTools extension on port 34437; `EFFECT_DEVTOOLS_URL=ws://localhost:34437` in
  `.dev.vars` sends the Worker's, through one client per request finished after the answer, which works inside the
  Worker (a client built once for the isolate goes silent after the first request; both measured, and the code says
  so beside the layer). Off by default, and never in a production build. Check: a production build holds no
  DevTools address.

### Live-read addresses in telemetry

New live-read clients use a canonical member path with the member ID and read payload in the query. The site checks the member against the session and sends the model Worker a canonical path and a checked assertion. Keep query-string redaction enabled on both Workers. Application logs and spans use bounded route names for refused and unmatched model requests.

Cloudflare can collect the public request path before the application's redaction runs. It can therefore record a member suffix sent by an older client or arbitrary text a caller puts in a path. The existing public suffix route remains available for older clients. Benjamin chose this compatibility and monitoring tradeoff in the [live-read telemetry decision](../../explorations/ideal-architecture/decisions/2026-12-05-keep-cloudflare-telemetry-and-redact-the-live-read-member-query.md).

## Metrics

- **Every instrument is declared once, in a `.metrics.ts` file**, and nothing else is in that file: a counter or a
  histogram with its name, its description and, for a histogram, its boundaries. The files today:
  `apps/inventory/src/server/Telemetry.metrics.ts` (requests and their time), `apps/inventory/src/web/Telemetry/Otlp.metrics.ts`
  (pages opened), `packages/drivers/openrouter/src/OpenRouter.metrics.ts` (model calls, tokens, cost),
  `packages/catalog/domain/src/Import/Import.metrics.ts` (rows by outcome),
  `packages/catalog/host/src/Upload.metrics.ts` (a piece's size and time) and
  `packages/foundation/primitive/observability/src/Refusals.metrics.ts` (refusals by name). Check:
  `bun run beep laws metrics` refuses `Metric.counter`, `Metric.histogram` and Effect's other makers anywhere else.
- **A metric is written through `Meter.put`** of `@beep/observability/Meter`, whose labels are the allowed subset
  (`MetricLabel`): a bounded set of words, never an organization, an import or a member. `Meter.read` reads one.
  Check: `bun run beep laws metrics` refuses `Metric.withAttributes` outside that module, and a label outside the
  subset is a type error (a `@ts-expect-error` in `test/Meter.test.ts` of the package holds it).
- **Four groups of numbers are metrics** (Benjamin, 2026-11-29): a model call's end, tokens and cost by the model
  asked and whether a fallback answered; a confirmed import's rows by the five outcome words; each piece of an
  upload by size and time; refusals by the failure's name. A Confirm that wrote nothing counts no row. Check:
  `packages/drivers/openrouter/test/OpenRouter.test.ts`, `apps/inventory/test/server/RichSpans.slow.test.ts` (on the
  messy sample, the five counts add up to 200) and `apps/inventory/test/server/RefusalLines.test.ts`.

## Teardown

- **A scope opened by hand is closed on every exit, in the file that opens it.** `Effect.scoped`, a layer or
  `Effect.acquireRelease` owns a scope wherever one can. Two are opened by hand because they outlive the fiber that
  opens them: a request's exporters (`apps/inventory/src/server/RequestTelemetry.service.ts`, closed under
  `waitUntil` after the answer) and the browser's (`apps/inventory/src/web/Telemetry/Otlp.layer.ts`, for the life of the
  page). Each closes its scope if what is built into it fails, dies or is interrupted, and the Worker's entry hands
  a request's tracing on whatever the request's exit (`toTracedServe`, `Effect.acquireUseRelease`). Check:
  `bun run beep laws scopes` refuses a `Scope.make` of `effect/Scope` in a file with no `Effect.onError`, `onExit`,
  `ensuring`, `acquireRelease` or `acquireUseRelease` that holds a `Scope.close`; a test builds exporters that die
  and reads the scope closed (`apps/inventory/test/server/RequestTelemetry.test.ts`).
- **A read stops when its client leaves; a write runs to its end.** The HTTP layer interrupts a request's fiber when
  its `signal` aborts, and the router leaves every route interruptible unless told otherwise. So each endpoint that
  is not a GET or a HEAD is registered uninterruptible, by the method the contract declares
  (`finishingWrites`, `apps/inventory/src/server/WhenLeft.rules.ts`): a Confirm whose client left still writes its
  one batch and records its result, and a search nobody waits for ends its spans as interrupted. The Worker is told
  by the `enable_request_signal` compatibility flag. The three routes outside the API contract (sign-in, the model's
  forwarding route, the browser's telemetry) are left as the library runs them. Check:
  `apps/inventory/test/server/WhenLeft.slow.test.ts`, on the real store.
- **One browser runtime under hot reload.** `Api.runtime.ts` disposes the runtime it replaces
  (`import.meta.hot.dispose`), so an edit in development leaves one DevTools socket and one model WebSocket. Check:
  by hand, in DevTools' network panel after an edit; no test.
