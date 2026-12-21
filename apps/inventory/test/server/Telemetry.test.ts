import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Scheduler from "effect/Scheduler"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import type * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import { D1Error } from "@beep/d1/D1Error"
import * as Meter from "@beep/observability/Meter"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { UnknownValue } from "@beep/schema/Wire"

import { Invariant } from "@inventory/kernel/Invariant"

import { toTracedServe } from "../../src/server/App.layer.ts"
import { RequestTelemetry } from "../../src/server/RequestTelemetry.service.ts"
import { HttpTracing, OtlpProxyRoute, RequestMetrics, collector, routeOf } from "../../src/server/Telemetry.layer.ts"
import { httpDuration, httpRequests } from "../../src/server/Telemetry.metrics.ts"
import {
  afterAnswerInto,
  inMemoryApp,
  jsonOf,
  settingsLayer,
  settled,
  standInHttp,
  testOrigin,
  testSettings,
  textOf,
  unreachable
} from "./support/app.ts"
import { tom } from "./support/members.ts"

// Telemetry delivery to the collector. On: every request's traces, logs and metrics are sent once it
// has answered, and the browser's batches are forwarded from the app's own pages only. A stopped collector costs the
// page nothing. Off: nothing is sent and there is no forwarding route. The collector is a stand-in at
// http://collector.test: the app's HTTP client, answered in Effect. The timed relay test runs the proxy route on
// its own test clock, independently of the exporters' isolate-wide cooldown.

const endpoint = "http://collector.test"
const statementValue = "synthetic-statement-value"

type Answer = (
  request: HttpClientRequest.HttpClientRequest
) => Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>

/** The collector's answer to a batch it takes. */
const accepted: Answer = (request) =>
  Effect.succeed(
    HttpClientResponse.fromWeb(
      request,
      new Response("{}", { status: 200, headers: R.singleton("content-type", "application/json") })
    )
  )

/** A batch as the collector receives it: JSON text, as the exporters and the browser's forwarded batches send it. */
const bodyOf = (body: HttpBody.HttpBody): string =>
  body instanceof HttpBody.Uint8Array
    ? new TextDecoder().decode(body.body)
    : body instanceof HttpBody.Raw && P.isString(body.body)
      ? body.body
      : ""

/**
 * The stand-in collector: what the app sends to it, answered with `answer` and every path and body kept. Each test
 * starts it afresh with `collectorSeen.reset()`.
 */
const collectorSeen = {
  sent: A.empty<string>(),
  bodies: A.empty<string>(),
  headers: A.empty<Headers.Headers>(),
  authorizations: A.empty<O.Option<string>>(),
  answer: accepted,
  reset() {
    this.sent = []
    this.bodies = []
    this.authorizations = []
    this.headers = []
    this.answer = accepted
  }
}

/** The app's HTTP client: every request goes to the stand-in collector, and anything else is unreachable. */
const network = standInHttp((request) =>
  Effect.suspend(() => {
    if (!Str.startsWith(endpoint)(request.url)) return unreachable(request)
    collectorSeen.sent.push(Str.slice(endpoint.length)(request.url))
    collectorSeen.bodies.push(bodyOf(request.body))
    collectorSeen.headers.push(request.headers)
    collectorSeen.authorizations.push(Headers.get(request.headers, "authorization"))
    return collectorSeen.answer(request)
  })
)

/** The Worker's `fetch` on the in-memory app with these settings, and what it handed to `waitUntil`. */
const serving = (settings: Record<string, string>) =>
  Effect.contextWith((context: Context.Context<never>) => {
    const time = context.pipe(Context.pick(Clock.Clock, Scheduler.Scheduler), Layer.succeedContext)
    return Effect.acquireRelease(
      Effect.sync(() => {
        const pending: Array<Fiber.Fiber<void>> = []
        const app = inMemoryApp({
          docs: false,
          member: tom,
          ai: OpenRouterTest.off("NoKey", ModelId.make("test/model")),
          http: network,
          settings
        })
        const served = toTracedServe({
          app: Layer.mergeAll(
            app,
            time,
            HttpTracing,
            HttpRouter.add(
              "*",
              "/api/test/telemetry",
              Effect.logWarning("The test route answered").pipe(Effect.as(HttpServerResponse.empty({ status: 200 })))
            ),
            HttpRouter.add(
              "GET",
              "/api/test/storage-failure",
              Effect.fail(
                D1Error.atExecution(new Error(statementValue, { cause: new Error("synthetic nested storage cause") }))
              ).pipe(
                Effect.withSpan("Synthetic.storage"),
                Effect.exit,
                Effect.as(HttpServerResponse.empty({ status: 503 }))
              )
            )
          ),
          telemetry: RequestTelemetry.layer.pipe(
            Layer.provide(collector({ production: false })),
            Layer.provide(network),
            Layer.provide(settingsLayer(settings)),
            Layer.provideMerge(time)
          ),
          afterAnswer: afterAnswerInto(pending)
        })
        return { ...served, pending }
      }),
      (served) => served.dispose
    )
  })

