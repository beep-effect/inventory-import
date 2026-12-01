/**
 * The model Worker's logging on a served event. Alchemy builds every event's context afresh from its telemetry
 * (`buildEventTelemetry`, as the Worker, Durable Object and Workflow bridges call it), so what the Worker installs
 * while it is put together reaches an event only when it is registered for each event. Read here on a runtime context
 * of the test's, which keeps what the Worker registers, and on an event built as the bridges build one: its loggers,
 * its level and its error reporter. What it does not hold: a deployed Worker, and a real collector.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { RuntimeContext } from "alchemy/RuntimeContext"
import * as TelemetryRuntime from "alchemy/TelemetryRuntime"

import * as Logging from "@beep/observability/Logging"

import { ModelObservability } from "../src/Telemetry.layer.ts"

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
const eventOn = Effect.fnUntraced(function* (
  settings: Record<string, string>
): Effect.fn.Return<Event, Config.ConfigError, Scope.Scope> {
  const override = yield* registered()
  const seen = yield* Ref.make<ReadonlyArray<Logger.Logger<unknown, unknown>>>([])
  // The exporter's loggers as it installed them: built from the same layer, which one build memoises.
  const probe = Layer.effectDiscard(
    Effect.flatMap(Logger.CurrentLoggers, (loggers) => Ref.set(seen, A.fromIterable(loggers)))
  ).pipe(Layer.provide(boundExporter))
  const eventOverride = O.match(override, { onNone: () => probe, onSome: (layer) => Layer.merge(layer, probe) })
  const scope = yield* Effect.scope
  const context = yield* TelemetryRuntime.buildEventTelemetry(Context.empty(), scope, eventOverride).pipe(
    Effect.provideService(HttpClient.HttpClient, answering),
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(settings))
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
    const event = yield* eventOn(collected)
    const loggers = A.fromIterable(Context.get(event.context, Logger.CurrentLoggers))
    const exported = A.filter(event.exporterLoggers, (logger) => logger !== Logger.tracerLogger)
    // The exporter installed one OTLP logger beside Effect's own two, and the event keeps that same logger.
    expect(exported).toHaveLength(2)
    const otlp = A.filter(exported, (logger) => logger !== Logger.defaultLogger)
    expect(otlp).toHaveLength(1)
    expect(loggers).toEqual(A.appendAll(otlp, [Logging.loggers.json, Logger.tracerLogger]))
    assertTrue(!A.contains(loggers, Logger.defaultLogger), "Effect's own console logger must give way")
  }, Effect.scoped)
)

it.effect(
  "gives a served event the configured level and error reporter",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
    const event = yield* eventOn(collected)
    expect(Context.get(event.context, References.MinimumLogLevel)).toBe("Debug")
    const reporters = A.fromIterable(Context.get(event.context, ErrorReporter.CurrentErrorReporters))
    expect(reporters).toEqual([Logging.logReporter])
  }, Effect.scoped)
)

it.effect(
  "gives a served event the console logger alone on a stage with no collector",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
    const event = yield* eventOn({ LOG_FORMAT: "logfmt" })
    const loggers = A.fromIterable(Context.get(event.context, Logger.CurrentLoggers))
    expect(loggers).toEqual([Logging.loggers.logfmt, Logger.tracerLogger])
  }, Effect.scoped)
)
