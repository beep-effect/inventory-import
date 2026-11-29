---
type: Research
title: "Effect 4 logging, metrics, OTLP export and devtools"
description: "Logger, LogLevel, Metric, Tracer, effect/observability and effect/devtools as an application uses them, with the flush and teardown facts for a Worker, a browser, a CLI and a test."
from: explorations/observability
---

# 02: Effect v4 logging, metrics, tracing export, devtools: distilled from source

Source: the Effect checkout (`packages/effect/`) at `ddc5b589c6`
(2026-11-29), package version **4.1.7** (`package.json:4`), the same version the
inventory-import catalog pins (`package.json:163` of the repo). In this report `src/` and `test/`
mean `packages/effect/src/` and `packages/effect/test/`. Every `file:line` was read in this checkout.
Claims about the Cloudflare/browser runtimes that the Effect source does not settle are marked
**[runtime, not verified]**.

## 0. Module paths (import style)

The package exports map has `"./*": "./src/*.ts"` plus folder barrels, and no `unstable/` folder
(it moved to the top level). Per `docs/standards/effect-imports.md`, import each module whole from
its own path:

```ts
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as LogLevel from "effect/LogLevel"
import * as References from "effect/References"
import * as Metric from "effect/Metric"
import * as Tracer from "effect/Tracer"
import * as Scope from "effect/Scope"
import * as Otlp from "effect/observability/Otlp"
import * as OtlpExporter from "effect/observability/OtlpExporter"     // Flusher
import * as OtlpTracer from "effect/observability/OtlpTracer"
import * as OtlpLogger from "effect/observability/OtlpLogger"
import * as OtlpMetrics from "effect/observability/OtlpMetrics"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as OtlpProxy from "effect/observability/OtlpProxy"
import * as PrometheusMetrics from "effect/observability/PrometheusMetrics"
import * as DevTools from "effect/devtools/DevTools"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
```

The upstream tests and JSDoc use barrels (`import { Otlp } from "effect/observability"`,
`test/observability/OtlpConfig.test.ts:4`). That is the form the repo standard bans; rewrite it on
port. Every observability and devtools module is tagged `@stability unstable` (for example
`src/observability/OtlpExporter.ts:9`, `src/devtools/DevTools.ts:10`). Logger, Metric and Tracer
are `stable`.

---

## 1. Logger / LogLevel / log parts of Effect and References

### 1.1 The v4 model

A `Logger<Message, Output>` is just `{ log(options): Output }` (`src/Logger.ts:71-74`), where
`Options` = `{ message, logLevel, cause, fiber, date }` (`src/Logger.ts:109-115`). Annotations
and log spans are **not** in `Options`: a logger reads them from the fiber
(`fiber.getRef(CurrentLogAnnotations)`, `src/Logger.ts:645-651`). The active loggers are one
`Context.Reference<ReadonlySet<Logger>>`, `Logger.CurrentLoggers` (`src/Logger.ts:172`), whose
default is **`new Set([defaultLogger, tracerLogger])`** (`src/internal/effect.ts:6663-6667`).
Emitting a log (`src/internal/effect.ts:6762-6803`) does this in order: pull any `Cause`
arguments out of the message, drop the call if `MinimumLogLevel > level` (`:6784`), then call
every logger in the set **synchronously in the logging fiber** (`:6791-6799`). A logger that
throws makes the log effect die (`src/Logger.ts:482`; `test/Logger.test.ts:272-294`). There is no
`FiberRef`, no `Logger.replace` or `Logger.add`, and no `HashSet` of loggers.

### 1.2 Emit a structured log

| API | Signature | file:line |
|---|---|---|
| `Effect.log` | `(...message: ReadonlyArray<any>) => Effect<void>` (level from `References.CurrentLogLevel`, default `"Info"`) | `src/Effect.ts:15416` |
| `Effect.logFatal/logError/logWarning/logInfo/logDebug/logTrace` | same | `src/Effect.ts:15443, 15495, 15469, 15521, 15551, 15581` |
| `Effect.logWithLevel` | `(level?: Severity) => (...message) => Effect<void>` | `src/Effect.ts:15386` |

Pass a `Cause` among the arguments to attach it: it is removed from `message` and becomes
`options.cause` (`src/internal/effect.ts:6766-6781`). The level names are strings:
`"All" | "Fatal" | "Error" | "Warn" | "Info" | "Debug" | "Trace" | "None"` (`src/LogLevel.ts:69`).
The level is **`"Warn"`, not `"Warning"`**, even though the function is called `logWarning`.

### 1.3 Shape the output

Formatters return a value. The `console*` loggers write it.

