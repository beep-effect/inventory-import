/**
 * TRACES, METRICS AND LOGS TO A COLLECTOR (the telemetry module), when OTEL_EXPORTER_OTLP_ENDPOINT names one
 * (`bun run telemetry` starts Grafana's LGTM stack locally; `bun run dev` never does). Off, nothing here runs: no
 * exporter is built, no request waits, the browser sends nothing.
 *
 * **Details**
 *
 * The Worker's exporters are built per request (RequestTelemetry.service.ts says why), and closing their scope after the
 * answer, under `waitUntil`, is the flush. Measured: an OTLP exporter built once for the isolate made requests fail
 * with a 500 against a local collector; built per request, every request's traces, logs and metrics arrived. Metrics
 * share a registry for the lifetime of the collector's instance id, so each request sends that instance's running totals.
 *
 * The browser sends its own telemetry to /api/otlp on this origin, and `OtlpProxyRoute` forwards it with Alchemy's
 * relay to the same collector, so the page needs no CORS, no second origin in its policy and no collector address.
 * Like /api/auth, it is not versioned: OTLP's own paths carry their version (`/v1/traces`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Clock from "effect/Clock"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Random from "effect/Random"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import type * as Types from "effect/Types"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpMiddleware from "effect/http/HttpMiddleware"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerRespondable from "effect/http/HttpServerRespondable"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as OtlpExporter from "effect/observability/OtlpExporter"
import * as OtlpLogger from "effect/observability/OtlpLogger"
import * as OtlpMetrics from "effect/observability/OtlpMetrics"
import type * as OtlpResource from "effect/observability/OtlpResource"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as OtlpTracer from "effect/observability/OtlpTracer"

import { relay } from "alchemy/TelemetryRelay"

import { logSettings, loggers, withoutCauseDetails } from "@beep/observability/Logging"
import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import { TraceId, referenceHeader } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"

import { modelRoutePrefix } from "../api/Model.contract.ts"
import { OtlpSignal, OtlpStatus, otlpPrefix, otlpSignalPath, otlpStatusPath } from "../api/Otlp.contract.ts"
import { Api, apiPrefix, docsPath, openApiPath } from "../api/v1/Api.contract.ts"
import type { RequestExports } from "./RequestTelemetry.service.ts"
import { Collector } from "./RequestTelemetry.service.ts"
import { requestSourceOf } from "./SameOrigin.layer.ts"
import { telemetrySettings } from "./Settings.config.ts"
import { httpDuration, httpRequests } from "./Telemetry.metrics.ts"

const namedRoutes = [
  ...A.map(R.keys(Api.groups), (group) => `${apiPrefix}/${group}`),
  "/api/auth",
  modelRoutePrefix,
  otlpPrefix
]
const documentRoutes: ReadonlyArray<string> = [openApiPath, docsPath]

/**
 * The registered API group or document requested, or "other" for an unknown path. Every name is fixed, so a
 * request for a missing route cannot add a new metric series or put its path in a span name.
 *
 * **Example** (Grouping activity requests under one telemetry route)
 *
 * ```ts
 * import { routeOf } from "./Telemetry.layer.ts"
 *
 * routeOf("/api/v1/activity/batches") // => "/api/v1/activity"
 * ```
 *
 * @category converting
 */
export const routeOf = (url: string): string => {
  const path = A.headNonEmpty(Str.split(url, "?"))
  const route = A.findFirst(namedRoutes, (route) => path === route || Str.startsWith(`${route}/`)(path))
  if (O.isSome(route)) return route.value
  return A.contains(documentRoutes, path) ? path : "other"
}

/**
 * When the collector last could not be reached. Its exporters retry a batch for about three seconds
 * under `waitUntil`, every request: measured on local workerd with the stack stopped, answers sent back to back
 * slowed from a median of 18 ms to 25 to 27 ms. So the first connection that fails marks a miss, and for thirty
 * seconds after it nothing is built for the collector. A number, not a connection: nothing here crosses from one
 * request's I/O to another's.
 */
let collectorMissedAt = O.none<DateTime.Utc>()

