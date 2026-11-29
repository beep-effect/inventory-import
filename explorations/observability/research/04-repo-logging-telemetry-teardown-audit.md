---
type: Research
title: "Audit: logging, tracing, metrics, export and teardown in this repository"
description: "What the telemetry layers do today, where they stop, the resources with no teardown, and where the guidance could live."
from: explorations/observability
---

# Logging, telemetry and teardown audit: inventory-import

Read-only audit, 2026-11-29, branch `@explore/effect-tanstack-react-form` (tree as checked out). Effect v4 APIs named
below were checked against the Effect checkout (`packages/effect/src/`) (Logger.ts,
Metric.ts, Effect.ts, observability/*, http/HttpMiddleware.ts, http/HttpEffect.ts, http/FetchHttpClient.ts, ai/).
Counts exclude `node_modules`, `dist`, `.claude/worktrees`, and say where they include tests.

Summary: the repo has a careful, measured telemetry module (per-request OTLP exporters flushed under `waitUntil`, a
same-origin OTLP relay for the browser, DevTools per request, an ErrorReporter, settings for level and format). It
stops short in four places. (1) In deployed stages the site Worker's own Effect spans, logs and metrics go nowhere:
the stack never sets `OTEL_EXPORTER_OTLP_ENDPOINT` for it, and only the model Worker exports. (2) There are very few
log lines: 21 `Effect.log*` call sites in production code. (3) Metrics: 3 instruments, and `Effect.track*` is never
used. (4) Spans exist almost everywhere but carry almost no attributes.

---

## 1. What exists

### A. Logging

**Call sites.** `Effect.log*` in production source: 21 sites, 1 to 2 per package (apps/inventory 11 in src plus 2 in
tests; drivers/openrouter 1, drivers/better-auth 1, client 1, catalog/host 1, access/host 1, ui hooks 2, CLI template
1, modeling JSDoc 1). The notable ones:

| Where | Level | What |
| --- | --- | --- |
| `apps/inventory/src/server/Observability.layer.ts:82` | Error / reporter severity | `logReporter`: every failure the HTTP layer reports, `Cause.pretty`, `error.kind` annotation, deduped by a `WeakSet` |
| `apps/inventory/src/server/App.layer.ts:184` | Error | the security headers could not be computed |
| `apps/inventory/src/server/AddressLimit.service.ts:51` | Warn | the rate-limit binding failed, and the request went on (a fallback, logged) |
| `apps/inventory/src/server/AddressLimit.service.ts:110` | Warn | a request refused 429; no route, no key |
| `apps/inventory/src/server/SameOrigin.layer.ts:51` | Warn | a cross-site write refused, with origin annotations |
| `packages/access/host/src/SignIn.route.ts:103` | Warn | a cross-site sign-in refused, with `http.origin` and `http.sec_fetch_site` |
| `apps/inventory/src/server/Models.service.ts:149` | Error | the model Worker did not answer over the binding (502) |
| `apps/inventory/src/server/Telemetry.layer.ts:265` | Debug | the collector did not answer a browser batch |
| `packages/drivers/openrouter/src/internal/plan.ts:96` | Warn | each failed model attempt, with `ai.model` and `ai.detail` (the provider's text, cut at 300 characters) |
| `packages/drivers/better-auth/src/BetterAuth.service.ts:52` | Warn | `BETTER_AUTH_SECRET` unset, so a random secret is used |
| `packages/catalog/host/src/ItemStore.adapter.ts:425` | Debug | search: words matched with one letter different |
| `packages/client/src/SayError.rules.ts:169,183` | Error | every failure a screen puts into words, once, through **`Effect.runFork` on the global default runtime** |
| `apps/inventory/src/web/lib/Otlp.layer.ts:60` | Info | browser telemetry started |
| `apps/inventory/src/web/web.main.tsx:34`, `lib/Settings.config.ts:29`, `components/app/SignedIn.component.tsx:60` | Fatal/Warn/Error | browser boot problems |

**`console.*`**: none in production TypeScript. The type-check refuses it: `globalConsole` and
`globalConsoleInEffect` are errors (`tsconfig.base.json:154-155`). There are 38 calls in `apps/inventory/scripts/*.mjs`
(command-line output), 413 in JSDoc examples vendored under `packages/foundation/modeling`, 1 in the vendored
`packages/ui/src/components/data-table/data-table-slider-filter.tsx:95`, and 26 `Console.*` calls in the CLI.

**Which logger runs where.**

| Runtime | Logger | Level | Format |
| --- | --- | --- | --- |
| Site Worker | `Logger.layer([loggers[format]])` + `References.MinimumLogLevel` + `ErrorReporter.layer([logReporter])` (`Observability.layer.ts:42-52`), merged into every request's context (`App.layer.ts:164`); with a collector, `[console, OtlpLogger]` per request (`Telemetry.layer.ts:129`) | `LOG_LEVEL` through `Config.LogLevel`, default `Info` (`Settings.config.ts`) | `LOG_FORMAT`: pretty, json, logfmt or structured; json in production |
| Every request | Effect's built-in `HttpMiddleware.logger` (on by default in `HttpRouter.toWebHandler`): one "Sent HTTP response" line, with method, the path with params redacted and search stripped, and status (v4 `http/HttpMiddleware.ts:218-262`). The OTLP relay turns it off (`withLoggerDisabled`, `Telemetry.layer.ts:292`) | as above | as above |
| Model Worker | No `Logger`, level or `ErrorReporter` configured (`apps/model/src` has none). Alchemy's `layerOtlp` adds an OTLP logger when a collector is bound | Effect default (Info); `LOG_LEVEL` not read | Effect default console format, not JSON |
| Browser, `appRuntime` | `switchingLogger`: nothing until the exporters plug in, then OtlpLogger. Effect's console logger is kept **only in development** (`mergeWithExisting: import.meta.env.DEV`, `web/lib/Telemetry.layer.ts:46`) | default Info; no setting | n/a |
| Browser, global `Effect.runFork` | Effect's default console logger: `sayError` (`SayError.rules.ts:183`), `Api.atoms.ts:134,174`, `SavedProgress.hook.ts` (its own `browserRuntime`) | default | default |
| CLI (`packages/tooling/tool/cli/src/bin.main.ts`) | Effect default; output through `Console`; `BunRuntime.runMain({ disableErrorReporting: true })`, with `tapErrorTag("RepoError")` and `tapDefect` printing `Cause.pretty` | default; no `--log-level` (v4 ships `GlobalFlag.LogLevel`, `cli/GlobalFlag.ts:270`) | default |
| Tests (vitest) | Effect default; `Observability.test.ts` installs the app's layer to prove the JSON format, level and redaction; DevTools when `EFFECT_DEVTOOLS_URL` is set (`test/server/support/app.ts:90`) | default | default |

**Annotations, log spans, correlation.**
- `annotateLogs`: 9 sites. Most matter: the identity middleware puts the actor and organization ids on every span and
  log line inside a request (`packages/access/host/src/SessionIdentity.adapter.ts:59-63`; model Worker
  `apps/model/src/Session.layer.ts:70-81`), plus `kernel/Agent.context.ts:39`, the openrouter plan, the two origin
  refusals and `logReporter`.
- `withLogSpan`: 0 in our code. The built-in HTTP logger adds `http.span`.
- Trace correlation: OTLP log records get `traceId`/`spanId` from the fiber's span (v4
  `observability/OtlpLogger.ts:292-296`). **The console formats do not** (`Logger.formatStructured` carries
  annotations, spans and fiberId and no trace id, `Logger.ts:633-666`). So the JSON lines Cloudflare's Workers Logs
  index cannot be joined to a trace, which is the only log sink of a deployed stage today.

**Logged that maybe should not be.**
- `plan.ts:99` `ai.detail`: up to 300 characters of the provider's error message. A structured-output decode error can
  quote the model's output, and that output is built from row contents. Not verified with a live failure.
- `sayError` logs the raw failure object to the browser console (`SayError.rules.ts:169`). An `HttpClientError`
  carries the request (URL, method). That is fine for the console. It is not safe to ship as-is if browser logs are
  ever exported.
- Otherwise clean: `logReporter` prints `Cause.pretty` without typed reasons; Redacted secrets print `<redacted>`
  (tested, `Observability.test.ts`); the HTTP logger strips query strings (search text never reaches a log).

**Not logged, and should be.**
- **Import confirm and take-back.** `Imports.commit` (`catalog/host/src/internal/importConfirm.ts:254`) and
  `Imports.takeBack` (`internal/importTakeBack.ts:154`) write an activity row, which is the audit, and no log line.
  When a confirm writes nothing (`confirmClosed`, `confirmItemsChanged`, `confirmMoved`, lines 319-320), the only
  trace is the HTTP status.
- **Model fallbacks and the allowance.** An answer from a fallback model (`answered.fallback`) is not logged. A
  day's allowance used up (`Models.service.ts:224`, `catchTag("DayUsedUp")`) is not logged. The rules answering
  because AI is off is not logged.
- **Auth events.** Sign-in, sign-up, sign-out, an organization switch, a role change: none logged. Better Auth's own
  `logger` option is not set (no `logger` in `packages/drivers/better-auth/src`), so its internal lines go straight
  to `console` and skip the Effect logger's format and annotations. (The option's existence is from memory; check it
  in the installed better-auth types.)
- **Swallowed failures.** `Effect.ignore` in `review/src/SavedProgress.hook.ts:142,154` (the IndexedDB save that
  "a refresh loses nothing" rests on) and `catalog/web/src/ReviewDraft.atoms.ts:187`; `.catch(() => {})` on the
  keepalive DELETE (`Upload.atoms.ts:455-460`); `orElseSucceed` in 5 files, such as `telemetryIsOn` and
  `collectorRefused`. v4 can log these as it ignores them: `Effect.ignore({ log: "Warn", message })`
  (`Effect.ts:4610`).
- **Telemetry turning itself off.** `collectorMissedAt` and `devToolsMissedAt` (`Telemetry.layer.ts:87`,
  `RequestTelemetry.service.ts:97`) switch export off for 30 s and say nothing.
- **Browser production logs.** With telemetry off, which is every deployed stage, `appRuntime` has no logger at all.
  `logFatal("The page's root element is missing.")` and the `SignedIn` failure go nowhere.

### B. Tracing

**Named spans.** `Effect.fn("…")` in production code: about 220 outside tooling. catalog/domain 85, catalog/host 41,
access/host 34, access/domain 14, drivers/better-auth 11, catalog/web 7, apps/inventory 6, usage/domain 5,
apps/model 4, drivers/openrouter 4. The CLI has 207 more, which go nowhere because the CLI has no tracer.
`Effect.fn(function* …)` without a name: 9 in `apps/inventory/src` (router and handler builders, `App.handlers.ts`,
`Model.route.ts:86`, `Telemetry.layer.ts:276`). `Effect.fnUntraced`: about 100 (domain rules, D1 decode, telemetry
plumbing, `Models.service.ts` member forwarding). `withSpan`: 5 (`D1.run`, `D1.batch`, `D1Test.seed`, `Agent.run`,
`BetterAuthClient.signOut`). The language service holds `effectFn: ["span", "inferred-span", "suggested-span"]`
(`tsconfig.base.json:51`).

Effect adds spans of its own on top. Every HTTP request gets a server span, named `METHOD /api/v1/<group>` by
`HttpTracing` (`Telemetry.layer.ts:174-177`). Each HttpClient call gets a client span plus `traceparent`. Effect RPC
puts the span in every message. `LanguageModel.generateObject` makes a span with `gen_ai.*` attributes
(`ai/LanguageModel.ts:944`, `ai/Telemetry.ts`). An effect/sql `Statement` gets `db.query.text` and
`db.operation.name` (`sql/Statement.ts:1415-1499`); D1 batch members skip this, since they go through
`client.batch`.

**Naming.** It is mixed. Host adapters use `Imports.commit` and `Items.page`. Contract handlers use `imports.commit`
and `people.list` (lowercase group). Model blocks use `Import.ConfirmImport`, `Allowance.TakeCall`. The web side
uses `upload.program` next to `Upload.chunk`, and bare `readSpreadsheet`, `readCsv`, `readXlsx`. Better Auth uses
`BetterAuth.handle`. The standard asks for `"Service.method"` (`config-and-logs.md` "Traces"). No law checks it.

**Attributes.** `annotateCurrentSpan`/`annotateSpans` appear in 12 sites, all on identity (actor, organization,
role, `auth.signedIn`), plus `ai.model` (`OpenRouter.service.ts:105`), `auth.endpoint` and `http.status` on Better
Auth, and `db.batch.size` on `D1.batch`. **No span of the import carries the import id, row count, outcome counts,
chunk seq or bytes.**

**Boundaries without a span, or with an empty one.**
- The confirm and take-back have spans (`imports.confirmChecked`, `Imports.commit`, `Imports.takeBack`) with no
  attributes. A confirm that writes nothing returns a different value under the same green span.
- D1: `D1.run` and `D1.batch` (`drivers/d1/src/D1.service.ts:153,222`) carry no statement name and no
  rows read or written.
- Model gateway: `ModelAllowance.take` and `Model.ask` exist; `LanguageModel` spans carry tokens. The
  page-to-model-Worker forwarding (`Models.service.ts` `usageMember`, `fnUntraced`, raw `binding.fetch`) has no
  client span and does not put the site Worker's span on the request. The browser's `traceparent` passes through
  as it came, so the model Worker's spans parent straight to the page.
- Upload: the browser has `upload.program`, `Upload.head` and `Upload.chunk`; the server has `Imports.beginUpload`,
  `putChunk` and `finishUpload`, without attributes. The reader Web Worker
  (`catalog/web/src/internal/reader.worker.ts:102`) runs `Effect.runPromise` on its own default runtime, so its
  `readSpreadsheet`/`readCsv`/`readXlsx` spans go to the native tracer and are lost.
- Review: the pure `review` runs synchronously and has no span of its own; on the server it sits inside
  `imports.judged` and `imports.reviewOf`.

**Failures on spans.** Effect sets the span's exit, and its status becomes error, for any failure inside an
`Effect.fn`. Expected refusals (a 403, a 429, `DayUsedUp` turned into a success) are not marked, so a refused
request looks the same as a served one. `Effect.orDie` sits on `Imports.commit`, and 89 times in 34 files, so a D1
failure becomes a defect: the reporter logs it at Error.

**Tests.** `apps/inventory/test/server/Spans.test.ts` (names and tenant ids, no names),
`packages/access/host/test/SessionSpans.test.ts`, `RequestTelemetry.test.ts` (each request gets its own exporters,
closed after the last span), `Telemetry.test.ts` (traces, logs and metrics after the answer; one instance id;
the collector's own refusal reaches the page; off sends nothing), `Telemetry.slow.test.ts` (back-off after a
refused connection), `test/web/modelTrace.test.ts` (trace context held until the exporters plug in),
`apps/model/test/Spans.test.ts` and `Telemetry.test.ts`, and `Observability.test.ts`.

### C. Metrics

`effect/Metric` is used in 3 instruments, all in apps/inventory:
- `http_requests`, a counter by method, route group and status class
- `http_duration_ms`, a histogram updated by hand with two `Clock` reads (`Telemetry.layer.ts:57-66,151-168`)
- `web_page_loads` (`web/lib/Otlp.layer.ts:36`)

`Effect.track*` is used 0 times. The skill's example 10 names a `*.instruments.ts` catalog and a `beep.outcome`
attribute. Neither exists here, and the kinds registry (`Laws/Kinds.schema.ts`, 53 kinds) has no metrics kind, so
`laws block-files` would refuse a `.instruments.ts` file.

**Numbers the app already works out by hand that are metrics:**

| Number | Where it is computed today | Metric |
| --- | --- | --- |
| Row outcomes per confirm (Ready, Needs a decision, Cannot import, Left out, Already there) | `importConfirm.ts` `outcomePieces`, stored in D1 | counter `import_rows{outcome}`, histogram `import_file_rows` |
| Confirms that wrote nothing (closed, items changed, moved) | `importConfirm.ts:319-320` | counter `import_confirms{result}` |
| Take-backs, and a changed record kept | `importTakeBack.ts:154` | counter `import_take_backs{result}` |
| Model tokens in and out, cost in micro-USD, fallback used | `plan.ts` `ReportedTokenTotals`, `costMicroUsd`, `fallback`; **dropped** at `catalog/host/src/Answerer.adapter.ts:37` (`answeredByModel` keeps model and fallback only) | counters `ai_tokens{direction,purpose}`, `ai_cost_micro_usd`, `ai_answers{answered_by}` |
| Model attempts that failed, and why | `plan.ts:94-104` (a log per attempt) | counter `ai_attempt_failures{trouble}` via `Effect.trackErrors` |
| The day's allowance used up | `Models.service.ts:224` | counter `ai_allowance_refused{purpose}` |
| Address-limit refusals and counter failures | `AddressLimit.service.ts:51,110` | counters `rate_limited{route}`, `rate_limit_counter_failed` |
| Cross-site refusals | `SameOrigin.layer.ts:51`, `SignIn.route.ts:103` | counter `origin_refused{route}` |
| Upload rows, chunks and time from begin to finish | browser `Upload.atoms.ts` (`chunkSizes`); server `importUploads.ts` | histogram `upload_rows`, timer `upload_duration` (server, begin to finish) |
| Telemetry dropped (collector miss, exporter drop) | `collectorMissedAt`; `OtlpTracer`'s `onDrop` is unused (`Otlp.ts` `layerFromConfig` options) | counter `telemetry_dropped{signal}` |

**Exporting metrics from Workers.** OTLP already works: each request builds `OtlpMetrics.make` and sends at scope
close. The isolate's registry is shared, so every request sends running totals tagged with a per-isolate
`service.instance.id`. That makes one series per isolate. Isolates are short-lived, so series churn is high.
`OtlpMetrics.make({ temporality: "delta" })` exists (`OtlpMetrics.ts:68,99`). It would let the collector sum
across isolates without the instance id, but delta from a shared registry needs a reset per export, which the
exporter does for counters (verify for histograms). `PrometheusMetrics.layerHttp` (`observability/PrometheusMetrics.ts:191`)
answers a scrape from whichever isolate takes it, so on Workers it reports one random isolate's counts: not usable
without an aggregator (a Durable Object, or Workers Analytics Engine, which is not Effect-native).

### D. Export and devtools

| Runtime | Traces | Logs | Metrics | Flush |
| --- | --- | --- | --- | --- |
| Site Worker, local with `OTEL_EXPORTER_OTLP_ENDPOINT` | `OtlpTracer.make` per request | console + `OtlpLogger.make` | `OtlpMetrics.make` | `Scope.close` under `waitUntil` after the last span ends (`countingOpenSpans`), bounded 2 s + 4 s (`RequestTelemetry.service.ts:148-151`); a 30 s back-off after a transport miss |
| Site Worker, staging and production | **none exported**: the stack sets no `OTEL_*` on the site Worker (`packages/infra/src/Inventory.stack.ts:203-245`) | console JSON lines; Cloudflare Workers Logs; with `TELEMETRY_COLLECTOR_URL`, Cloudflare's own invocation logs go to the collector (`ObservabilityDestination`, lines 138-146) | none | Cloudflare's |
| Site Worker exporters' auth | `OtlpTracer/Logger/Metrics.make` called **without `headers`** (`Telemetry.layer.ts:127-129`). `OTEL_EXPORTER_OTLP_HEADERS` is read only by the browser relay. Pointed at an authenticated collector, the Worker's own batches would be refused | | | |
| Model Worker | Alchemy `layerOtlp` with url and `authorization` from the stack (`apps/model/src/Telemetry.layer.ts:85-90`); staging and production when a collector is named | same | same | Alchemy builds it into each event's scope, `waitUntil` |
| Browser | `OtlpTracer` every 2 s to `/api/otlp/v1/traces` (same origin), relayed by Alchemy's `relay` with the collector's header (`Telemetry.layer.ts:208-267`); only when `/api/otlp/status` says on, so never in a deployed stage today | `OtlpLogger` every 2 s | `OtlpMetrics` every 10 s | `Flusher.flush` on `visibilitychange: hidden` (`Otlp.layer.ts:55`); the fetch is not `keepalive`, so the last batch can be cut off as the page closes |
| DevTools | Browser: `DevTools.layer` behind `VITE_EFFECT_DEVTOOLS`, dev only (`web/lib/DevTools.layer.ts`). Worker: one client per request behind `EFFECT_DEVTOOLS_URL`, dev only, a 30 s back-off (`RequestTelemetry.service.ts:124-141`). Node tests: `DevToolsWhenAsked` | | | |
| CLI | none | console | none | n/a |

What is used: `effect/observability` `OtlpTracer`, `OtlpLogger`, `OtlpMetrics`, `OtlpExporter` (`layerFlusher`) and
`OtlpSerialization.layerJson`; `effect/devtools` `DevTools.layer`. **`OtlpProxy` is not used**: Alchemy's `relay`
replaced it, and the 502 handling is rebuilt around it (`forwardBatch`, `Telemetry.layer.ts:235-267`). The code says
Effect's `OtlpProxy` passed the collector's refusal on unchanged. **`Otlp.layerFromConfig` is not used**: the
endpoint, service name and headers are read by hand. Hand-rolled on purpose and measured: per-request exporters,
`countingOpenSpans` (a tracer wrapper that patches `span.end`), the back-off numbers, and the trace-context gate
(`TraceContext.layer.ts`, after 38 of 96 traces in Tempo were orphans). Spans are not sampled anywhere, in Effect or
in Cloudflare (`observability: { enabled: true }`, no `head_sampling_rate`). The resource has no `service.version`:
no deploy sha.

Cloudflare's own Workers traces instrument the D1 and service bindings at the platform level, so D1 calls are traced
in a deployed stage, but in Cloudflare's trace, not joined to the app's spans (`docs/operations.md:187-188` says so).

### E. Teardown

| Resource | Teardown | On interrupt (Cancel, navigate, client gone) |
| --- | --- | --- |
| Site Worker app layer and `edge` ManagedRuntime (`App.layer.ts:225-245`) | `dispose` exists; the Worker never calls it. An isolate is evicted without a hook, as documented in `Observability.layer.ts:30-33` and as the standard asks | n/a |
| Per-request telemetry scope (`RequestTelemetry.service.ts:118`, `Scope.make()`) | closed in `done` under `waitUntil` (`worker.main.ts:76`) | **not closed** if the request fiber dies or is interrupted between `begin` and `afterAnswer` (`App.layer.ts:234-238`): `begin` opens a scope that no `onExit`/`acquireRelease` guards. The exporter fibers then live on in the isolate. Rare: `handler` never rejects |
| A request's work and the client going away | `HttpEffect.toWebHandler` interrupts on `request.signal`, but the handler runs uninterruptibly by default (`http/HttpEffect.ts:395-440`). `worker.main.ts:80` `Effect.runPromise(serve(request))` passes no signal | a confirm whose client disconnects still finishes: right for an atomic batch, and nobody chose it |
| Better Auth background work | `backgroundTasks: O.some(waitUntil)` (`worker.main.ts:49`) | the platform's |
| D1 batches | one atomic `client.batch` (`D1.service.ts:136-153`); no transaction to release | atomic |
| Model RPC client over the binding | built per call in the caller's scope (`Models.service.ts` `usageServer: Effect<…, Scope>`; `ModelAllowance.take` ends `Effect.scoped`, line 227) | released with the scope |
| Model Worker | Alchemy's per-event scope; `Effect.scoped` at `apps/model/src/Models.host.ts:47`, `SignIn.layer.ts:115` | the platform's |
| Browser upload reader Web Worker (`Upload.atoms.ts:187-216`) | `Stream.callback` + `Effect.acquireRelease(new Worker, terminate)` | **released**: Cancel (`cancel`, `Fiber.interrupt`, line 538), an org switch (`unfollow`, line 446) and failure all close the stream, and the worker terminates |
| Upload HTTP requests | Effect `HttpClient` aborts its `AbortController` on interrupt (v4 `http/HttpClient.ts:704`) | **released**: requests in flight abort on Cancel |
| Upload event listeners (`pagehide`, `leavingApp`, member subscription, `beforeOwnSwitch`) | `stop()` (`Upload.atoms.ts:478-486`), called on success, failure, Cancel and left-behind | released. Navigating inside the app keeps the upload on purpose ("survives navigation"). Leaving the page sends a `keepalive` DELETE, and the server deletes leftovers within the hour |
| Upload fiber | forked on the app runtime (`Catalog.runtime.ts:105`); observer at `Upload.atoms.ts:490` | interrupt is told apart (`hasInterruptsOnly`) |
| Atom subscriptions and listeners | `get.addFinalizer` in about 45 places (`client/src/Api.atoms.ts:76,422,601`, `Connection.atoms.ts:70`, `Model.atoms.ts:246,255`, `access/web/src/Session.atoms.ts:361`, `ui/src/Theme.tsx:54`, `ContentWidth.atoms.ts:28`, `review/src/internal/atoms/regionTable.ts:80,113,453`, `UploadStep.screen.tsx:174`, `ReviewDraft.atoms.ts:601,661`, the vendored data grid) | released when the atom unmounts |
| Effect timers in atoms (`Api.atoms.ts:174-187` `keepFor`) | `Effect.runFork(Effect.sleep…)`, interrupted in `letGo` | released |
| Raw timers | `review/src/internal/parts.tsx:191` (`stopTimer`), `ReviewStep.screen.tsx:449` (`setTimeout` to remove a focus listener; it runs regardless), and `requestAnimationFrame` in 6 places | small; not scoped |
| Browser OTLP exporters (`Otlp.layer.ts:50`) | `Scope.make()` that nothing closes, and a `visibilitychange` listener never removed | page lifetime, on purpose |
| `appRuntime` (`web/lib/Api.runtime.ts:64`), `client/src/Http.runtime.ts:19`, `Catalog.runtime.ts:72` | never disposed. No `import.meta.hot.dispose` anywhere, so a Vite HMR re-run of `Api.runtime.ts` in development builds a second runtime, which means a second DevTools socket and a second model WebSocket | page lifetime; dev HMR leaks |
| Model WebSocket (`web/lib/Models.runtime.ts:87-91`) | in `appRuntime`'s layer | page lifetime |
| CSV/XLSX reading | the whole `file.arrayBuffer()` (`spreadsheet/read.ts:210`), with no stream or reader to release; the Web Worker's `terminate` ends it | released by terminate |
| CLI | `Layer.build(services)` + `Effect.scoped` + `BunRuntime.runMain` (`bin.main.ts:38-50`) | runMain interrupts on SIGINT and finalizers run |
| D1 test layer (`drivers/d1/src/D1.test-layer.ts:107-113`) | `acquireRelease(getPlatformProxy, dispose)` | released |
| Test app (`test/server/support/app.ts:372-374`, `Telemetry.test.ts:100-121`, `RequestTelemetry.test.ts:53-75`) | `acquireRelease(served, dispose)` | released |
| `DrainableWorker.ts` (`foundation/modeling/utils/src/DrainableWorker.ts:83-97`) | `acquireRelease(TxQueue, shutdown)` + `forkScoped`; vendored from beep-effect and **used by nothing in the app** | n/a |
| Saved progress (`review/src/SavedProgress.hook.ts:142,154`) | `runFork(... Effect.ignore)` on its own runtime | a failure is silent (A) |

Net: teardown is sound where it touches the person: Cancel truly stops the worker, the requests and the listeners.
The gaps are an unguarded `Scope.make` per request on the server, HMR runtime duplication in development, and the
nobody-chose-it question of whether a client abort should stop a long write.

---

## 2. Opportunities (ranked)

Gain: P = the person importing, O = whoever operates or debugs. Size S/M/L. Kind: M = mechanical, D = design
decision (Benjamin's).

| # | Location | Today | Primitive | Gain | Size | Kind |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `packages/infra/src/Inventory.stack.ts:226-244`, `server/Telemetry.layer.ts:115-134` | Deployed site Worker exports no app spans, logs or metrics; only the model Worker does | Hand the site Worker the stage's collector as the model Worker gets it (`telemetryFor`), and pass `headers` to `OtlpTracer/OtlpLogger/OtlpMetrics.make` | O: a production bug finally has the app's own trace (which service call, which tenant) | M | D: "same rule, same collector" extended to the site's own spans; cost |
| 2 | `server/Observability.layer.ts:55-60` | Console JSON lines carry no trace id; Workers Logs cannot be joined to a trace | A JSON logger from `Logger.make` reading `options.fiber.cache.span` for `trace_id`/`span_id` (pattern 4) | O: from a log line to its trace in one step | S | M |
| 3 | `catalog/host/src/internal/importConfirm.ts:254-321`, `importTakeBack.ts:154` | Confirm and take-back spans are empty; "nothing written" is silent | `Effect.annotateCurrentSpan({ "import.id", "import.rows", "import.result" })` + `Effect.logInfo` with ids and counts | O: "why did my confirm do nothing" answered from the log; P indirectly | S | M (keys are a small D) |
| 4 | `drivers/openrouter/src/internal/plan.ts:118-140`, `catalog/host/src/Answerer.adapter.ts:37` | Tokens, cost and fallback computed, then dropped | `Metric.counter` × 3 with `Metric.withAttributes`, updated where `ModelAnswered` is made | O: model spend per day per purpose, fallback rate | S | M |
| 5 | `catalog/host/src/internal/importConfirm.ts` | Row outcomes stored, never counted | `Metric.counter("import_rows")` per outcome at commit | O: how messy real files are; what the review saves people | S | M |
| 6 | `client/src/SayError.rules.ts:183`, `Api.atoms.ts:134,174` | Logs on the global runtime, so the browser exporters never see them | run on `appRuntime` (inject a runner) or `Effect.runForkWith(context)` | O: the failures people saw reach the collector with their trace | S | M |
| 7 | `web/lib/Telemetry.layer.ts:46` | Production browser has no logger when telemetry is off | keep a minimal console logger at Warn in production (`Logger.layer([...], { mergeWithExisting: true })` + `References.MinimumLogLevel`) | O: a support screenshot of the console shows something | S | D (what the console shows a person) |
| 8 | `review/src/SavedProgress.hook.ts:142,154`, `ReviewDraft.atoms.ts:187`, `Upload.atoms.ts:459` | `Effect.ignore` / `.catch(() => {})` | `Effect.ignore({ log: "Warn", message: "…" })` | P: indirectly; O: "refresh lost my work" becomes visible | S | M |
| 9 | `server/RequestTelemetry.service.ts:117-152`, `App.layer.ts:234-238` | `Scope.make` per request, closed only on the happy path | `Effect.onExit` around the handler call, or `acquireUseRelease(begin, handle, done)` | O: no exporter fibers left behind on a defect | S | M |
| 10 | `server/Telemetry.layer.ts:151-168` | `http_duration_ms` timed by hand with two `Clock` reads | keep (it needs the status), but add a `http.route` to the 429 log and a `rate_limited` counter at `AddressLimit.service.ts:110` | O: abuse visible as a rate | S | M |
| 11 | Every span name | `imports.commit`, `Imports.commit`, `upload.program`, `readCsv` mixed | a `span-names` law: `Effect.fn("<Context>.<verb>")`, PascalCase context | O: findable spans; dashboards by prefix | M | D (the convention) then M |
| 12 | `drivers/d1/src/D1.service.ts:153,222` | `D1.run`/`D1.batch` without statement names or rows | `withSpan("D1.batch", { attributes: { "db.operation.name", "db.batch.size" } })`; rows read/written from D1 `meta` if `D1Client` exposes it (check) | O: a slow import's slow statement | M | M |
| 13 | `server/Models.service.ts` `usageMember` | Raw `binding.fetch`, no client span, site span not propagated | `Effect.withSpan("Models.forward", { kind: "client" })` + `HttpTraceContext.toHeaders(span)` onto the forwarded request (v4 `http/HttpTraceContext.ts:44`) | O: page → site → model Worker as one trace | S | M |
| 14 | `server/Telemetry.layer.ts:118-124`, `apps/model/src/Telemetry.layer.ts` | Resource has no `service.version` | `resource.serviceVersion` from a build-time sha (`import.meta.env`) | O: "since which deploy" | S | M |
| 15 | `server/Telemetry.layer.ts:87`, `RequestTelemetry.service.ts:97` | 30 s back-off is silent | `Effect.logWarning` once per miss + `telemetry_dropped` counter; `onDrop` in exporter options | O: "why is Grafana empty" answered | S | M |
| 16 | `drivers/better-auth/src/BetterAuth.service.ts` options | Better Auth's own log bypasses the Effect logger | its `logger: { log(level, message, ...args) }` option bridged to `Effect.logWithLevel` on the isolate's context (check option shape) | O: auth errors in the same JSON with tenant annotations | S | M |
| 17 | `access/host` sign-in and people routes | No auth event logs | `Effect.logInfo("Signed in")` with actor ids only, refusal reason codes | O: account issues, brute force | S | D (which events, retention) |
| 18 | `server/Models.service.ts:224`, `plan.ts` | `DayUsedUp` and fallbacks silent | `logInfo` + counters `ai_allowance_refused`, `ai_answers{answered_by}` | O: allowance tuning (40 a day) | S | M |
| 19 | `plan.ts:99` `ai.detail` | Provider text in the log, up to 300 chars | keep the error tag; drop or redact the message; put the text on the span only in development | O: no row content in a log | S | D (PII) |
| 20 | `web/lib/Otlp.layer.ts:41-48,55` | Last browser batch can be cut off at page close | `FetchHttpClient.RequestInit` `{ keepalive: true }` for the exporters' client; listen to `pagehide` too | O: the trace of the click that closed the tab | S | M |
| 21 | `catalog/web/src/internal/reader.worker.ts:102` | Reader spans lost (default runtime in the Web Worker) | return the read's timing (rows, ms) in the `Done` message and record it on `upload.program`'s span | O: "the file took 9 s to read" seen | S | M |
| 22 | Upload server path `importUploads.ts:66-218` | spans without attributes | annotate `import.id`, `upload.seq`, `upload.rows`; `upload_rows` histogram at finish | O: chunk failures pinpointed | S | M |
| 23 | Server spans of refused requests | a 403/429 or a `DayUsedUp` span looks fine | `Effect.annotateCurrentSpan("app.refused", tag)` in the refusal paths (or `error.type` per OTel) | O: refusals filterable | S | M |
| 24 | `server/Telemetry.layer.ts:128` | cumulative metrics, one series per isolate | `temporality: "delta"` and drop `service.instance.id` from metric resources (check histogram reset semantics) | O: cheaper series, simpler sums | M | D (vendor's preference) |
| 25 | CLI `bin.main.ts` | no log level, 207 spans to nowhere | `GlobalFlag.LogLevel` (`--log-level`), DevTools when `EFFECT_DEVTOOLS_URL` set, like the tests | O: debugging a slow `bun run check` | S | M |
| 26 | `apps/model/src` | no Logger/level/ErrorReporter; default console format | reuse the site's `Observability.layer` (format, level, `logReporter`) through the model Worker's ConfigProvider | O: one log format across both Workers | M | M |
| 27 | `web/lib/Api.runtime.ts:64` | no HMR disposal | `import.meta.hot?.dispose(() => appRuntime.dispose())` | dev only: no duplicate DevTools/WebSocket after an edit | S | M |
| 28 | `worker.main.ts:80` | whether a client abort stops work is unstated | state it: keep the confirm uninterruptible; make long reads (`Items.page`, search) `Effect.interruptible` | O: CPU saved on abandoned searches | S | D |
| 29 | Sampling | none in Effect or Cloudflare | Cloudflare `head_sampling_rate` per stage; Effect spans follow `traceparent`'s `sampled` | O: cost | S | D |
| 30 | `docs/standards/config-and-logs.md` (status: draft) | standard with manual checks | promote, with the laws in §3 and a test per check | O: rules that hold | M | D |

---

## 3. Patterns worth a rule

Each pattern below gives the bad shape, the good shape (v4-verified, repo import style), a law that could hold it, and
skill guidance.

### P1. A span names its context and verb, and carries what it decided

Law `span-names` (syntax tree): `Effect.fn("X")` and `withSpan("X")` must match `^[A-Z][A-Za-z]+(\.[A-Z]?[a-z][A-Za-z]*)+$`,
and an `Effect.fn` with no name is refused outside a router or handler builder. Skill: "name it `Context.verb`; put
ids and counts on it, never names".

```ts
// bad: lowercase context, nothing about the outcome
const commit = Effect.fn("imports.commit")(function* (write: ConfirmWrite) { /* … */ })
// good
import * as Effect from "effect/Effect"
const commit = Effect.fn("Imports.commit")(function* (write: ConfirmWrite): Effect.fn.Return<Confirmed, D1Error> {
  yield* Effect.annotateCurrentSpan({ "import.id": write.draft, "import.rows": write.plan.rows.length })
  const result = yield* writeBatch(write)
  yield* Effect.annotateCurrentSpan("import.result", result._tag)
  return result
})
```

### P2. A swallowed failure says so

Law `quiet-swallow`: refuse a bare `Effect.ignore`, `.catch(() => {})` and `Effect.orElseSucceed` in `src` unless a
`log` option or an `Effect.log*` sits in the same pipe; named exceptions in the law's source. Skill: "ignore with a
level and a sentence".

```ts
// bad
browserRuntime.runFork(saveFile(scope, file).pipe(Effect.ignore))
// good (Effect.ts:4610, options { log, message })
import * as Effect from "effect/Effect"
browserRuntime.runFork(
  saveFile(scope, file).pipe(Effect.ignore({ log: "Warn", message: "Saved progress: the file could not be kept" }))
)
```

### P3. A number the app computes once is a metric, declared once, with bounded attributes

Law `metric-attributes`: `Metric.counter`/`histogram`/`timer` only at module level, names in snake_case with a unit
suffix for durations, and `Metric.withAttributes` keys from a fixed `LiteralKit`; no id-valued attribute. Skill:
"`Effect.track*` before a hand-timed `Clock`; outcomes as one counter with an attribute, not one counter each".

```ts
// bad: tokens computed, then dropped; or timed by hand
const started = yield* Clock.currentTimeMillis
// good
import * as Effect from "effect/Effect"
import * as Metric from "effect/Metric"
export const aiTokens = Metric.counter("ai_tokens", { description: "Model tokens, by direction", incremental: true })
export const aiCall = Metric.timer("ai_call_duration", { description: "One model call, all attempts" })
const counted = (answered: ModelAnswered) =>
  Effect.all([
    Metric.update(Metric.withAttributes(aiTokens, { direction: "input" }), answered.usage.inputTokens),
    Metric.update(Metric.withAttributes(aiTokens, { direction: "output" }), answered.usage.outputTokens)
  ], { concurrency: 1, discard: true })