/** Drain the exporters after advancing their retry and shutdown timers. */
const flushOnTestClock = Effect.fnUntraced(function* (
  pending: ReadonlyArray<Fiber.Fiber<void>>
): Effect.fn.Return<void> {
  const done = yield* settled(pending).pipe(Effect.forkChild)
  yield* TestClock.adjust("6 seconds")
  expect(done.pollUnsafe()).toBeDefined()
  yield* Fiber.join(done)
})

const page: {
  (init: RequestInit): (path: string) => Request
  (path: string, init: RequestInit): Request
} = dual(2, (path: string, init: RequestInit): Request => new Request(`${testOrigin}${path}`, init))

it.live(
  "on: each request sends its traces and metrics after it has answered, and at most one log batch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    for (const path of ["/api/v1/identity/me", "/api/v1/activity", "/api/v1/system/status"]) {
      const answer = yield* served.serve(page(path, {}))
      expect(answer.status).toBe(200)
    }
    yield* settled(served.pending)
    const count = (signal: string) => A.filter(collectorSeen.sent, (path) => path === `/v1/${signal}`).length
    expect([count("traces"), count("metrics")]).toEqual([3, 3])
    expect(count("logs")).toBeLessThanOrEqual(3)
  }, Effect.scoped)
)

it.live(
  "exports the typed refusal from inside an API handler once to Loki",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, LOG_LEVEL: "Info", OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    const answer = yield* served.serve(page("/api/v1/imports/00000000-0000-4000-8000-000000000123", {}))
    expect(answer.status).toBe(404)
    yield* settled(served.pending)
    const logs = A.filter(A.zip(collectorSeen.sent, collectorSeen.bodies), ([path]) => path === "/v1/logs")
    expect(logs).toHaveLength(1)
    expect(logs[0]?.[1]).toContain("ImportNotFound")
  }, Effect.scoped)
)

it.live(
  "on: every batch names this isolate as one instance, so its counters are one series",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    for (const path of ["/api/v1/identity/me", "/api/v1/activity"]) yield* served.serve(page(path, {}))
    yield* settled(served.pending)
    const instances = A.dedupe(
      A.flatMap(collectorSeen.bodies, (body) =>
        A.flatMap(
          A.fromIterable(Str.matchAll(/"key":"service\.instance\.id","value":\{"stringValue":"([^"]+)"/g)(body)),
          (m) => A.fromNullishOr(m[1])
        )
      )
    )
    expect(collectorSeen.bodies.length).toBeGreaterThanOrEqual(4)
    expect(instances.length).toBe(1)
  }, Effect.scoped)
)

it.effect(
  "each instance exports its own cumulative counts from when its registry started",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const settings = { ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint }
    yield* TestClock.setTime(1000)
    const first = yield* serving(settings)
    yield* first.ready.pipe(Effect.orDie)
    yield* TestClock.setTime(2000)
    const second = yield* serving(settings)
    yield* second.ready.pipe(Effect.orDie)
    for (const served of [first, first, second, first]) {
      yield* TestClock.adjust("1 second")
      const answer = yield* served.serve(page("/api/v1/identity/me", {}))
      expect(answer.status).toBe(200)
      yield* settled(served.pending)
    }
    const batches = pipe(
      A.zip(collectorSeen.sent, collectorSeen.bodies),
      A.filter(([path]) => path === "/v1/metrics"),
      A.map(([, body]) => body)
    )
    const instances = A.map(
      batches,
      (body) => /"key":"service\.instance\.id","value":\{"stringValue":"([^"]+)"/.exec(body)?.[1]
    )
    expect(instances).toEqual([expect.any(String), instances[0], expect.any(String), instances[0]])
    expect(instances[2]).not.toBe(instances[0])

    const expected = [
      { count: 1, startTimeUnixNano: "1000000000", timeUnixNano: "3000000000" },
      { count: 2, startTimeUnixNano: "1000000000", timeUnixNano: "4000000000" },
      { count: 1, startTimeUnixNano: "2000000000", timeUnixNano: "5000000000" },
      { count: 3, startTimeUnixNano: "1000000000", timeUnixNano: "6000000000" }
    ]
    for (const [body, { count, ...times }] of A.zip(batches, expected)) {
      const batch = yield* UnknownValue.FromJson.decodeUnknownEffect(body).pipe(Effect.orDie)
      expect(batch).toMatchObject({
        resourceMetrics: [
          {
            scopeMetrics: [
              {
                metrics: expect.arrayContaining([
                  expect.objectContaining({
                    name: "http_requests",
                    sum: expect.objectContaining({
                      dataPoints: [expect.objectContaining({ ...times, asDouble: count })]
                    })
                  }),
                  expect.objectContaining({
                    name: "http_duration_ms",
                    histogram: expect.objectContaining({ dataPoints: [expect.objectContaining({ ...times, count })] })
                  })
                ])
              }
            ]
          }
        ]
      })
    }
  }, Effect.scoped)
)