| Export | What it emits | file:line |
|---|---|---|
| `Logger.make(log)` | custom | `src/Logger.ts:506` |
| `Logger.map(self, f)` | transform the output | `src/Logger.ts:236` |
| `Logger.defaultLogger` | `[hh:mm:ss.mmm] INFO (#id) span=Nms: ...msg, annotations{}` to `console.log` | `src/Logger.ts:525`, impl `src/internal/effect.ts:7021-7040` |
| `Logger.formatSimple` / `formatLogFmt` | `timestamp=… level=INFO fiber=#1 message=…` string | `src/Logger.ts:561, 597` |
| `Logger.formatStructured` | `{ level, fiberId, timestamp, message, cause, annotations, spans }` | `src/Logger.ts:633-668` |
| `Logger.formatJson` | `formatStructured` passed through `Formatter.formatJson` (one line) | `src/Logger.ts:704` |
| `Logger.withConsoleLog / withConsoleError / withLeveledConsole` | send a formatter's output to the `Console` reference | `src/Logger.ts:286, 331, 387` |
| `Logger.consoleLogFmt / consoleStructured / consoleJson` | prebuilt `withConsoleLog(format*)` | `src/Logger.ts:968, 994, 1018` |
| `Logger.consolePretty({ colors?, formatDate?, mode?: "browser"\|"tty"\|"auto" })` | groups and colours | `src/Logger.ts:849`; auto-detect `src/internal/effect.ts:6853-6867` |
| `Logger.consolePrettyTty / consolePrettyBrowser` | force one mode | `src/Logger.ts:940, 887` |
| `Logger.tracerLogger` | records each log as an **event on the current span** with `effect.fiberId` and `effect.logLevel` (plus `effect.cause`) attributes; no-op with no span, an ExternalSpan or an ended span | `src/Logger.ts:1051`, impl `src/internal/effect.ts:7043-7062` |
| `Logger.batched(self, { window, flush })` | `Effect<Logger, never, Scope>`: buffers, flushes every `window` from a `forkDetach` fiber, final flush in a scope finalizer | `src/Logger.ts:745-798` (finalizer `:786-789`) |
| `Logger.toFile(self, path, { batchWindow? = 1000ms })` | `batched` writing to a file; needs `FileSystem` and `Scope` | `src/Logger.ts:1174-1205` |
| `Logger.LogToStderr` (Reference, default false) | the default logger and the TTY pretty logger use `console.error` | `src/Logger.ts:196` |

All console loggers read `fiber.getRef(ConsoleRef)`. `ConsoleRef` **is** `Console.Console`
(`src/internal/effect.ts:6621-6624`, `src/Console.ts:86`), so `TestConsole` captures them.

### 1.4 Install loggers: replace or add

| API | Effect | file:line |
|---|---|---|
| `Logger.layer(loggers, { mergeWithExisting? })` | **REPLACES** the set by default. Elements may be `Effect<Logger>` (such as `batched`); their `Scope` is the layer's | `src/Logger.ts:1084-1106` (`:1100`) |
| `Effect.withLogger(logger)` | **ADDS** to the current set | `src/Effect.ts:15613-15629` |
| `OtlpLogger.layer(...)` | **ADDS**: `mergeWithExisting` defaults to `true` | `src/observability/OtlpLogger.ts:153-155` |
| `Otlp.layer({ loggerMergeWithExisting })` | passes it through; undefined means add | `src/observability/Otlp.ts:43-…` |

### 1.5 Filter by level

- `References.MinimumLogLevel: Context.Reference<LogLevel>`, default **`"Info"`**
  (`src/References.ts:361`; default `src/internal/fiberCachedKeys.ts:54`). So `Effect.logDebug`
  is **dropped by default**.
- `References.CurrentLogLevel: Reference<Severity>`, default `"Info"`. It is the level of a bare
  `Effect.log` (`src/References.ts:234`; `src/internal/fiberCachedKeys.ts:51`).
- `LogLevel.isEnabled(level): Effect<boolean>` (`src/LogLevel.ts:395-396`) lets you guard
  expensive message building.
- `References.UnhandledLogLevel`, default `"Error"` (`src/References.ts:591`). Providing
  `undefined` silences the runtime's reports of unhandled failures.
- Static: `Layer.succeed(References.MinimumLogLevel, "Debug")`. Per request or per region:
  `Effect.provideService(References.MinimumLogLevel, "Debug")` (JSDoc idiom
  `src/Effect.ts:15375, 15540`). **There is no `Logger.minimumLogLevel` or
  `Logger.withMinimumLogLevel` in v4** (grep finds 0 hits).
- CLI: `GlobalFlag.LogLevel` gives a built-in `--log-level` (`src/cli/GlobalFlag.ts:263-272`).

### 1.6 Attach context

| API | Signature / behaviour | file:line |
|---|---|---|
| `Effect.annotateLogs(key, value)` / `(record)` | adds to `CurrentLogAnnotations` for the wrapped effect | `src/Effect.ts:15700` |
| `Effect.annotateLogsScoped(key, value)` | `Effect<void, never, Scope>`: sets the annotation on the fiber until the scope closes, then restores the previous value | `src/Effect.ts:15774`; impl `src/internal/effect.ts:6675-6706` |
| `Effect.withLogSpan(label)` | prepends `[label, now]` to `CurrentLogSpans`; loggers print `label=Nms` | `src/Effect.ts:15815-15826` |
| `References.CurrentLogAnnotations` / `CurrentLogSpans` | the raw references | `src/References.ts:193, 300` |
| Trace correlation | `tracerLogger` (default) turns logs into span events. `OtlpLogger` stamps `traceId`/`spanId` from the nearest propagating span (`src/observability/OtlpLogger.ts:292-296`) and log spans as `effect.log_span.<label>` (`:267-271`). The console formatters do **not** print a trace id; add it yourself via `annotateLogs` or a `Logger.make` that reads `fiber.currentSpan…` | |