/** How long after a miss nothing is built for the collector. */
const missBackOff = Duration.seconds(30)

/** The exporters' HTTP client: the app's own, marking a miss when the collector cannot be reached at all. */
const collectorClient = (client: HttpClient.HttpClient): HttpClient.HttpClient =>
  HttpClient.tapError(client, (error) =>
    error.reason instanceof HttpClientError.TransportError
      ? Effect.map(DateTime.now, (now) => {
          collectorMissedAt = O.some(now)
        })
      : Effect.void
  )

/** Effect's HTTP middleware can copy extension methods into spans and log records. Bound the values on export. */
const boundMethodAttributes = (attributes: ReadonlyArray<OtlpResource.KeyValue>): void => {
  for (const attribute of attributes) {
    if (attribute.key === "http.request.method" || attribute.key === "http.method") {
      attribute.value = { stringValue: Span.httpMethod(attribute.value.stringValue) }
    }
  }
}

/** A span can carry the HTTP method on itself, its recorded events and its links. */
const boundSpanMethods = (span: OtlpTracer.ScopeSpan["spans"][number]): void => {
  boundMethodAttributes(span.attributes)
  for (const event of span.events) boundMethodAttributes(event.attributes)
  for (const link of span.links) boundMethodAttributes(link.attributes)
}

/** Bound HTTP methods in exported spans and logs, and give cumulative metrics their registry's start time. */
const siteOtlpJson = (startTimeUnixNano: string) =>
  Layer.effect(
    OtlpSerialization.OtlpSerialization,
    OtlpSerialization.OtlpSerialization.useSync((json) => {
      const traces = (batch: OtlpTracer.TraceData) => {
        for (const { scopeSpans } of batch.resourceSpans) {
          for (const { spans } of scopeSpans) {
            for (const span of spans) boundSpanMethods(span)
          }
        }
        return json.traces(batch)
      }
      const logs = (batch: OtlpLogger.LogsData) => {
        for (const { scopeLogs } of batch.resourceLogs) {
          for (const { logRecords } of scopeLogs) {
            if (P.isUndefined(logRecords)) continue
            for (const { attributes } of logRecords) boundMethodAttributes(attributes)
          }
        }
        return json.logs(batch)
      }
      const metrics = (batch: OtlpMetrics.MetricsData) => {
        // Effect assigns the exporter's start time to these points. The exporter builds this batch for one snapshot.
        const allMetrics = A.flatMap(batch.resourceMetrics, ({ scopeMetrics }) =>
          A.flatMap(scopeMetrics, ({ metrics }) => metrics)
        )
        for (const { sum, histogram, exponentialHistogram, summary } of allMetrics) {
          const aggregates = A.getSomes(A.map([sum, histogram, exponentialHistogram, summary], O.fromUndefinedOr))
          for (const aggregate of aggregates) {
            for (const point of aggregate.dataPoints) point.startTimeUnixNano = startTimeUnixNano
          }
        }
        return json.metrics(batch)
      }
      return { traces, metrics, logs }
    })
  ).pipe(Layer.provide(OtlpSerialization.layerJson))

/**
 * The collector's exporters for one request, from the settings: traces, metrics and the log lines (the console keeps
 * getting them too). None while OTEL_EXPORTER_OTLP_ENDPOINT is unset. Exported only when the request is done, never on
 * a timer that would outlive it, through the `HttpClient` the Worker's entry provides (fetch; a stand-in in tests).
 *
 * @category layers
 */