it.live(
  "bounds an extension method on the sampled server span, access event and exported log",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({
      ...testSettings,
      LOG_LEVEL: "Info",
      OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
      TELEMETRY_TRACE_SAMPLING_RATE: "1"
    })
    const method = "PROPFIND"
    const path = "/api/test/telemetry"
    expect((yield* served.serve(page(path, { method }))).status).toBe(200)
    yield* settled(served.pending)

    const bodyOfSignal = (signal: string) =>
      pipe(
        A.zip(collectorSeen.sent, collectorSeen.bodies),
        A.filter(([path]) => path === signal),
        A.map(([, body]) => body),
        A.join("")
      )
    const traceBody = bodyOfSignal("/v1/traces")
    const logBody = bodyOfSignal("/v1/logs")

    const trace = yield* UnknownValue.FromJson.decodeUnknownEffect(traceBody)
    const logs = yield* UnknownValue.FromJson.decodeUnknownEffect(logBody)
    const accessAttributes = [
      { key: "http.method", value: { stringValue: "OTHER" } },
      { key: "http.status", value: { intValue: 200 } },
      { key: "http.url", value: { stringValue: path } }
    ]
    expect(trace).toMatchObject({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: expect.arrayContaining([
                expect.objectContaining({
                  kind: 2,
                  name: "OTHER other",
                  attributes: expect.arrayContaining([{ key: "http.request.method", value: { stringValue: "OTHER" } }]),
                  events: expect.arrayContaining([
                    expect.objectContaining({
                      name: "Sent HTTP response",
                      attributes: expect.arrayContaining(accessAttributes)
                    })
                  ])
                })
              ])
            }
          ]
        }
      ]
    })
    expect(logs).toMatchObject({
      resourceLogs: [
        {
          scopeLogs: [
            {
              logRecords: expect.arrayContaining([
                expect.objectContaining({
                  body: { stringValue: "Sent HTTP response" },
                  attributes: expect.arrayContaining(accessAttributes)
                })
              ])
            }
          ]
        }
      ]
    })
    for (const body of [traceBody, logBody]) {
      expect(body).not.toContain(method)
      for (const match of Str.matchAll(body, /"key":"http\.(?:request\.)?method","value":(\{[^}]*\})/g)) {
        expect(match[1]).toBe('{"stringValue":"OTHER"}')
      }
    }
  }, Effect.scoped)
)

it.live(
  "exports a storage failure with its name and error status while omitting the original diagnostic",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    expect((yield* served.serve(page("/api/test/storage-failure", {}))).status).toBe(503)
    yield* settled(served.pending)
    const traces = pipe(
      A.zip(collectorSeen.sent, collectorSeen.bodies),
      A.filter(([path]) => path === "/v1/traces"),
      A.map(([, body]) => body),
      A.join("")
    )
    const trace = yield* UnknownValue.FromJson.decodeEffect(traces)
    expect(trace).toMatchObject({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: expect.arrayContaining([
                expect.objectContaining({
                  name: "Synthetic.storage",
                  status: { code: 2, message: "" },
                  attributes: expect.arrayContaining([{ key: "error.type", value: { stringValue: "D1Error" } }]),
                  events: expect.arrayContaining([
                    expect.objectContaining({
                      name: "exception",
                      attributes: [
                        { key: "exception.type", value: { stringValue: "D1Error" } },
                        { key: "exception.message", value: { stringValue: "" } },
                        { key: "exception.stacktrace", value: { stringValue: "D1Error: " } }
                      ]
                    })
                  ])
                })
              ])
            }
          ]
        }
      ]
    })
    expect(traces).not.toContain(statementValue)
    expect(traces).not.toContain("synthetic nested storage cause")
  }, Effect.scoped)
)