---

## 2. Metric

### 2.1 The v4 model

A `Metric<Input, State>` is a **description** (`id`, `type`, `description`, `attributes`), plus
`updateUnsafe`/`modifyUnsafe`/`valueUnsafe` that take a `Context` (`src/Metric.ts:113-124`).
The state lives in a `MetricRegistry`, a plain `Map<string, Metadata>` held in a
`Context.Reference` (`src/Metric.ts:1636, 1665-1668`). The series key is the id plus the merged
static and contextual attributes (`src/Metric.ts:1745-1755`). A Reference's `defaultValue` is
computed **once and cached on the Reference object** (`src/Context.ts:1128-1135`). So the
default registry is **one module-global Map per JS realm (isolate)**, shared by every
fiber and runtime in it. Tests isolate it with `Effect.provideService(Metric.MetricRegistry, new Map())`
(JSDoc `src/Metric.ts:101`). Types: `"Counter" | "Frequency" | "Gauge" | "Histogram" | "Summary"`.

### 2.2 Define and record

| API | Signature (abridged) | file:line |
|---|---|---|
| `Metric.counter(name, { description?, attributes?, bigint?, incremental? })` | `Counter<number \| bigint>`; `update` adds the delta; `incremental: true` ignores negatives | `src/Metric.ts:2156` |
| `Metric.gauge(name, opts)` | `update` sets, `modify` adds | `src/Metric.ts:2243`; semantics JSDoc `:2680-2700` |
| `Metric.frequency(name, { preregisteredWords? })` | counts occurrences per string | `src/Metric.ts:2338` |
| `Metric.histogram(name, { boundaries })` | | `src/Metric.ts:2418` |
| `Metric.summary(name, { maxAge, maxSize, quantiles })` | timestamps each observation from the Clock | `src/Metric.ts:2495-2507` |
| `Metric.timer(name, { boundaries? })` | `Histogram<Duration>` in ms with a `time_unit` attribute; default exponential(0.5, ×2, 35) boundaries | `src/Metric.ts:2602-2613` |
| `Metric.linearBoundaries / exponentialBoundaries / boundariesFromIterable` | | `src/Metric.ts:3393, 3420, 3367` |
| `Metric.update(m, input)` / `Metric.modify(m, input)` | `Effect<void>` | `src/Metric.ts:2777, 2714` |
| `Metric.value(m)` | `Effect<State>` | `src/Metric.ts:2663` |
| `Metric.withAttributes(m, attrs)` | new metric with extra attributes | `src/Metric.ts:3088-3099` |
| `Metric.mapInput / withConstantInput` | adapt the input | `src/Metric.ts:2965, 3022` |
| `Metric.CurrentMetricAttributes` (Reference) | contextual attributes merged into **every** metric update in scope (per-request labels) | `src/Metric.ts:1623` |
| `Effect.track(metric, f?)`, `trackSuccesses`, `trackErrors`, `trackDefects`, `trackDuration` | wire an effect's Exit, value, error, defect or duration into a metric | `src/Effect.ts:15879, 15955, 16033, 16112, 16183` |
| `Metric.enableRuntimeMetricsLayer / disableRuntimeMetricsLayer` | fiber runtime metrics | `src/Metric.ts:3593, 3633` |

### 2.3 Read and export

`Metric.snapshot: Effect<ReadonlyArray<Snapshot>>` (`src/Metric.ts:3148`),
`Metric.snapshotUnsafe(context)` (`:3277`), `Metric.dump: Effect<string>` (`:3208`). Every
exporter (OTLP, Prometheus, DevTools) calls `snapshotUnsafe` on the context **it was built in**
(`src/observability/OtlpMetrics.ts:127`, `src/observability/PrometheusMetrics.ts:133`,
`src/devtools/DevToolsClient.ts` `toMetricsSnapshot`). It sees the registry of its build
context, normally the global one.

---

## 3. Tracer (briefly)

- `Tracer.Tracer` is a `Context.Reference` whose default is `nativeTracer`, which makes in-memory
  `NativeSpan`s and **exports nothing** (`src/Tracer.ts:672-692`). An exporter replaces the reference.
- `Span` has `end(endTime, exit)`, `attribute`, `event`, `addLinks` and a `status` of `Started`
  or `Ended` (the `Ended` status carries the `exit`) (`src/Tracer.ts:95-103, 402-418`). An ended
  span ignores every mutation (`src/Tracer.ts:769-793`).
- Create spans with `Effect.withSpan(name, options?)` (`src/Effect.ts:9076`),
  `Effect.fn("name")(function*…)` (named form = a span per call, `src/Effect.ts:15314`, JSDoc
  `:15199-15210`), `useSpan` (`:9051`), `makeSpan`/`makeSpanScoped` (`:8990, 9021`),
  `withSpanScoped` (ends at scope close, `:9118`) and `withParentSpan` (`:9153`).
  `SpanOptionsNoTrace` = `{ attributes, links, parent, root, annotations, kind, sampled, level }`
  (`src/Tracer.ts:274-283`).
- Annotate: `Effect.annotateCurrentSpan(key, value | record)`, a no-op if the span has ended
  (`src/Effect.ts:8784`; `src/internal/effect.ts:6398-6414`). `Effect.annotateSpans` adds
  attributes to **every span created** inside (`src/Effect.ts:8736`;
  `src/internal/effect.ts:6375-6395`, applied at `:6169-6171`).
