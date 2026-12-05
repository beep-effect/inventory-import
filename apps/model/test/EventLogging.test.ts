/**
 * The model Worker's logging on a served event. Alchemy builds every event's context afresh from its telemetry
 * (`buildEventTelemetry`, as the Worker, Durable Object and Workflow bridges call it), so what the Worker installs
 * while it is put together reaches an event only when it is registered for each event. Read here on a runtime context
 * of the test's, which keeps what the Worker registers, and on an event built as the bridges build one: its loggers,
 * its level and its error reporter. What it does not hold: a deployed Worker, and a real collector.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestConsole from "effect/testing/TestConsole"

import { RuntimeContext } from "alchemy/RuntimeContext"
import * as TelemetryRuntime from "alchemy/TelemetryRuntime"

import * as Logging from "@beep/observability/Logging"
import * as Span from "@beep/observability/Span"
import { UnknownValue } from "@beep/schema/Wire"

import { ModelObservability } from "../src/Telemetry.layer.ts"
import { $I } from "../src/internal/identity.ts"

/** The exporter Alchemy builds into each event, typed as the Worker types it (`Telemetry.layer.ts`). */
const boundExporter: Layer.Layer<never, Config.ConfigError, ConfigProvider.ConfigProvider | HttpClient.HttpClient> =
  TelemetryRuntime.fromBoundConfig

/** A collector that answers every export at once, so closing an event sends nothing out of the test. */
const answering = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
)

/** What the Worker registers for each event while `ModelObservability` is built, if it registers anything. */
const registered = Effect.fnUntraced(function* (): Effect.fn.Return<
  O.Option<Layer.Layer<never, Config.ConfigError, ConfigProvider.ConfigProvider | HttpClient.HttpClient>>,
  Config.ConfigError
> {
  const context = RuntimeContext.of({
    Type: "Test",
    id: "ModelWorker",
    env: {},
    get: Effect.fn("RuntimeContext.get")(function* (): Effect.fn.Return<undefined> {
      return yield* Effect.undefined
    }),
    set: Effect.fn("RuntimeContext.set")(function* (key): Effect.fn.Return<string> {
      return yield* Effect.succeed(key)
    })
  })
  yield* ModelObservability.pipe(Layer.build, Effect.scoped, Effect.provideService(RuntimeContext, context))
  return O.fromUndefinedOr(context.telemetry)
})

/** One event's telemetry for `settings`, built as the bridges build it, with the loggers the exporter installed. */
interface Event {
  readonly context: Context.Context<never>
  readonly exporterLoggers: ReadonlyArray<Logger.Logger<unknown, unknown>>
}

/** Builds one event on `settings`: the Worker's registration beside a probe of the exporter's own loggers. */
const eventOn = Effect.fnUntraced(function* (options: {
  readonly settings: Record<string, string>
  readonly http: HttpClient.HttpClient
}): Effect.fn.Return<Event, Config.ConfigError, Scope.Scope> {
  const override = yield* registered()
  const seen = yield* Ref.make<ReadonlyArray<Logger.Logger<unknown, unknown>>>([])
  // The exporter's loggers as it installed them: built from the same layer, which one build memoises.
  const probe = Logger.CurrentLoggers.pipe(
    Effect.flatMap((loggers) => Ref.set(seen, A.fromIterable(loggers))),
    Layer.effectDiscard,
    Layer.provide(boundExporter)
  )
  const eventOverride = O.match(override, { onNone: () => probe, onSome: (layer) => Layer.merge(layer, probe) })
  const scope = yield* Effect.scope
  const context = yield* TelemetryRuntime.buildEventTelemetry(Context.empty(), scope, eventOverride).pipe(
    Effect.provideService(HttpClient.HttpClient, options.http),
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(options.settings))
  )
  const exporterLoggers = yield* Ref.get(seen)
  return { context, exporterLoggers }
})

/** A stage whose collector Alchemy reads from the standard variables. */
const collected = {
  OTEL_EXPORTER_OTLP_ENDPOINT: "https://otel.example.test/otlp",
  OTEL_SERVICE_NAME: "model-worker-test",
  LOG_LEVEL: "Debug"
}

