/**
 * The model Worker's event exporters use one metric series per runtime. The unpatched exporter reads the shared
 * default registry and uses each event's start time, so a new runtime can send old counts under the same labels.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertDefined, assertInstanceOf } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as OtlpMetrics from "effect/observability/OtlpMetrics"
import * as OtlpResource from "effect/observability/OtlpResource"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as TestClock from "effect/testing/TestClock"

import * as TelemetryRuntime from "alchemy/TelemetryRuntime"

// Alchemy exposes this layer with unrestricted error and service types. At the Worker boundary
// it reads exporter configuration and uses the event's HTTP client.
const boundExporter: Layer.Layer<never, Config.ConfigError, ConfigProvider.ConfigProvider | HttpClient.HttpClient> =
  TelemetryRuntime.fromBoundConfig

const counter = Metric.counter("model_commands", { incremental: true })
const serviceName = "inventory-model"
const localUrl = "https://local-collector.test/v1/metrics"
const boundUrl = "https://bound-collector.test/v1/metrics"
const customUrl = "https://custom-collector.test/v1/metrics"

/** One build's context, which the Worker's bridge passes to each event. */
const runtime = (settings: Record<string, string>) =>
  Context.make(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromUnknown({ OTEL_SERVICE_NAME: serviceName, ...settings })
  )

it.effect(
  "leaves the registry unset for custom or log telemetry without a bound metrics destination",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const tracer = Tracer.make(Struct.assign(Tracer.nativeTracer, {}))
    const custom = Layer.succeed(Tracer.Tracer, tracer)
    const http = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
    )
    const configurations: ReadonlyArray<Record<string, string>> = [
      R.empty<string, string>(),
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
      expect(Eq.equals(telemetry.pipe(Context.pick(Metric.MetricRegistry)), Context.empty())).toBe(true)
      expect(Context.get(telemetry, Tracer.Tracer)).toBe(tracer)
    }
  })
)

layer(OtlpSerialization.layerProtobuf)("event metric payloads", (it) => {
  it.effect(
    "exports one bound batch per event and gives a custom exporter the same cumulative count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OtlpSerialization.OtlpSerialization> {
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
        readonly contentType: O.Option<string>
        readonly body: Uint8Array
      }> = []
      const http = HttpClient.make((request) => {
        if (request.body instanceof HttpBody.Uint8Array) {
          batches.push({
            url: request.url,
            authorization: Headers.get(request.headers, "authorization"),
            contentType: Headers.get(request.headers, "content-type"),
            body: request.body.body
          })
        }
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
      })
      const custom = Layer.merge(
        OtlpMetrics.layer({ url: customUrl, resource: { serviceName }, exportInterval: "1 hour" }).pipe(
          Layer.provide(OtlpSerialization.layerProtobuf)
        ),
        // The model's event logging requires the same bound exporter underneath its custom layer.
        Layer.effectDiscard(Effect.void).pipe(Layer.provide(boundExporter))
      )

      for (const root of [local, local, bound, local]) {
        yield* TestClock.adjust("1 second")
        yield* Effect.gen(function* () {
          const scope = yield* Effect.scope
          const telemetry = yield* TelemetryRuntime.buildEventTelemetry(root, scope, custom).pipe(
            Effect.provideContext(root),
            Effect.provideService(HttpClient.HttpClient, http)
          )
          yield* Metric.update(counter, 1).pipe(Effect.provideContext(telemetry))
        }).pipe(Effect.scoped)
      }

      const boundBatches = A.filter(batches, ({ url }) => url !== customUrl)
      const customBatches = A.filter(batches, ({ url }) => url === customUrl)
      expect(A.map(boundBatches, ({ url, authorization }) => [url, authorization])).toEqual([
        [localUrl, O.some("Bearer local-test")],
        [localUrl, O.some("Bearer local-test")],
        [boundUrl, O.some("Bearer bound-test")],
        [localUrl, O.some("Bearer local-test")]
      ])
      expect(customBatches).toHaveLength(4)
      expect(A.map(batches, ({ contentType }) => contentType)).toEqual(A.replicate(O.some("application/x-protobuf"), 8))
      const instances = A.map(
        boundBatches,
        ({ body }) => /[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/.exec(new TextDecoder().decode(body))?.[0]
      )
      expect(instances).toEqual([expect.any(String), instances[0], expect.any(String), instances[0]])
      expect(instances[2]).not.toBe(instances[0])

      const protobuf = yield* OtlpSerialization.OtlpSerialization
      const expected = [
        { asDouble: 1, startTimeUnixNano: "1000000000", timeUnixNano: "1000000000" },
        { asDouble: 2, startTimeUnixNano: "1000000000", timeUnixNano: "2000000000" },
        { asDouble: 1, startTimeUnixNano: "3000000000", timeUnixNano: "3000000000" },
        { asDouble: 3, startTimeUnixNano: "1000000000", timeUnixNano: "4000000000" }
      ]
      const batchFor = ({
        resource,
        point
      }: {
        readonly resource: OtlpResource.Resource
        readonly point: (typeof expected)[number]
      }) =>
        protobuf.metrics({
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
      for (const [[{ body }, instance], point] of A.zip(A.zip(boundBatches, instances), expected)) {
        assertDefined(instance)
        const resource = OtlpResource.make({ serviceName, attributes: { "service.instance.id": instance } })
        const batch = batchFor({ resource, point })
        assertInstanceOf(batch, HttpBody.Uint8Array)
        expect(body).toEqual(batch.body)
      }
      for (const [{ body }, point] of A.zip(customBatches, expected)) {
        const resource = OtlpResource.make({ serviceName })
        const batch = batchFor({ resource, point: { ...point, startTimeUnixNano: point.timeUnixNano } })
        assertInstanceOf(batch, HttpBody.Uint8Array)
        expect(body).toEqual(batch.body)
      }
    })
  )
})