- Links: `Effect.linkSpans(span | spans, attrs?)` adds links to spans created inside
  (`src/Effect.ts:8952`). `Tracer.externalSpan({ spanId, traceId, sampled? })` adopts an incoming
  trace (`src/Tracer.ts:531-544`).
- Ending: `useSpan` registers `onExitUnsafe(fiber, exit => endSpan(span, exit, …))`
  (`src/internal/effect.ts:6307-6313`). The **Exit of the wrapped effect** becomes `status.exit`
  (`:6272-6280`).
- OTLP mapping of that Exit (`src/observability/OtlpTracer.ts:430-473`): Success gives status
  `Unset`. Interrupt-only gives `Unset` plus attribute `effect.fiber.interrupted=true` (`:434-440`).
  Anything else gives `Error` with the first pretty error's message (`:446`), plus one `exception`
  event (`exception.type/message/stacktrace`) per error (`:448-472`).
- Sampling and gating: `References.TracerEnabled` (default true, `src/References.ts:404`),
  `Effect.withTracerEnabled(false)` (`src/Effect.ts:8679`), `Tracer.MinimumTraceLevel` (default
  `"All"`) with `CurrentTraceLevel` (default `"Info"`) (`src/Tracer.ts:600-632`, applied
  `src/internal/effect.ts:6163-6166`), and `Tracer.DisablePropagation` (`src/Tracer.ts:576`).
  `TracerTimingEnabled=false` stamps 0n times (`src/internal/effect.ts:6160`).

---

## 4. observability/*

### 4.1 OtlpExporter: the shared engine (read this first)

`OtlpExporter.make` (`src/observability/OtlpExporter.ts:190-437`) is the one batch exporter
behind traces, logs and metrics. It **requires `Flusher | HttpClient | Scope`** (`:222-226`).

- **Queue**: a `MutableList`. `maxQueueSize` defaults to `max(2048, maxBatchSize)` (`:232-234`);
  on overflow it calls `onDrop(1)` and drops the **new** item (`:425-428`).
- **Batches**: `maxBatchSize` items each, up to `concurrency` exports in flight (default **4**,
  `:235-239`). A full batch starts a worker at once (`:430-431`).
- **Timer**: a forked loop that waits on an `armed` latch and only runs while the queue is
  non-empty, so an idle exporter keeps **no** timer pending (`:176-178, 381-393`).
  **Exception: metrics** (`exportEmpty: true`, `maxBatchSize: "disabled"`) start armed
  (`:308`, `src/observability/OtlpMetrics.ts:398-402`), so the metrics timer **fires every
  interval forever**, idle or not.
- **Retries**: `retryTransient` 3 times, 1 s apart, or `Retry-After` on a 429 (fallback 5 s)
  (`:33-57, 246`). The export request runs with the tracer off (`:321`) and propagation off (`:245`).
- **Failure**: after retries run out it **clears the queue** and **disables the exporter for 60 s**,
  logging `"Disabling exporter for 60 seconds"` once (`:324-336`). Data pushed during the
  cooldown is discarded silently (`push` returns early, `:424`).
- **Teardown**: a single scope finalizer interrupts the timer, then `drain` (sends everything
  queued and awaits in-flight exports) bounded by `Effect.timeoutOption(shutdownTimeout)`, then
  sets `closed`, **clears what is left** and **interrupts in-flight workers** (`:399-416`). Data
  not sent within `shutdownTimeout` (default **3 s** per signal) **is lost**.
- **Gzip**: `compression: "gzip"` uses `HttpClientRequest.compressBody`. Bodies under 1 KB stay
  raw, and it **needs `CompressionStream`** at runtime (`:180-184, 316-318`).

**`OtlpExporter.Flusher`** (`:79-115`) = `{ flush: Effect<void>; register }`. `layerFlusher`
(`:140-161`) is deliberately **one module-level constant**, so traces, logs and metrics in one
layer build share one registry (test `test/observability/OtlpExporter.test.ts:976-1021`).
`flush` drains all registered exporters concurrently, **cannot fail**, has **no timeout** (wrap
it in `Effect.timeoutOption`), and interrupting it stops only the wait (`:85-94`). Every signal
layer (`Otlp.layer*`, `OtlpTracer.layer`, `OtlpLogger.layer`, `OtlpMetrics.layer`) **outputs
`Flusher`** (`src/observability/Otlp.ts:66`, `OtlpTracer.ts:207`, `OtlpLogger.ts:155`,
`OtlpMetrics.ts:432`). Use this primitive for `ctx.waitUntil`.

### 4.2 Otlp (all three signals)