export const collector = (build: { readonly production: boolean }) =>
  Layer.effect(
    Collector,
    Effect.gen(function* () {
      const settings = yield* telemetrySettings
      const log = yield* logSettings({ format: build.production ? "json" : "pretty" })
      // Each build owns one instance id and its cumulative metric state.
      const random = yield* SecureRandom.SecureRandom
      const instance = yield* random.uuidV4()
      const started = yield* Clock.currentTimeNanos
      const startTimeUnixNano = String(started)
      const client = yield* Effect.map(HttpClient.HttpClient, collectorClient)
      return O.map(settings.endpoint, (endpoint) => {
        const metrics = Context.make(Metric.MetricRegistry, Metric.MetricRegistry.defaultValue())
        const base = Str.endsWith("/")(endpoint.href) ? endpoint.href : `${endpoint.href}/`
        const url = (signal: OtlpSignal) => new URL(`v1/${signal}`, base).href
        const resource = {
          serviceName: settings.serviceName,
          attributes: {
            "deployment.environment.name": build.production ? "production" : "development",
            "service.instance.id": instance
          }
        }
        const options = {
          resource,
          headers: Redacted.value(settings.headers),
          exportInterval: Duration.infinity,
          shutdownTimeout: Duration.seconds(3)
        }
        const exporters = Layer.mergeAll(
          Layer.effect(Tracer.Tracer, OtlpTracer.make({ ...options, url: url("traces") })),
          Layer.effectDiscard(OtlpMetrics.make({ ...options, url: url("metrics"), temporality: "cumulative" })),
          // `Logger.layer` replaces the loggers, so the tracer's is listed: a line stays an event on its span.
          Logger.layer([
            loggers[log.format],
            Logger.tracerLogger,
            OtlpLogger.make({ ...options, url: url("logs") }).pipe(Effect.map(withoutCauseDetails))
          ])
        ).pipe(
          Layer.provideMerge(OtlpExporter.layerFlusher),
          Layer.provideMerge(Layer.succeedContext(metrics)),
          Layer.provide(siteOtlpJson(startTimeUnixNano)),
          Layer.provide(Layer.succeed(HttpClient.HttpClient, client))
        )
        // `Tracer.Tracer` is a reference: read from a context that lacks it, it is the native tracer, which exports
        // nothing. So the tracer is taken from the context that built it. Within thirty seconds of a miss, nothing.
        return Effect.fnUntraced(function* (scope: Scope.Scope): Effect.fn.Return<RequestExports> {
          const now = yield* DateTime.now
          if (
            O.exists(collectorMissedAt, (at) => Duration.isLessThanOrEqualTo(DateTime.distance(at, now), missBackOff))
          ) {
            return { tracer: Tracer.nativeTracer, context: metrics }
          }
          const context = yield* Layer.buildWithScope(exporters, scope)
          const tracer = Span.withoutExceptionDetails(Context.get(context, Tracer.Tracer))
          // Decide once per request. An unselected request still has trace ids, logs and metrics.
          const selected = settings.traceSamplingRate === 1 || (yield* Random.next) < settings.traceSamplingRate
          return {
            context: Context.omit(OtlpExporter.Flusher)(context),
            tracer: selected
              ? tracer
              : Tracer.make({
                  span: (span) => tracer.span({ ...span, sampled: false }),
                  context: tracer.context
                })
          }
        })
      })
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * Counts every answered request in `httpRequests` and `httpDuration`.
 *
 * @category layers
 */
export const RequestMetrics = HttpRouter.middleware(
  Effect.fnUntraced(function* (
    httpEffect: Effect.Effect<HttpServerResponse.HttpServerResponse, Types.unhandled>
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, Types.unhandled, HttpServerRequest.HttpServerRequest> {
    const started = yield* Clock.currentTimeNanos
    return yield* HttpEffect.withPreResponseHandler(
      httpEffect,
      Effect.fnUntraced(function* (request, response): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
        const ended = yield* Clock.currentTimeNanos
        const labels = {
          "http.request.method": Span.httpMethod(request.method),
          "http.route": routeOf(request.url),
          "http.response.status_class": `${Math.floor(response.status / 100)}xx`
        }
        yield* Meter.put(httpRequests, labels, 1)
        yield* Meter.put(httpDuration, labels, Duration.toMillis(Duration.nanos(ended - started)))
        return response
      })
    )
  }),
  { global: true }
)

/**
 * The trace id of the request this fiber serves, and none where no span is there: never a made-up id.
 *
 * @category programs
 */
export const currentReference: Effect.Effect<O.Option<TraceId>> = Effect.currentParentSpan.pipe(
  Effect.map((span) => S.decodeOption(TraceId)(span.traceId)),
  Effect.orElseSucceed(O.none)
)

/**
 * Puts the request's trace id in `referenceHeader` on every 5xx answer, the empty 500 of a handler that died
 * included: the page shows it as the reference of "Something went wrong on our side" (decision "the reference is the
 * trace id"). A pre-response handler, because a defect never comes back through the middleware as a response
 * (node_modules/effect/src/http/HttpEffect.ts, `handleCause`). Any other answer is left as it is.
 *
 * @category layers
 */
export const RequestReference = HttpRouter.middleware(
  (httpEffect) =>
    Effect.flatMap(
      currentReference,
      O.match({
        onNone: () => httpEffect,
        onSome: (reference) =>
          HttpEffect.withPreResponseHandler(httpEffect, (_request, response) =>
            Effect.succeed(
              response.status >= 500 ? HttpServerResponse.setHeader(response, referenceHeader, reference) : response
            )
          )
      })
    ),
  { global: true }
)

/**
 * How the HTTP layer traces requests: each server span is named by method and route ("GET /api/v1/activity"), never
 * by a full path whose ids would make every name unique; the browser's telemetry requests are not traced at all.
 *
 * @category layers
 */
export const HttpTracing = Layer.mergeAll(
  Layer.succeed(HttpMiddleware.TracerDisabledWhen, (request) => Str.startsWith(otlpPrefix)(request.url)),
  Layer.succeed(
    HttpMiddleware.SpanNameGenerator,
    (request) => `${Span.httpMethod(request.method)} ${routeOf(request.url)}`
  )
)

// Named so the linter does not read it as a React hook (pattern 6 in docs/patterns.md).
const withRouter = HttpRouter.use

/**
 * Whether a post comes from one of this app's own pages: by `sec-fetch-site`, else `origin`, as every write is judged
 * (`RequestSource`). A post that names neither is not taken.
 */
const fromOurPage = Effect.map(HttpServerRequest.HttpServerRequest, (request) => {
  const source = requestSourceOf({ request, asWrite: true })
  return (O.isSome(source.fetchSite) || O.isSome(source.origin)) && RequestSource.allows(source)
})

/** The largest batch the page may post. */
const maxBatch = ByteSize.mebibytes(1)

/** How long the collector has to answer a forwarded batch before it is taken as not running. */
const collectorWaits = Duration.seconds(10)

/**
 * The browser's batches, forwarded by Alchemy's relay (`alchemy/TelemetryRelay`, the module `alchemy/Telemetry`
 * re-exports `relay` from; imported from its own file so the site's Worker carries none of the binding code beside it).
 * The relay finds the collector itself through the ConfigProvider, from the standard variables: the address in
 * `OTEL_EXPORTER_OTLP_ENDPOINT` (each signal's `/v1/<signal>` added) and its header in `OTEL_EXPORTER_OTLP_HEADERS`, so
 * the page never holds an ingest token. It refuses another site's post (403) and one over 1 MiB (413).
 */
const relayed = relay({
  signals: OtlpSignal.literals,
  maxBytes: ByteSize.toNumberUnsafe(maxBatch),
  authorize: fromOurPage
})

/**
 * The collector's own answer to a batch it did not take, as the page is given it: its status, its body and only its
 * `content-type` and `retry-after`, so the exporter's back-off works and no collector cookie reaches the page.
 */
const collectorRefused = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
  const body = yield* response.arrayBuffer.pipe(
    Effect.catch(() => Effect.as(Effect.logDebug("The collector's refusal body could not be read"), new ArrayBuffer(0)))
  )
  const headers = R.getSomes({ "retry-after": O.fromUndefinedOr(response.headers["retry-after"]) })
  return body.byteLength === 0
    ? HttpServerResponse.empty({ status: response.status, headers })
    : HttpServerResponse.uint8Array(new Uint8Array(body), {
        status: response.status,
        headers,
        contentType: response.headers["content-type"]
      })
})

/**
 * One batch, through the relay, with what the relay leaves out of today's rule. The relay answers 502 for any batch
 * no collector took (node_modules/alchemy/src/TelemetryRelay.ts, `forward`): one it refused (a token it does not
 * accept, a batch it rejects, "too many requests") and one it never answered alike. So the client it sends through
 * keeps the collector's answer when that is not a 2xx: the page gets it unchanged, as Effect's `OtlpProxy` gave it
 * before, and only a collector that did not answer (stopped, or silent for `collectorWaits`) is a quiet 204. The body
 * is read here first, after the page's own check, at most `maxBatch` even when the post declares no length (the relay
 * reads it whole before it measures it); the relay then reads the same body again.
 */
const forwardBatch: {
  (
    provider: ConfigProvider.ConfigProvider
  ): (
    client: HttpClient.HttpClient
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
  (
    client: HttpClient.HttpClient,
    provider: ConfigProvider.ConfigProvider
  ): Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
} = dual(
  2,
  Effect.fnUntraced(function* (
    client: HttpClient.HttpClient,
    provider: ConfigProvider.ConfigProvider
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
    const request = yield* HttpServerRequest.HttpServerRequest
    if (!(yield* fromOurPage)) return HttpServerResponse.empty({ status: 403 })
    const unread = yield* request.arrayBuffer.pipe(
      Effect.provideService(HttpIncomingMessage.MaxBodySize, maxBatch),
      Effect.as(O.none<HttpServerResponse.HttpServerResponse>()),
      Effect.catch((error) => error.pipe(HttpServerRespondable.toResponse, Effect.asSome))
    )
    if (O.isSome(unread)) return unread.value
    const refused = yield* Ref.make(O.none<HttpServerResponse.HttpServerResponse>())
    const keeping = client.pipe(
      HttpClient.tap((response) =>
        response.status >= 200 && response.status < 300
          ? Effect.void
          : Effect.flatMap(collectorRefused(response), (answer) => Ref.set(refused, O.some(answer)))
      ),
      HttpClient.timeout(collectorWaits)
    )
    const forwarded = yield* relayed.pipe(
      Effect.provideService(ConfigProvider.ConfigProvider, provider),
      Effect.provideService(HttpClient.HttpClient, keeping)
    )
    if (forwarded.status !== 502) return forwarded
    const answer = yield* Ref.get(refused)
    if (O.isSome(answer)) return answer.value
    // The collector is configured but not running (the stack is stopped): the page's batch is dropped quietly, as an
    // exporter drops what it cannot send, instead of a failed request in its console every few seconds.
    yield* Effect.logDebug("Telemetry: the collector did not answer; the browser's batch was dropped")
    return HttpServerResponse.empty({ status: 204 })
  })
)

/**
 * The browser's telemetry. `GET /api/otlp/status` says whether it is on (always answered, so the page asks once with
 * no failed request). When a collector is configured, `POST /api/otlp/v1/{traces,logs,metrics}` forwards a batch
 * unchanged to it (`forwardBatch`), through the app's `HttpClient`: taken only from this app's own pages, at most 1
 * MiB. Not traced or logged itself.
 *
 * @category layers
 */
export const OtlpProxyRoute = withRouter(
  Effect.fnUntraced(function* (router): Effect.fn.Return<void, Config.ConfigError, HttpClient.HttpClient> {
    const settings = yield* telemetrySettings
    yield* router.add(
      "GET",
      otlpStatusPath,
      HttpServerResponse.schemaJson(OtlpStatus)(OtlpStatus.make({ on: O.isSome(settings.endpoint) })).pipe(
        Effect.catchTag("HttpBodyError", () =>
          Effect.die(Invariant.make({ message: "Whether the browser's telemetry is on did not encode" }))
        )
      )
    )
    if (O.isNone(settings.endpoint)) return
    // The settings and the app's HTTP client the routes were built with: a request's own context carries neither, and
    // the relay reads the collector from the one and sends through the other (else it would use a fetch of its own).
    const provider = yield* ConfigProvider.ConfigProvider
    const client = yield* HttpClient.HttpClient
    yield* Effect.forEach(
      OtlpSignal.literals,
      (signal) =>
        router.add(
          "POST",
          otlpSignalPath(signal),
          forwardBatch(client, provider).pipe(HttpMiddleware.withLoggerDisabled, Effect.withTracerEnabled(false))
        ),
      { concurrency: 1, discard: true }
    )
  })
)