/** The collector's header, as the site's settings hold it: the standard OTLP variable, its value URL-encoded. */
const collectorHeader = {
  OTEL_EXPORTER_OTLP_HEADERS: "authorization=Bearer%20ingest-test,x-tenant=local%2Fproject,x-empty="
}

it.effect(
  "the Worker exports all three signals with the collector authorization header",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, ...collectorHeader, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    expect((yield* served.serve(page("/api/test/telemetry", {}))).status).toBe(200)
    yield* settled(served.pending)
    expect(A.sort(collectorSeen.sent, Order.String)).toEqual(["/v1/logs", "/v1/metrics", "/v1/traces"])
    expect(A.map(collectorSeen.headers, Headers.get("x-tenant"))).toEqual(A.replicate(O.some("local/project"), 3))
    expect(A.map(collectorSeen.headers, Headers.get("x-empty"))).toEqual(A.replicate(O.some(""), 3))
    expect(collectorSeen.authorizations).toEqual(A.replicate(O.some("Bearer ingest-test"), 3))
  }, Effect.scoped)
)

it.effect(
  "rate zero suppresses trace export and keeps logs and metrics",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({
      ...testSettings,
      OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
      TELEMETRY_TRACE_SAMPLING_RATE: "0"
    })
    expect((yield* served.serve(page("/api/test/telemetry", {}))).status).toBe(200)
    yield* settled(served.pending)
    expect(A.sort(collectorSeen.sent, Order.String)).toEqual(["/v1/logs", "/v1/metrics"])
  }, Effect.scoped)
)

it.effect(
  "a stalled collector leaves the response available and the background flush finishes by its deadline",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    collectorSeen.answer = () => Effect.never
    const served = yield* serving({ ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    const answer = yield* served.serve(page("/api/test/telemetry", {}))
    expect(answer.status).toBe(200)
    yield* TestClock.adjust("2 seconds")
    expect(A.sort(collectorSeen.sent, Order.String)).toEqual(["/v1/logs", "/v1/metrics", "/v1/traces"])
    expect(A.map(served.pending, (fiber) => fiber.pollUnsafe())).toEqual([undefined])
    yield* TestClock.adjust("2 seconds")
    expect(
      A.map(served.pending, (fiber) => O.fromUndefinedOr(fiber.pollUnsafe()).pipe(O.exists(Exit.isSuccess)))
    ).toEqual([true])
  }, Effect.scoped)
)

it.effect(
  "on: the browser's batches are forwarded unchanged with the collector's header, from the app's own pages only, at most 1 MiB, and a stopped collector costs nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, ...collectorHeader, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    const status = yield* Effect.flatMap(served.serve(page("/api/otlp/status", {})), jsonOf)
    expect(status).toEqual({ on: true })
    const batch: {
      (body: string): (site: string) => Request
      (site: string, body: string): Request
    } = dual(2, (site: string, body: string): Request =>
      page("/api/otlp/v1/traces", {
        method: "POST",
        headers: { "content-type": "application/json", "sec-fetch-site": site, origin: testOrigin },
        body
      })
    )
    const spans = '{"resourceSpans":[{"scopeSpans":[]}]}'
    const forwarded = yield* served.serve(batch("same-origin", spans))
    const reached = A.findFirstIndex(collectorSeen.sent, (path) => path === "/v1/traces")
    expect(forwarded.status).toBe(200)
    // The page's batch, as it was posted, and the collector's header, which the page never holds.
    expect(O.map(reached, (at) => [collectorSeen.bodies[at], collectorSeen.authorizations[at]])).toEqual(
      O.some([spans, O.some("Bearer ingest-test")])
    )
    // The page's logs and metrics have routes of their own, forwarded the same way.
    for (const [signal, body] of [
      ["logs", '{"resourceLogs":[]}'],
      ["metrics", '{"resourceMetrics":[]}']
    ] as const) {
      const sent = yield* served.serve(
        page(`/api/otlp/v1/${signal}`, {
          method: "POST",
          headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", origin: testOrigin },
          body
        })
      )
      expect(sent.status).toBe(200)
      const at = A.findFirstIndex(collectorSeen.sent, (path) => path === `/v1/${signal}`)
      expect(O.map(at, (at) => [collectorSeen.bodies[at], collectorSeen.authorizations[at]])).toEqual(
        O.some([body, O.some("Bearer ingest-test")])
      )
    }
    // From another site: refused, and the collector is answered nothing (it sees only the batch above).
    collectorSeen.answer = () => Effect.die(Invariant.make({ message: "a refused batch must not be forwarded" }))
    const refused = yield* served.serve(batch("cross-site", spans))
    expect(refused.status).toBe(403)
    // Over 1 MiB: refused, and not forwarded either.
    const tooLarge = yield* served.serve(batch("same-origin", `{"pad":"${Str.repeat(1_048_576)("x")}"}`))
    expect(tooLarge.status).toBe(413)
    // The stack is stopped: the batch is dropped quietly, with no failed request in the page's console.
    collectorSeen.answer = unreachable
    const stopped = yield* served.serve(batch("same-origin", spans))
    expect(stopped.status).toBe(204)
    yield* flushOnTestClock(served.pending)
  })
)