`Otlp.layer(options): Layer<Flusher, never, HttpClient | OtlpSerialization>`
(`src/observability/Otlp.ts:43-145`). It merges `OtlpLogger`, `OtlpMetrics` and `OtlpTracer` at
`${baseUrl}/v1/{logs,metrics,traces}`. Options: `baseUrl`,
`resource { serviceName, serviceVersion, attributes }`, `headers`, `compression`, `maxBatchSize`,
`maxQueueSize`, `concurrency`, `onDrop`, `tracerContext`, `loggerExportInterval`,
`loggerExcludeLogSpans`, `loggerMergeWithExisting`, `metricsExportInterval`,
`metricsTemporality`, `tracerExportInterval`, `tracerSampler { ratio, parentBased }` and
`shutdownTimeout`. Two variants have the serialization baked in: `Otlp.layerJson(...)` and
`Otlp.layerProtobuf(...)`, each `Layer<Flusher, never, HttpClient>` (`:191, 238`).
`Otlp.layerFromConfig(options?)` reads OTEL env vars (`:147-189`).

### 4.3 OtlpTracer / OtlpLogger / OtlpMetrics defaults

| Signal | exportInterval | maxBatchSize | shutdownTimeout | notes | file:line |
|---|---|---|---|---|---|
| traces | **5 s** | 1000 | 3 s | a span is pushed **only when it ends** (`SpanImpl.end` → `export`); a span that never ends is never sent; unsampled spans are skipped. The sampler is parent-based by default, with the ratio applied to the trace id's low bits | `OtlpTracer.ts:105-106, 122, 126, 131, 386-395` |
| logs | **1 s** | 1000 | 3 s | adds to the logger set; record carries annotations, `effect.fiberId`, log spans, `exception.*`, traceId/spanId | `OtlpLogger.ts:89, 93, 106, 154, 260-299` |
| metrics | **10 s** | disabled (one snapshot per export) | 3 s | `temporality` default **`"cumulative"`**; `concurrency: 1`; `exportEmpty: true`. Delta state only advances on a successful export | `OtlpMetrics.ts:109, 398-404` |

Constructors: `OtlpTracer.make(...)` gives `Effect<Tracer, never, Flusher | OtlpSerialization | HttpClient | Scope>`
(`OtlpTracer.ts:50`), and `OtlpTracer.layer` sets `Tracer.Tracer` (`:168-208`). `OtlpLogger.make`
gives `Effect<Logger, …>` (`OtlpLogger.ts:48`). `OtlpMetrics.make` gives `Effect<void, …>` (the
exporter is a side effect, `OtlpMetrics.ts:84`).

### 4.4 OtlpResource / OtlpSerialization

- `OtlpResource.fromConfig(resource?)` (`src/observability/OtlpResource.ts:93-151`) resolves
  `service.name` from the option, then `attributes["service.name"]`, then `OTEL_SERVICE_NAME`,
  then `OTEL_RESOURCE_ATTRIBUTES`. Failing all of those it reads **required**
  `Config.String("OTEL_SERVICE_NAME")` (`:115`) under `Effect.orDie`, so **a layer with no
  service name anywhere dies at build** (test `test/observability/OtlpResource.test.ts:163-170`).
  `telemetry.sdk.language` is `"webjs"` if `window` or `importScripts` exists, else `"nodejs"`
  (`:32, 53`).
- `OtlpSerialization` is a service (`OtlpSerialization.ts:28`). `layerJson` and `layerProtobuf`
  are at `:62, 76`.

### 4.5 layerFromConfig gating (surprise)

Every `*.layerFromConfig` installs an exporter **only if** `OTEL_SDK_DISABLED` is not true **and**
an endpoint is set **and** `OTEL_<SIGNAL>_EXPORTER` lists `otlp`. Otherwise it returns a bare
`OtlpExporter.layerFlusher` (so `Flusher` still resolves; flush is a no-op) (`OtlpTracer.ts:257`, `OtlpLogger.ts:197`, `OtlpMetrics.ts:468`). The
exporter list **defaults to `[]`** (`src/observability/internal/otlpEnv.ts` `exporters`), so
**setting only `OTEL_EXPORTER_OTLP_ENDPOINT` exports nothing**. That differs from the OTel SDK
default (test `test/observability/OtlpConfig.test.ts:122-140`). Other env vars read:
`OTEL_EXPORTER_OTLP[_<SIGNAL>]_{ENDPOINT,HEADERS,COMPRESSION,TIMEOUT}`,
`OTEL_BSP_*`/`OTEL_BLRP_*` (delay, batch size, queue size, timeout), `OTEL_METRIC_EXPORT_INTERVAL`,
`OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE`, and
`OTEL_TRACES_SAMPLER[_ARG]` (`OtlpTracer.ts:261-301`).
Config comes from the current `ConfigProvider`. To feed it a Worker's `env`, use
`ConfigProvider.fromEnv({ env })` (idiom `test/observability/OtlpResource.test.ts:169`).

### 4.6 OtlpProxy (browser to server to collector)

`OtlpProxy.layer({ baseUrl, urls?, headers?, maxBodySize? = 10 MiB, timeout? = 10 s, prefix?, signals? })`
gives `Layer<never, never, HttpRouter | HttpClient>` (`src/observability/OtlpProxy.ts:146-178`).
It mounts `POST {prefix}/v1/{traces,logs,metrics}`, forwards the body unchanged and adds the
server-side `headers` (credentials) last. It accepts only `application/json|x-protobuf` (415
otherwise), returns 413/502/504, never retries or batches, and returns only `content-type` and
`retry-after` (module doc `:1-44`, handler `:231-286`). `layerFromConfig` mounts only the signals
whose endpoint env var is set (`:180-206`). **It is unauthenticated: put auth and rate limiting
in front of it** (`:28-31`). The proxy's own routes are traced unless
`HttpMiddleware.TracerDisabledWhen` excludes them (`:37-41`).