it.effect(
  "gives a served event the configured console logger and the trace event logger, beside the exporter's OTLP logger",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
    const event = yield* eventOn({ settings: collected, http: answering })
    const loggers = event.context.pipe(Context.get(Logger.CurrentLoggers), A.fromIterable)
    const exported = A.filter(event.exporterLoggers, (logger) => logger !== Logger.tracerLogger)
    // The exporter installed one OTLP logger beside Effect's own two. The event wraps the OTLP logger.
    expect(exported).toHaveLength(2)
    const otlp = A.filter(exported, (logger) => logger !== Logger.defaultLogger)
    expect(otlp).toHaveLength(1)
    expect(loggers).toHaveLength(3)
    expect(A.drop(loggers, 1)).toEqual([Logging.loggers.json, Logger.tracerLogger])
    assertTrue(!A.contains(loggers, Logger.defaultLogger), "Effect's own console logger must give way")
  }, Effect.scoped)
)

it.effect(
  "gives a served event the configured level and error reporter",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
    const event = yield* eventOn({ settings: collected, http: answering })
    expect(Context.get(event.context, References.MinimumLogLevel)).toBe("Debug")
    const reporters = event.context.pipe(Context.get(ErrorReporter.CurrentErrorReporters), A.fromIterable)
    expect(reporters).toEqual([Logging.logReporter])
  }, Effect.scoped)
)

it.effect(
  "gives a served event the console logger alone on a stage with no collector",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
    const event = yield* eventOn({ settings: { LOG_FORMAT: "logfmt" }, http: answering })
    const loggers = event.context.pipe(Context.get(Logger.CurrentLoggers), A.fromIterable)
    expect(loggers).toEqual([Logging.loggers.logfmt, Logger.tracerLogger])
  }, Effect.scoped)
)

class SyntheticModelError extends S.TaggedError<SyntheticModelError, { readonly brand: unique symbol }>()(
  "SyntheticModelError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The synthetic diagnostic message" })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The synthetic nested cause" }))
  },
  $I.named("SyntheticModelError", { description: "A named defect for checking trace redaction" })
) {}

layer(TestConsole.layer)("the model collector", (it) => {
  it.effect(
    "exports model defect logs and trace events with a failure kind, while the console retains the original diagnostic",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | S.SchemaError,
      TestConsole.TestConsole
    > {
      const sent: Array<{ readonly url: string; readonly body: string }> = []
      const marker = "synthetic model failure detail"
      const nestedMarker = "synthetic nested model cause"
      const http = HttpClient.make((request) => {
        if (request.body instanceof HttpBody.Uint8Array) {
          sent.push({ url: request.url, body: new TextDecoder().decode(request.body.body) })
        }
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
      })
      yield* Effect.gen(function* () {
        const event = yield* eventOn({ settings: collected, http })
        const defect = Cause.die(SyntheticModelError.make({ message: marker, cause: new Error(nestedMarker) }))
        yield* ErrorReporter.report(defect).pipe(
          Effect.andThen(Effect.failCause(defect)),
          Span.outcome(),
          Effect.withSpan("Model.syntheticFailure"),
          Effect.exit,
          Effect.provideContext(event.context)
        )
      }).pipe(Effect.scoped)
      const payload = (suffix: string) =>
        A.join(
          A.map(
            A.filter(sent, ({ url }) => Str.endsWith(suffix)(url)),
            ({ body }) => body
          ),
          ""
        )
      const logged = payload("/v1/logs")
      const traced = payload("/v1/traces")
      const lines = yield* TestConsole.logLines
      const console = A.join(A.filter(lines, P.isString), "")
      expect(console).toContain(marker)
      expect(console).toContain(nestedMarker)
      expect(logged).toContain("A defect stopped the request")
      expect(logged).toContain("error.type")
      expect(logged).not.toContain(marker)
      const trace = yield* UnknownValue.FromJson.decodeEffect(traced)
      expect(trace).toMatchObject({
        resourceSpans: [
          {
            scopeSpans: [
              {
                spans: expect.arrayContaining([
                  expect.objectContaining({
                    name: "Model.syntheticFailure",
                    status: { code: 2, message: "" },
                    attributes: expect.arrayContaining([
                      { key: "error.type", value: { stringValue: "SyntheticModelError" } }
                    ]),
                    events: expect.arrayContaining([
                      expect.objectContaining({ name: "A defect stopped the request" }),
                      expect.objectContaining({
                        name: "exception",
                        attributes: [
                          { key: "exception.type", value: { stringValue: "SyntheticModelError" } },
                          { key: "exception.message", value: { stringValue: "" } },
                          { key: "exception.stacktrace", value: { stringValue: "SyntheticModelError: " } }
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
      expect(logged).not.toContain(nestedMarker)
      expect(traced).not.toContain(marker)
      expect(traced).not.toContain(nestedMarker)
    })
  )
})