const ask = generate.pipe(Effect.trackDuration(aiCall), Effect.tap((a) => counted(a.answered)))
```

### P4. A log line carries its trace

No law: one logger, held by a test ("a JSON line inside a request names the request's trace id"). Skill: "use the
app's logger; never build a second console logger".

```ts
// bad: loggers.json = Logger.consoleJson: annotations, spans and fiberId, but no trace id
// good (Logger.ts:71-74 `log(options)`, :109-115 Options carries the fiber; `fiber.cache.span` as OtlpLogger reads it)
import * as Logger from "effect/Logger"
const traced = Logger.make((options) => {
  const line = Logger.formatStructured.log(options)
  const span = options.fiber.cache.span
  return span === undefined ? line : { ...line, trace_id: span.traceId, span_id: span.spanId }
})
/** One object per line (Workers Logs indexes logged objects), joined to its trace. */
export const consoleStructuredTraced = Logger.withConsoleLog(traced)
```
(The `=== undefined` would need the defaults law's view: `O.fromUndefinedOr(options.fiber.cache.span)` plus `O.match`
is the compliant spelling. Whether Workers Logs indexes a logged object as it does a JSON line should be checked
once on `bun run dev`.)

### P5. A scope opened by hand closes on every exit

Law `hand-scopes`: `Scope.make()` in `src` only in files the law names (today `RequestTelemetry.service.ts` and
`Otlp.layer.ts`, each with its reason), and there `Scope.close` must sit in an `onExit`, `ensuring` or the release of
an `acquireUseRelease`. Skill: "prefer `Effect.acquireUseRelease`; `Scope.make` is a per-request exporter's tool".

```ts
// bad: closed only when the answer comes back
const scope = yield* telemetry.begin
const response = yield* Effect.promise(() => handler(request, scope.context))
yield* options.afterAnswer(scope.done)
// good
import * as Effect from "effect/Effect"
const response = yield* Effect.acquireUseRelease(
  telemetry.begin,
  (scope) => Effect.promise(() => handler(request, scope.context)),
  (scope) => options.afterAnswer(scope.done)
)
```

### P6. The browser runs effects on its runtime, not the global one

Law `global-run`: in `src/web` and `packages/*/web` and `packages/client`, refuse `Effect.runFork`,
`Effect.runPromise` and `Effect.runSync` (the global runtime). Only `runtime.run*` from the app's runtime passes, plus
the named exception for the reader Web Worker. Skill: "the logger and tracer are the runtime's; a global run loses
both".

```ts
// bad (SayError.rules.ts:183): default logger, no tracer, never exported
Effect.runFork(logOnce(error))
// good: the binding the catalog already uses (Catalog.runtime.ts:105-115)
import * as Effect from "effect/Effect"
catalogRuntime().runFork(logOnce(error).pipe(Effect.annotateLogs({ "page.path": window.location.pathname })))
```

### P7. An outcome the person could ask about is logged once, by ids

Law: none mechanical. A check: `annotateLogs`/`annotateCurrentSpan` keys come from one `LogKeys` LiteralKit in
`@inventory/kernel` (ids, counts, tags), so a name or an email cannot be a key. Skill: "confirm, take-back, allowance
used up, a fallback answer, a refusal: one Info line with ids and counts".

```ts
// bad: a confirm that wrote nothing returns quietly
return O.match(A.head(open), { onNone: () => confirmClosed, onSome: (row) => confirmMoved(row.revision) })
// good
import * as Effect from "effect/Effect"
yield* Effect.logInfo("Confirm wrote nothing").pipe(
  Effect.annotateLogs({ "import.id": write.draft, "import.result": result._tag, "import.revision": write.expected })
)
```

### P8. On Workers, I/O-holding resources are per request and finished under `waitUntil`

This is already the repo's rule, written as a comment (`RequestTelemetry.service.ts:2-17`, `Observability.layer.ts:34-40`).
A law could hold its shape: no module-level `let` or `const` in `src/server` holding a connection, socket, client
or exporter (a number is fine: `collectorMissedAt`); a `Layer` that builds an exporter must be in a file that also
references `waitUntil` or `afterAnswer`. Skill: copy the measured reason into the skill's Worker section, so an agent
does not "fix" the per-request build into a shared one.

---

## 4. Skill surface

**How skills are kept here.**
- Skills live in `.agents/skills/` and are symlinked into `.claude/skills/` and `.codex/skills/` (`docs/agents.md`
  "Skills", `.agents/skills/README.md`).
- `effect-first-development` is one of the skills "copied as they stand" from beep-effect at commit `ef2886e94dd`.
  Its beep-effect paths are "corrected as this repository takes on that layout", and where it disagrees with
  `CLAUDE.md`, `CLAUDE.md` wins.
- No generator writes it. The one generated piece in the set is `schema-first-development/references/schema-index/`
  (`bun run beep schema-idioms index --write`).
- The adaptation convention, set by the ontology skills, is additive so the copies stay comparable with upstream: an
  "In this repository" section, a `> Here:` line on a step that does not apply, and repo-owned reference files.
- `create-beep-app` made the repository with the `telemetry` module (`beep.json` `"modules": [..., "telemetry"]`), so
  the starter also owns a first version of these layers and of `config-and-logs.md`. Whether fixes go back to the
  starter is a question (§5).

**Where observability guidance lives today.**
- `docs/standards/config-and-logs.md` (`status: draft`), the only binding text. Its sections are Settings, Logs,
  Failures, Traces and "Teardown is honest", each with a manual "Check:".
- `docs/standards/engineering.md:114`, one line pointing at it. `docs/operations.md` "Where a stage's telemetry goes"
  and "Logs". `docs/commands.md:47` (`bun run telemetry`).
- The layers' own header comments, which carry the measured reasons.
- The skill. `SKILL.md` law 17 (named `Effect.fn`), 18 (spans, logs and metrics "from the start"), 25 to 30
  (runtime boundary, `tryPromise`, scoped resources, retry, timeout), 34 (Redacted), 56 (`Cause.pretty`).
  `references/observability-runtime.md` examples 10-17. Example 10 names a `*.instruments.ts` catalog and
  `beep.outcome`, neither of which exists here: there is no such kind in `Laws/Kinds.schema.ts`, so `laws
  block-files` would refuse the file it suggests.
- Laws: none of the 30 `Laws/*.check.ts` reads logs, spans, metrics or scopes. The type-check refuses `console`
  (`globalConsole`) and asks for spans (`effectFn: ["span", …]`).

**Candidate shapes.**

| Shape | What | Fits the conventions | Tradeoff |
| --- | --- | --- | --- |
| (a) Edit `effect-first-development/SKILL.md` and example 10 in place | add laws 60+ and correct `instruments.ts` | Breaks "as they stand": the copy stops being comparable with beep-effect's | Smallest reach. The next re-copy from beep-effect overwrites it or conflicts |
| (b) Add `references/observability-here.md` under the skill, linked from a new "In this repository" section; a `> Here:` line on example 10 | the Worker rules (P8), log keys (P7), metric kinds (P3), runtime runs (P6), teardown (P5) | Matches the ontology skills' additive adaptation; upstream text stays comparable | Two places to read; the upstream example stays wrong but flagged |
| (c) Promote `docs/standards/config-and-logs.md` from draft, each rule with a law (`span-names`, `quiet-swallow`, `global-run`, `hand-scopes`, `metric-attributes`) and a hook entry like `idioms.sh` | binding rules with checks, as every other standard here | `CLAUDE.md`: standards bind and skills lose to them; every recent rule (no-throw, idioms, collections) went this way, with exemptions in the law's source and Benjamin deciding each | Each law is a decision with its exception list, and the existing sites must be fixed first (the laws have no ledger by recent practice) |
| (d) A new repo-owned `observability` skill | a procedure: "add a span, a metric, a log line; verify in `bun run telemetry`" | Allowed (`in-your-own-words` and `create-beep-app` are non-beep-effect skills), with a row in `docs/agents.md` | One more skill to route, and it overlaps (b) and (c). Worth it only if there is a procedure (Grafana queries, the local stack) to carry |

Recommendation: (c) for the rules, (b) for the how-to and the measured Worker facts. Leave the vendored text
untouched.

---

## 5. Open questions only the owner can decide

1. **Sink and vendor.** Production has no collector named (`TELEMETRY_COLLECTOR_URL` unset). Which collector:
   Grafana Cloud OTLP, Honeycomb, a self-hosted LGTM, or Cloudflare's dashboard only? This decides whether #1 ships.
2. **Should the site Worker's own spans, logs and metrics leave a deployed stage?** Today only the model Worker's
   and Cloudflare's own do (decided 2026-11-26, "Same rule, same collector"). Extending it to the site Worker means
   up to 3 extra subrequests and some CPU per request.
3. **What the browser exports in production.** Page paths carry import ids. `sayError`'s raw failure carries
   request URLs. The relay is same-origin and capped at 1 MiB. On, off, or errors only?
4. **Sampling.** All spans or a head rate, per stage. Cloudflare `head_sampling_rate` and the Effect side should agree.
5. **Retention.** How long logs and traces are kept at the collector, and whether import ids and tenant ids may stay
   that long.
6. **PII in logs.** May `ai.detail` (provider text that can echo row content) stay in production logs? Which auth
   events are logged (sign-in success, failure, role change), and with which ids?
7. **Cost on Workers.** Per-request exporter builds, subrequests, and the metric series per isolate: cumulative per
   isolate, as now, or delta without an instance id.
8. **Metric file kind.** Do metrics get a kind (`.metrics.ts`) in `Laws/Kinds.schema.ts`, or live in the `.layer.ts`
   or `.service.ts` that updates them?
9. **Client abort.** Should a client that leaves stop a running search or page read (interruptible), while the
   confirm stays uninterruptible?
10. **Upstream.** Do fixes to the telemetry module (#1, #2, #9, #14) go back into `create-beep-app`'s telemetry
    module, and the skill guidance into beep-effect, or stay here?
11. **Browser console in production** (#7). Should a person's console show warnings and errors when telemetry is off?