### 4.7 PrometheusMetrics (pull)

`PrometheusMetrics.format(opts?): Effect<string>` (`src/observability/PrometheusMetrics.ts:108`),
`formatUnsafe(context, opts?)` (`:129`), and
`layerHttp({ path? = "/metrics", prefix?, metricNameMapper? }): Layer<never, never, HttpRouter>`
(`:191-208`). It serves text format 0.0.4 from `snapshotUnsafe` of the current context.

---

## 5. devtools/*

- `DevTools.layer(url = "ws://localhost:34437"): Layer<never>` uses `globalThis.WebSocket`
  (`src/devtools/DevTools.ts:66-69`). `layerWebSocket(url)` needs a `Socket.WebSocketConstructor`
  (`:31-36`, for a Node/Bun constructor), and `layerSocket` needs an existing `Socket` (`:22`).
  `layerWebSocketConstructorGlobal` **throws on an options object such as handshake headers**
  (`src/socket/Socket.ts:880-887`).
- **What it needs**: an **outbound WebSocket client** to a devtools **server** listening on
  `ws://localhost:34437` (the VS Code Effect extension or your own `DevToolsServer.run`). The
  client is one piece, `DevToolsClient.make` (`src/devtools/DevToolsClient.ts`):
  - an unbounded request queue, streamed as NDJSON over the socket, which **reconnects every 1 s
    forever** (`Schedule.spaced("1 second")`, `forkDetach`);
  - a **Ping every 3 s** (`forkScoped`);
  - at **layer build it waits up to 1 s** for the first message (`Deferred.await(connected)` with
    `timeoutOption("1 second")`);
  - in the finalizer it sends a final metrics snapshot, then waits for the writer to drain or
    interrupts it.
- It **wraps whichever Tracer is current when the layer is built** (`Effect.tracer`) and mirrors
  span start, event and end to the socket (`makeTracerEffect`, `DevToolsClient.ts`). Build
  DevTools **on top of** the OTLP tracer (`Layer.provide(otlpLayer)`) to get both. Metrics are
  sent only when the server asks (`MetricsRequest`) and once at shutdown.
- `DevToolsServer.run(handle: (client: Client) => Effect)` needs `SocketServer.SocketServer`
  (`src/devtools/DevToolsServer.ts:55-97`). `DevToolsSchema` holds the wire schemas
  (`Request = Ping | Span | SpanEvent | MetricsSnapshot`, `Response = Pong | MetricsRequest`,
  `DevToolsSchema.ts:527, 574`).

---

## 6. Teardown primitives and the flush

| API | Signature | file:line |
|---|---|---|
| `Scope.make(strategy?)` | `Effect<Closeable>`; `Scope.makeUnsafe` | `src/Scope.ts:254, 285` |
| `Scope.addFinalizer(scope, eff)` / `addFinalizerExit` | | `src/Scope.ts:399, 364` |
| `Scope.close(scope, exit)` | runs finalizers (LIFO under sequential) | `src/Scope.ts:523` |
| `Effect.scoped` / `scopedWith` | | `src/Effect.ts:7032, 7077` |
| `Effect.acquireRelease(acquire, release(a, exit), { interruptible? })` | needs `Scope` | `src/Effect.ts:7148` |
| `Effect.addFinalizer(exit => …)` | needs `Scope` | `src/Effect.ts:7340` |
| `Effect.ensuring` / `onExit` / `onError` / `onInterrupt` | | `src/Effect.ts:7383, 7577, 7421, 7987` |
| `Layer.effect(tag, eff)` | **scoped by default**: `Exclude<R, Scope>`. There is no `Layer.scoped`; the finalizers belong to the layer's scope | `src/Layer.ts:1063-1075` |
| `Layer.effectDiscard`, `Layer.buildWithScope(layer, scope)`, `Layer.build` | | `src/Layer.ts:1157, 805, 741` |
| `Effect.provide(eff, layer)` | `scopedWith`: builds the layer, runs `eff`, **closes the layer scope (all exporter drains) before the outer effect completes** | `src/internal/layer.ts:8-20` |
| `ManagedRuntime.make(layer)` → `runPromise`, `dispose()`, `disposeEffect` | the layer lives until disposal | `src/ManagedRuntime.ts:325, 193, 220, 247` |

**Unflushed data on scope close.** `Logger.batched` does a final flush after interrupting its
loop (`src/Logger.ts:786-789`). An OTLP exporter does `drain` bounded by `shutdownTimeout`
(3 s), then drops what is left and interrupts in-flight requests
(`src/observability/OtlpExporter.ts:399-416`). An **unended span is never exported**: closing the
scope does not end spans still running in other fibers. A `withSpanScoped` span ends at its own
scope close.

### 6.1 Worker request pattern the source supports

The response must not wait on export. So keep the telemetry layer's scope open past the handler
and close it, or call `flush`, inside `ctx.waitUntil`:

```ts
// per request: build telemetry in an explicit scope; respond; drain in waitUntil
const handle = (req: Request, env: Env, ctx: ExecutionContext) =>
  Effect.runPromise(Effect.gen(function*() {
    const scope = yield* Scope.make()
    const telemetry = yield* Layer.buildWithScope(TelemetryLive(env), scope)   // Otlp.layerJson + FetchHttpClient.layer
    const exit = yield* Effect.exit(app(req).pipe(Effect.provideContext(telemetry)))
    ctx.waitUntil(Effect.runPromise(Scope.close(scope, exit)))                 // drains ≤ shutdownTimeout per signal
    return yield* exit
  }))
```

Or, with a per-isolate `ManagedRuntime`:
`ctx.waitUntil(runtime.runPromise(OtlpExporter.Flusher.use((f) => f.flush).pipe(Effect.timeoutOption("2 seconds"))))`.
`Flusher` is in the runtime's output because `Otlp.layer*` provides it.

The code above is a sketch: **it was not type-checked or run here**. `Effect.runPromise`, `Scope.make`,
`Layer.buildWithScope`, `Scope.close`, `Effect.exit` and `Flusher` are as cited. Whether `ctx`
is typed `ExecutionContext` depends on the Workers types.

---

## 7. Traps

**v3 names that are gone (0 grep hits in `src/`):** `Logger.replace`, `Logger.add`,
`Logger.addScoped`, `Logger.json`, `Logger.logFmt`, `Logger.pretty`, `Logger.structured`
(they are now `consoleJson`, `consoleLogFmt`, `consolePretty()` and `consoleStructured`, all
installed via `Logger.layer`), `Logger.minimumLogLevel`, `Logger.withMinimumLogLevel` (use
`References.MinimumLogLevel`), `Metric.tagged`/`taggedWithLabels` (use `Metric.withAttributes` or
`Metric.CurrentMetricAttributes`), `Metric.trackDuration` (it is `Effect.trackDuration`),
`Effect.withMetric`, `FiberRef.currentLogLevel` and friends (they are `References.*` now), and
`LogLevel.Warning` objects (levels are string literals). Also gone: the
`@effect/opentelemetry` `NodeSdk`/`WebSdk`. The built-in OTLP lives in
`effect/observability/*` and needs no OTel JS SDK. The exporter still annotates its own warnings
`package: "@effect/opentelemetry"` (`OtlpExporter.ts:333-336`).

**Replace vs add.** `Logger.layer([...])` **replaces** the set, which silently drops
`defaultLogger` **and `tracerLogger`**, so logs stop showing up as span events. Re-include
`Logger.tracerLogger`, or pass `{ mergeWithExisting: true }` (`src/Logger.ts:1100`).
`OtlpLogger`/`Otlp.layer` **add**, so the console default logger keeps printing alongside OTLP.
For JSON-only console plus OTLP:
`Logger.layer([Logger.consoleJson, Logger.tracerLogger])` merged with `Otlp.layer*`.

**Debug logs vanish.** `MinimumLogLevel` defaults to `"Info"`, so `logDebug` and `logTrace` are
no-ops until you provide `"Debug"`.

**Registry is isolate-global.** The default `MetricRegistry` is cached on the Reference
(`src/Context.ts:1130-1134`). In a Worker isolate, counters accumulate across requests and reset
on eviction. Every exporter reads the whole registry. A per-request `OtlpMetrics` with the
default `cumulative` temporality reports isolate-lifetime totals with a **per-request
`startTimeUnixNano`** (set at layer build, `OtlpMetrics.ts:107-108`). That is semantically
wrong; choose `delta`, a per-isolate runtime, or no metrics exporter.

**Unbounded waits.** `Flusher.flush` has no timeout. `Scope.close` of an exporter is bounded by
`shutdownTimeout` per exporter, and the exporters run concurrently only if the scope is
`"parallel"` (test `OtlpExporter.test.ts:310`). With the default sequential scope, three signals
can take up to 3 × 3 s.

**Exporter goes dark for 60 s** after a failed batch, and drops data in that window
(`OtlpExporter.ts:324-331`). A per-isolate exporter that fails once loses a minute of every
request's telemetry in that isolate.

**`layerFromConfig` is off by default** unless `OTEL_<SIGNAL>_EXPORTER=otlp` (section 4.5), and
**dies** with no service name (section 4.4).

**Runtime constraints.**
- Timers: the OTLP and `Logger.batched` loops use `Effect.sleep` (setTimeout) and forked fibers.
  On a Worker, timers do not run in global scope, and work left after the response is
  not guaranteed unless it is inside `waitUntil` **[runtime, not verified]**. So never build an
  exporter layer at module top level; `ManagedRuntime` builds lazily on first `run*`. Close or
  flush inside `waitUntil`.
- The metrics exporter's timer is **always armed** (`exportEmpty`), so a long-lived Worker
  runtime with `OtlpMetrics` keeps a 10 s timer per isolate.
- `HttpClient` must be provided. `FetchHttpClient.layer` uses global `fetch`
  (`src/http/FetchHttpClient.ts:257`). There is no `node:http`.
