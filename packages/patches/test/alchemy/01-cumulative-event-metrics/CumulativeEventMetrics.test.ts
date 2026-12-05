/**
 * The model Worker's event exporters use one metric series per runtime. The unpatched exporter reads the shared
 * default registry and uses each event's start time, so a new runtime can send old counts under the same labels.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined, assertInstanceOf } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as Tracer from "effect/Tracer"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as OtlpResource from "effect/observability/OtlpResource"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as TestClock from "effect/testing/TestClock"

import * as TelemetryRuntime from "alchemy/TelemetryRuntime"

const counter = Metric.counter("model_commands", { incremental: true })
const serviceName = "inventory-model"
const localUrl = "https://local-collector.test/v1/metrics"
const boundUrl = "https://bound-collector.test/v1/metrics"

/** One build's context, which the Worker's bridge passes to each event. */
const runtime = (settings: Record<string, string>) =>
  Context.make(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ OTEL_SERVICE_NAME: serviceName, ...settings }))

it.effect(
  "leaves the registry unset for custom or log telemetry without a bound metrics destination",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const custom = Layer.succeed(Tracer.Tracer, Tracer.nativeTracer)
    const http = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
    )
    const configurations: ReadonlyArray<Record<string, string>> = [
      {},
      { OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: "https://logs-collector.test/v1/logs" }
    ]
    for (const settings of configurations) {
      const root = runtime(settings)
      const telemetry = yield* Effect.gen(function* () {
        const scope = yield* Effect.scope
        return yield* TelemetryRuntime.buildEventTelemetry(root, scope, custom).pipe(
          Effect.provideContext(root),
          Effect.provideService(HttpClient.HttpClient, http)
        )
      }).pipe(Effect.scoped)
      expect(Context.getOrUndefined(telemetry, Metric.MetricRegistry)).toBeUndefined()
      expect(Context.get(telemetry, Tracer.Tracer)).toBe(Tracer.nativeTracer)
    }
  })
)

it.effect(
  "exports one cumulative batch per event with the model runtime's instance id, start and count",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const local = runtime({
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: localUrl,
      OTEL_EXPORTER_OTLP_HEADERS: "authorization=Bearer%20local-test"
    })
    const bound = runtime({
      ALCHEMY_OTEL_EXPORTERS:
        '[{"metrics":{"url":"https://bound-collector.test/v1/metrics","headers":{"authorization":"Bearer bound-test"}}}]'
    })
    const batches: Array<{
      readonly url: string
      readonly authorization: O.Option<string>
      readonly body: Uint8Array
    }> = []
    const http = HttpClient.make((request) => {
      if (request.body instanceof HttpBody.Uint8Array) {
        batches.push({
          url: request.url,
          authorization: Headers.get(request.headers, "authorization"),
          body: request.body.body
        })
      }
      return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
    })

    for (const root of [local, local, bound, local]) {
      yield* TestClock.adjust("1 second")
      yield* Effect.gen(function* () {
        const scope = yield* Effect.scope
        const telemetry = yield* TelemetryRuntime.buildEventTelemetry(root, scope).pipe(
          Effect.provideContext(root),
          Effect.provideService(HttpClient.HttpClient, http)
        )
        yield* Metric.update(counter, 1).pipe(Effect.provideContext(telemetry))
      }).pipe(Effect.scoped)
    }

    expect(A.map(batches, ({ url, authorization }) => [url, authorization])).toEqual([
      [localUrl, O.some("Bearer local-test")],
      [localUrl, O.some("Bearer local-test")],
      [boundUrl, O.some("Bearer bound-test")],
      [localUrl, O.some("Bearer local-test")]
    ])
    const instances = A.map(batches, ({ body }) =>
      /[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/.exec(new TextDecoder().decode(body))?.[0]
    )
    expect(instances).toEqual([expect.any(String), instances[0], expect.any(String), instances[0]])
    expect(instances[2]).not.toBe(instances[0])

    const protobuf = yield* OtlpSerialization.OtlpSerialization.pipe(Effect.provide(OtlpSerialization.layerProtobuf))
    const expected = [
      { asDouble: 1, startTimeUnixNano: "1000000000", timeUnixNano: "1000000000" },
      { asDouble: 2, startTimeUnixNano: "1000000000", timeUnixNano: "2000000000" },
      { asDouble: 1, startTimeUnixNano: "3000000000", timeUnixNano: "3000000000" },
      { asDouble: 3, startTimeUnixNano: "1000000000", timeUnixNano: "4000000000" }
    ]
    for (const [[{ body }, instance], point] of A.zip(A.zip(batches, instances), expected)) {
      assertDefined(instance)
      const resource = OtlpResource.make({ serviceName, attributes: { "service.instance.id": instance } })
      const batch = protobuf.metrics({
        resourceMetrics: [
          {
            resource,
            scopeMetrics: [
              {
                scope: { name: serviceName },
                metrics: [
                  {
                    name: "model_commands",
                    sum: {
                      aggregationTemporality: 2,
                      isMonotonic: true,
                      dataPoints: [{ ...point, attributes: [] }]
                    }
                  }
                ]
              }
            ]
          }
        ]
      })
      assertInstanceOf(batch, HttpBody.Uint8Array)
      expect(body).toEqual(batch.body)
    }
  })
)