/** A batch of spans from the app's own page. */
const ownBatch = (body: string | ReadableStream<Uint8Array>) => {
  // A streamed body needs `duplex`; written as a typed value it is accepted whichever RequestInit is in scope.
  const init: RequestInit & { readonly duplex: "half" } = {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      origin: testOrigin
    },
    body,
    duplex: "half"
  }
  return page("/api/otlp/v1/traces", init)
}

/** The collector's answer with this status, body and headers. */
const collectorSays: {
  (body: string, headers: Record<string, string>): (status: number) => Answer
  (status: number, body: string, headers: Record<string, string>): Answer
} = dual(
  3,
  (status: number, body: string, headers: Record<string, string>): Answer =>
    (request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response(body, { status, headers })))
)

it.effect(
  "on: a batch the collector refuses reaches the page with its own answer, not as a stopped collector",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving({ ...testSettings, ...collectorHeader, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })
    const spans = '{"resourceSpans":[]}'
    // A token it does not accept: the page's exporter is told so, as it was before the relay.
    collectorSeen.answer = collectorSays(401, "bad token", { "content-type": "text/plain", "set-cookie": "c=1" })
    const badToken = yield* served.serve(ownBatch(spans))
    const badTokenSaid = [badToken.status, yield* textOf(badToken), badToken.headers.get("set-cookie")]
    // Too many at once: the status and when to try again, so the exporter's back-off works.
    collectorSeen.answer = collectorSays(429, "", { "retry-after": "7" })
    const throttled = yield* served.serve(ownBatch(spans))
    yield* flushOnTestClock(served.pending)
    expect([badTokenSaid, [throttled.status, throttled.headers.get("retry-after")]]).toEqual([
      [401, "bad token", null],
      [429, "7"]
    ])
  })
)

it.effect(
  "on: a collector silent for ten seconds is a quiet 204, and a post with no length is not read past 1 MiB",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const received = yield* Deferred.make<string>()
    const sent = A.empty<string>()
    const route = OtlpProxyRoute.pipe(
      Layer.provide(
        standInHttp((request) =>
          Effect.suspend(() => {
            if (!Str.startsWith(endpoint)(request.url)) return unreachable(request)
            const path = Str.slice(endpoint.length)(request.url)
            sent.push(path)
            return Deferred.succeed(received, path).pipe(Effect.andThen(Effect.never))
          })
        )
      ),
      Layer.provide(settingsLayer({ ...testSettings, OTEL_EXPORTER_OTLP_ENDPOINT: endpoint }))
    )
    const handle = yield* HttpRouter.toHttpEffect(route).pipe(Effect.orDie)
    const send = (body: string | ReadableStream<Uint8Array>) =>
      handle.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(ownBatch(body))))
    // A body that declares no length, sends 1 MiB and one byte, and never ends: refused once it passes 1 MiB.
    const endless = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new Uint8Array(1_048_577))
    })
    const unmeasured = yield* send(endless).pipe(Effect.orDie)
    expect(unmeasured.status).toBe(413)
    expect(sent).not.toContain("/v1/traces")
    const silent = yield* send('{"resourceSpans":[]}').pipe(Effect.orDie, Effect.forkChild)
    const path = yield* Deferred.await(received)
    expect(path).toBe("/v1/traces")
    yield* TestClock.adjust("9999 millis")
    expect(silent.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust("1 millis")
    expect(silent.pollUnsafe()).toBeDefined()
    expect((yield* Fiber.join(silent)).status).toBe(204)
  })
)