- Gzip needs `CompressionStream` (Workers and modern browsers have it **[runtime, not verified]**).
- Browser unload: the exporter does not use `keepalive` or `sendBeacon` (0 grep hits). Provide
  `FetchHttpClient.RequestInit` (`src/http/FetchHttpClient.ts:84`) with `{ keepalive: true }`
  for a `pagehide` flush (keepalive's ~64 KB body cap applies **[runtime, not verified]**).
- **DevTools needs an outbound WebSocket to `localhost:34437`.** A deployed Worker cannot reach
  your machine. Building it per request costs **up to 1 s** per build when the server is absent,
  plus forked ping and retry loops. Browser and Bun have `globalThis.WebSocket`. Under
  `wrangler dev`, workerd's WebSocket client might reach localhost **[runtime, not verified]**.
- `Logger.consolePretty()` auto mode chooses TTY when `globalThis.process.stdout` is an object
  (`src/internal/effect.ts:6860-6866`). Under Workers `nodejs_compat` that may be true
  **[runtime, not verified]**. Pick `consoleJson` explicitly on servers.
- `Logger.toFile` needs a `FileSystem` (Bun or Node platform package). It is not available in a
  Worker or browser.

---

## 8. Decision table

| Runtime | Logger | Traces/logs/metrics export | Flush/teardown | DevTools | Cost |
|---|---|---|---|---|---|
| **Cloudflare Worker (server)** | `Logger.layer([Logger.consoleJson, Logger.tracerLogger])` (one JSON line per log; the platform log viewer parses JSON **[runtime, not verified]**); `MinimumLogLevel` per request from a header or env | `Otlp.layerJson({ baseUrl, resource: { serviceName } })` + `FetchHttpClient.layer`, or `layerFromConfig` under `ConfigProvider.fromEnv({ env })` with `OTEL_*_EXPORTER=otlp`. Metrics: skip, or `metricsTemporality: "delta"` (registry is isolate-global) | Per-request explicit `Scope` + `Layer.buildWithScope`, `ctx.waitUntil(runPromise(Scope.close(scope, exit)))` (section 6.1); or a per-isolate `ManagedRuntime` + `waitUntil(Flusher.flush` bounded by `timeoutOption)` | **No** (no localhost socket; ≤1 s build stall) | Per-request build: resource config read + 3 exporters per request, one HTTP POST per signal per request, nothing on the response path if closed in `waitUntil`. Per-isolate runtime: cheaper builds, but a 60 s blackout on failure is shared and the metrics timer is always armed |
| **Browser client** | `Logger.consolePrettyBrowser()` in dev; in prod `Logger.layer([Logger.tracerLogger])` (no console), with `MinimumLogLevel: "Warn"` | `Otlp.layerJson({ baseUrl: "/otlp", resource: { serviceName } })` + `FetchHttpClient.layer` aimed at **`OtlpProxy.layer({ baseUrl: collector, headers: creds, prefix: "/otlp" })`** on our server (keeps credentials out of the bundle; add auth) | Long-lived `ManagedRuntime`; timers fine; flush on `visibilitychange`/`pagehide` with `RequestInit { keepalive: true }` | `DevTools.layer()` in dev builds only (global WebSocket) | Protobuf serialization adds its encoder to the bundle. A request every 1 s (logs) or 5 s (traces) only while buffered; metrics every 10 s always |
| **Bun CLI** | `Logger.consolePretty()` (TTY, colours) for people; `Logger.consoleLogFmt` or `consoleJson` for machines; `Layer.succeed(Logger.LogToStderr, true)` if stdout carries data; `--log-level` via `GlobalFlag.LogLevel`; `Logger.toFile` with Bun `FileSystem` | `Otlp.layerProtobuf(...)` or `layerFromConfig` (real `process.env`) + `FetchHttpClient.layer` | `runMain` or `ManagedRuntime.dispose()`: finalizers drain up to `shutdownTimeout`; use a `"parallel"` scope or a shorter `shutdownTimeout` to bound exit latency | `DevTools.layer()` works (Bun global WebSocket; headers need `layerWebSocket` + a Bun constructor) | Exit latency up to the drain timeout; `toFile` batching 1 s |
| **vitest (`@effect/vitest`)** | Default; `it.effect` provides `TestConsole` + `TestClock` (`packages/vitest/src/internal/internal.ts:68`), so output is captured: assert with `TestConsole.logLines`. For structured assertions, `Logger.layer([Logger.make(o => sink.push(o))])` (`test/Logger.test.ts:30-42`) | Never real OTLP. Use `Layer.succeed(HttpClient.HttpClient, mock)` with `OtlpSerialization.layerJson` (pattern `test/observability/OtlpExporter.test.ts:976-1021`); call `Flusher.flush` or `TestClock.adjust(...)`, because the timers sleep on the **TestClock** | `Effect.provideService(Metric.MetricRegistry, new Map())` per test; a capturing `Tracer.make({ span: o => new Tracer.NativeSpan(o) })` for span assertions (`src/Tracer.ts:313-321` JSDoc) | No | Free; the main trap is forgetting the TestClock (exports never fire) or the global registry (cross-test leakage) |

---

## 9. What I did not verify

- I ran none of this. Everything above comes from reading the source and tests at `ddc5b589c6`.
- I did not open the Cloudflare Workers, workerd, browser keepalive or Workers Logs behaviour;
  each such claim is tagged **[runtime, not verified]**.
- I did not check `ManagedRuntime` internals beyond the signatures (`src/ManagedRuntime.ts:193-247, 325`),
  or the HttpServer/HttpMiddleware span middleware beyond OtlpProxy's notes.
