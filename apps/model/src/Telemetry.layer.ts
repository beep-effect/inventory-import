/**
 * Where the model's Worker sends its own spans, logs and metrics (host-05): the library's (`Domain.send`,
 * `Domain.decide`, `Domain.view`, `domain.commands` and the rest, `@alchemy.run/domain/src/Telemetry.layer.ts`) and the
 * session's, through Alchemy's OTLP exporter, which the runtime builds into each event's scope and flushes
 * under `waitUntil` once it sends the answer.
 *
 * Which stages, and where to: the same rule and the same collector as Cloudflare's own traces and logs of the site
 * (Benjamin, 2026-11-26, "Same rule, same collector"): staging and production when their environment names a
 * collector. The stack applies `telemetryFor` and hands this Worker the collector's base address and authorization.
 * Local development gives both Workers the explicit OTLP endpoint and headers from `.dev.vars`. Alchemy's event
 * exporter reads those standard bindings directly. With no endpoint, nothing waits on a collector.
 *
 * The one thing not to break: a span says whose call it was by ids only. The session middleware puts the member's ids
 * and role on the call's span and on every span inside it (`Session.layer.ts`), never a name or an email; the library adds
 * the instance's id (`domain.id`, `domain.stream`), which for the usage model is the organization's id.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import type * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"
import type * as HttpClient from "effect/http/HttpClient"

import { layer as eachEvent, layerOtlp } from "alchemy/Telemetry"
import * as TelemetryRuntime from "alchemy/TelemetryRuntime"

import * as Logging from "@beep/observability/Logging"
import * as Span from "@beep/observability/Span"

import { $I } from "./internal/identity.ts"

/**
 * The stage's collector as the stack hands it to this Worker: its base address, to which each signal's OTLP path is
 * added (`/v1/traces`, `/v1/logs`, `/v1/metrics`), and the `authorization` header it asks for, when it asks for one.
 *
 * @category schemas
 */
export class Collector extends S.Opaque<Collector, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The collector's base OTLP/HTTP address, https" })),
    authorization: S.String.pipe(
      S.Redacted,
      S.Option,
      S.annotateKey({ description: "The authorization header the collector asks for, a secret, when it asks for one" })
    )
  }).pipe($I.annotate("Collector", { description: "Where the model's Worker sends its own telemetry" }))
) {}

/**
 * `Collector` as it is written: the same base address, and the header still a secret.
 *
 * @category models
 */
export declare namespace Collector {
  export interface Encoded {
    readonly url: string
    readonly authorization: O.Option<Redacted.Redacted<string>>
  }
}

/**
 * The collector the stack gives the model's Worker: none unless the stage's plan names one and its environment sets
 * the address, as `telemetryFor` says.
 *
 * @category references
 */
export const ModelWorkerCollector = Context.Reference<O.Option<Collector>>($I.id("ModelWorkerCollector"), {
  defaultValue: O.none
})

/**
 * The Worker's exporter for `collector`: Alchemy's OTLP exporter to its base address with its header, or nothing at
 * all. Built while the Worker is put together, where it binds the address and the header onto the Worker (the header
 * as a secret); a running Worker reads them back on each event.
 *
 * **Example** (A stage with no collector)
 *
 * ```ts broken
 * exporterFor(O.none()) // Layer.empty: no exporter is bound
 * ```
 *
 * @category layers
 */
export const exporterFor = (collector: O.Option<Collector>): Layer.Layer<never> =>
  O.match(collector, {
    onNone: () => Layer.empty,
    onSome: ({ url, authorization }) => layerOtlp({ url, headers: R.getSomes({ authorization }) })
  })

/**
 * The model Worker's exporter, for the collector the stack gave it (`ModelWorkerCollector`).
 *
 * @category layers
 */
export const ModelTelemetry = ModelWorkerCollector.pipe(Effect.map(exporterFor), Layer.unwrap)

/**
 * The model Worker's logging and error reporting: the one layer the site's Worker installs too
 * (`@beep/observability/Logging`), so it honours `LOG_LEVEL` and `LOG_FORMAT`, writes the trace and span ids on every
 * line, and reports a defect as one line with its stack and a refusal as one line without. JSON unless `LOG_FORMAT`
 * says otherwise: a deployed Worker's lines are read by Workers Logs.
 *
 * @category layers
 */
export const ModelLogging = Logging.layer({ production: true })

/**
 * The exporter Alchemy builds into each event, for the destinations bound onto the Worker (`layerOtlp`), or nothing
 * when none is bound. Alchemy types it with any requirement and any failure. It reads its destinations from the
 * event's `ConfigProvider` and sends through the event's `HttpClient`, and turns a configuration it cannot read into a
 * warning and no exporter, so it never fails; the type says it may, which is only wider.
 */
const boundExporter: Layer.Layer<never, Config.ConfigError, ConfigProvider.ConfigProvider | HttpClient.HttpClient> =
  TelemetryRuntime.fromBoundConfig

/** The console loggers `ModelLogging` chooses between, and the two Effect installs by default. */
const consoleLoggers = A.appendAll(R.values(Logging.loggers), [Logger.defaultLogger, Logger.tracerLogger])

/**
 * The model Worker's logging on each event it serves: a request, a Durable Object's call, a workflow's run. Alchemy
 * builds every event's context afresh from its telemetry, so the loggers the Worker installed while it was put
 * together never reach a served request. This is the same logging as `ModelLogging` (`LOG_LEVEL`, `LOG_FORMAT`, the
 * trace event logger and the error reporter), built on the event's own exporter (`fromBoundConfig`, the one Alchemy
 * builds for the event, so it is built once). The console keeps diagnostics. The export loggers and tracer keep
 * the failure type and correlation fields while omitting exception details.
 */
const ModelEventLogging = Layer.unwrap(
  Effect.gen(function* () {
    const settings = yield* Logging.logSettings({ format: "json" })
    const installed = yield* Logger.CurrentLoggers
    const context = yield* Effect.context<never>()
    const tracer = Context.getOption(context, Tracer.Tracer)
    const exported = A.map(
      A.filter(A.fromIterable(installed), (logger) => !A.contains(consoleLoggers, logger)),
      Logging.withoutCauseDetails
    )
    return Layer.mergeAll(
      Logger.layer([...exported, Logging.loggers[settings.format], Logger.tracerLogger]),
      Layer.succeed(References.MinimumLogLevel, settings.level),
      ErrorReporter.layer([Logging.logReporter]),
      O.match(tracer, {
        onNone: () => Layer.empty,
        onSome: (exporter) => Layer.succeed(Tracer.Tracer, Span.withoutExceptionDetails(exporter))
      })
    )
  })
).pipe(Layer.provide(boundExporter))

/**
 * What the model's Worker installs beside its models: its exporter, its logging while it is put together, and the
 * same logging registered for every event it serves (`ModelEventLogging`).
 *
 * @category layers
 */
export const ModelObservability = Layer.mergeAll(ModelTelemetry, ModelLogging, eachEvent(ModelEventLogging))