it.effect(
  "records the handler's elapsed milliseconds in the request duration histogram",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const path = "/api/v1/activity/42/timed"
    const routes = Layer.merge(
      HttpRouter.add("GET", path, Effect.succeed(HttpServerResponse.empty()).pipe(Effect.delay("1200 millis"))),
      RequestMetrics
    )
    const handle = yield* HttpRouter.toHttpEffect(routes).pipe(Effect.orDie)
    const registry = Metric.MetricRegistry.defaultValue()
    const labels = {
      "http.request.method": "GET",
      "http.route": "/api/v1/activity",
      "http.response.status_class": "2xx"
    }
    const context = yield* Effect.context<never>()
    const serve = HttpEffect.toWebHandlerWith<never, HttpServerRequest.HttpServerRequest | Scope.Scope>(
      Context.add(context, Metric.MetricRegistry, registry)
    )(handle)
    yield* TestClock.setTime(10_000)
    const answer = yield* Effect.promise(() => serve(page(path, {}))).pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("1200 millis")
    expect((yield* Fiber.join(answer)).status).toBe(204)
    const state = yield* Meter.read(httpDuration, labels).pipe(Effect.provideService(Metric.MetricRegistry, registry))
    expect({ count: state.count, sum: state.sum }).toEqual({ count: 1, sum: 1200 })
  })
)

it.effect(
  "counts router misses and handler defects under stable request labels",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const path = "/api/v1/activity/42/defect"
    const routes = Layer.merge(
      HttpRouter.add("GET", path, Effect.die(Invariant.make({ message: "Synthetic telemetry failure" }))),
      RequestMetrics
    )
    const handle = yield* HttpRouter.toHttpEffect(routes).pipe(Effect.orDie)
    const registry = Metric.MetricRegistry.defaultValue()
    const context = yield* Effect.context<never>()
    const serve = HttpEffect.toWebHandlerWith<never, HttpServerRequest.HttpServerRequest | Scope.Scope>(
      Context.add(context, Metric.MetricRegistry, registry)
    )(handle)
    expect((yield* Effect.promise(() => serve(page("/api/v1/synthetic-unknown-resource", {})))).status).toBe(404)
    expect((yield* Effect.promise(() => serve(page(path, {})))).status).toBe(500)
    for (const labels of [
      { "http.route": "other", "http.response.status_class": "4xx" },
      { "http.route": "/api/v1/activity", "http.response.status_class": "5xx" }
    ]) {
      const dimensions = R.set(labels, "http.request.method", "GET")
      const count = yield* Meter.read(httpRequests, dimensions).pipe(
        Effect.provideService(Metric.MetricRegistry, registry)
      )
      const duration = yield* Meter.read(httpDuration, dimensions).pipe(
        Effect.provideService(Metric.MetricRegistry, registry)
      )
      expect([count.count, duration.count]).toEqual([1, 1])
    }
  })
)

it("groups only registered API routes and matches their path boundary", () => {
  expect(routeOf("/api/v1/activity/batches/a?query=synthetic")).toBe("/api/v1/activity")
  expect(routeOf("/api/v1/openapi.json")).toBe("/api/v1/openapi.json")
  expect(routeOf("/api/model/catalog/member")).toBe("/api/model")
  expect(routeOf("/api/v1/activity-private")).toBe("other")
  expect(routeOf("/synthetic/person")).toBe("other")
})

it.live(
  "off, the default: nothing is sent, and the page is told so without a failed request",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    collectorSeen.reset()
    const served = yield* serving(testSettings)
    const me = yield* served.serve(page("/api/v1/identity/me", {}))
    const status = yield* Effect.flatMap(served.serve(page("/api/otlp/status", {})), jsonOf)
    const forward = yield* served.serve(page("/api/otlp/v1/traces", { method: "POST", body: "{}" }))
    yield* settled(served.pending)
    expect({ me: me.status, status, forward: forward.status }).toEqual({
      me: 200,
      status: { on: false },
      forward: 404
    })
    expect(collectorSeen.sent).toEqual([])
  }, Effect.scoped)
)
