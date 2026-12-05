/**
 * The logging and error reporting both Workers install: the level and the format from two settings, the trace and
 * span ids on every line written inside a span, each log line kept as an event on its span, and one line for each
 * failure Effect reports.
 * The one thing a reader must not break: `Logger.layer` replaces the loggers, so `Logger.tracerLogger` is listed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as Fiber from "effect/Fiber"
import * as Formatter from "effect/Formatter"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import * as Meter from "./Meter.rules.ts"
import { refusals } from "./Refusals.metrics.ts"
import { errorType, logAnnotations } from "./Span.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * How log lines are written: `pretty` (for a person at a terminal), `json` (one JSON object per line, which
 * Cloudflare's Workers Logs indexes), `logfmt` (key=value), or `structured` (one object per line, for a console
 * that renders objects). Default: `pretty` in development, `json` in a production build.
 *
 * @category schemas
 */
// literal-case: a word a person types in the LOG_FORMAT environment variable
export const LogFormat = LiteralKit(["pretty", "json", "logfmt", "structured"]).pipe(
  $I.annotate("LogFormat", { description: "How log lines are written: pretty, json, logfmt or structured." })
)

/**
 * One of the `LogFormat` names.
 *
 * @category models
 */
export type LogFormat = typeof LogFormat.Type

/**
 * The setting as it is written in the environment.
 *
 * @category models
 */
export declare namespace LogFormat {
  // literal-case: a word a person types in the LOG_FORMAT environment variable
  export type Encoded = "pretty" | "json" | "logfmt" | "structured"
}

/**
 * The logging settings.
 *
 * - `LOG_LEVEL`: the least severe entry written. Valid values, most to least verbose: `All`, `Trace`, `Debug`,
 *   `Info`, `Warn`, `Error`, `Fatal`, `None` (exactly as written: `Info`, not `info`). Default `Info`.
 * - `LOG_FORMAT`: see `LogFormat`.
 *
 * @category settings
 */
export const logSettings = (defaults: { readonly format: LogFormat }) =>
  Config.all({
    level: Config.LogLevel("LOG_LEVEL").pipe(Config.withDefault("Info" as const)),
    format: Config.schema(LogFormat, "LOG_FORMAT").pipe(Config.withDefault(defaults.format))
  })

/**
 * The ids that join a log line to its trace: those of the span the logging fiber is in, and nothing outside one.
 * The names are OpenTelemetry's for a log record, in snake case as Workers Logs indexes them.
 *
 * @category rules
 */
export const traceOf = (
  fiber: Fiber.Fiber<unknown, unknown>
): { readonly trace_id?: string; readonly span_id?: string } =>
  fiber.context.pipe(
    Context.getOption(Tracer.ParentSpan),
    O.match({
      onNone: () => ({}),
      onSome: (span) => ({ trace_id: span.traceId, span_id: span.spanId })
    })
  )

/** The ids as the two text formats write them, with the space before them; nothing outside a span. */
const traceText = (fiber: Fiber.Fiber<unknown, unknown>): O.Option<string> =>
  fiber.context.pipe(
    Context.getOption(Tracer.ParentSpan),
    O.map((span) => `trace_id=${span.traceId} span_id=${span.spanId}`)
  )

/** One object per line, with the ids of the line's span. */
const structured = Logger.make<unknown, object>((options) => ({
  ...Logger.formatStructured.log(options),
  ...traceOf(options.fiber)
}))

const pretty = Logger.consolePretty()

/** Renders a reported defect's cause in the console's message, with the original stack for diagnosis. */
const withDefectDetails = (logger: Logger.Logger<unknown, void>): Logger.Logger<unknown, void> =>
  Logger.make((options) => {
    const annotations = options.fiber.getRef(References.CurrentLogAnnotations)
    return logger.log(
      annotations["error.kind"] === "defect" && Cause.hasDies(options.cause)
        ? { ...options, message: Cause.pretty(options.cause), cause: Cause.empty }
        : options
    )
  })

/**
 * Preserves log messages, fields and trace identity at an export boundary while removing raw exception details.
 *
 * @category combinators
 */
export const withoutCauseDetails = <Output>(logger: Logger.Logger<unknown, Output>): Logger.Logger<unknown, Output> =>
  Logger.make((options) => logger.log({ ...options, cause: Cause.empty }))

/**
 * The console logger for each `LOG_FORMAT`, each writing the trace id and span id of the span a line is logged in:
 * as the fields `trace_id` and `span_id` in `json` and `structured`, as two more pairs in `logfmt`, and as a last
 * part of the message in `pretty`. Effect's own console loggers print neither.
 *
 * @category loggers
 */
export const loggers: Record<LogFormat, Logger.Logger<unknown, void>> = R.map(
  {
    pretty: Logger.make((options) =>
      pretty.log({
        ...options,
        message: options.fiber.pipe(
          traceText,
          O.match({
            onNone: () => options.message,
            onSome: (ids) => [...(A.isArray(options.message) ? options.message : [options.message]), ids]
          })
        )
      })
    ),
    json: structured.pipe(Logger.map(Formatter.formatJson), Logger.withConsoleLog),
    logfmt: Logger.withConsoleLog(
      Logger.make((options) =>
        options.fiber.pipe(
          traceText,
          O.match({
            onNone: () => Logger.formatLogFmt.log(options),
            onSome: (ids) => `${Logger.formatLogFmt.log(options)} ${ids}`
          })
        )
      )
    ),
    structured: Logger.withConsoleLog(structured)
  },
  withDefectDetails
)

/**
 * What a refusal's line says was refused: the request's method and path (never its query, which can hold a person's
 * search), then the error's tag. Outside a request, the tag alone.
 *
 * @example refusedLine("Forbidden", O.some({ method: "POST", path: "/api/v1/people/mem_tom/role" }))
 * // "Refused POST /api/v1/people/mem_tom/role: Forbidden"
 *
 * @category rules
 */
export const refusedLine: {
  (request: O.Option<{ readonly method: string; readonly path: string }>): (tag: string) => string
  (tag: string, request: O.Option<{ readonly method: string; readonly path: string }>): string
} = dual(2, (tag: string, request: O.Option<{ readonly method: string; readonly path: string }>): string =>
  O.match(request, {
    onNone: () => `Refused: ${tag}`,
    onSome: ({ method, path }) => `Refused ${method} ${path}: ${tag}`
  })
)

/**
 * An error's name as a line says it: the last part of a class identifier ("@inventory/kernel/Forbidden"
 * reads "Forbidden"), a plain name as it is.
 */
const shortName = (name: string): string =>
  O.match(A.last(Str.split(name, "/")), { onNone: () => name, onSome: identity })

/** The method and path of the request a fiber serves, when it serves one. */
const requestOf = (context: Context.Context<never>) =>
  context.pipe(
    Context.getOption(HttpServerRequest.HttpServerRequest),
    O.flatMap((request) =>
      O.map(HttpServerRequest.toURL(request), (url) =>
        O.match(Context.get(context, RequestLogPath)(url.pathname), {
          onNone: () => ({ method: request.method, path: url.pathname }),
          onSome: (path) => ({ method: request.method, path })
        })
      )
    )
  )

/**
 * The diagnostic pathname for a request's structured refusal line. With no replacement, the line shows the
 * request's ordinary pathname.
 *
 * @category services
 */
export const RequestLogPath = Context.Reference<(path: string) => O.Option<string>>($I.id("RequestLogPath"), {
  defaultValue: () => O.none
})

/** A trace id as OpenTelemetry writes one: 32 small hex digits. */
const TraceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/, { expected: "a trace id of 32 small hex digits" })).pipe(
  $I.annotate("TraceId", { description: "A trace id as OpenTelemetry writes one: 32 small hex digits" })
)

const isTraceId = S.is(TraceId)

/** The trace id of the request a fiber serves, as the `reference` a defect's line carries; nothing where no span is. */
const referenceOf = (context: Context.Context<never>): { readonly reference?: string } =>
  context.pipe(
    Context.getOption(Tracer.ParentSpan),
    O.map((span) => span.traceId),
    O.filter(isTraceId),
    O.match({ onNone: () => ({}), onSome: (reference) => ({ reference }) })
  )

/**
 * Writes each failure Effect reports as one log line. A defect (a bug) is written at Error with `Cause.pretty`, its
 * stack included: only a defect carries a stack. A typed failure (a refused write, a missing member, a model that did
 * not answer) is one line with no stack (Benjamin, 2026-11-29, "a routine refusal is one log line with no stack"):
 * what was refused (`refusedLine`), at the level the error declares (`ErrorReporter.severity`: Warn for a 409 and a
 * 429, Info for the rest, `bun run beep laws reporting`), and who was refused, by the actor and organization ids the
 * identity middleware puts on every line inside a request. Interruptions are not reported.
 *
 * A refusal's line names its tag and its declared `ErrorReporter.attributes`. `Cause.pretty` can print a defect's
 * message as well as its tag and stack. When constructing a defect, keep external input out of its message. Logging
 * runs as an Effect on the failing fiber's own services and drops its exit.
 *
 * @category reporters
 */
export const logReporter: ErrorReporter.ErrorReporter = (() => {
  // One line per cause: Effect reports a cause once per reason, and the HTTP layer can report one cause twice. Weak,
  // so a cause already written is let go with it; Effect has no weak collection to use instead.
  const written = new WeakSet<Cause.Cause<unknown>>()
  return ErrorReporter.make(({ attributes, cause, error, fiber, severity }) => {
    if (written.has(cause)) return
    written.add(cause)
    const string = S.decodeUnknownOption(S.String)
    const details = R.getSomes({
      "app.storage.during": string(attributes["app.storage.during"]),
      "app.not_signed_in.cause": string(attributes["app.not_signed_in.cause"])
    })
    const message: string = refusedLine(shortName(error.name), requestOf(fiber.context))
    const line = Cause.hasDies(cause)
      ? Effect.logError("A defect stopped the request", cause).pipe(
          logAnnotations({
            ...details,
            ...referenceOf(fiber.context),
            "error.kind": "defect",
            "error.type": errorType(error)
          })
        )
      : Effect.logWithLevel(severity)(message).pipe(
          logAnnotations({ ...details, "error.kind": "failure", "error.type": error.name }),
          // Counted as it is said, by the same short name the line carries.
          Effect.andThen(Meter.put(refusals, { "error.type": shortName(error.name) }, 1))
        )
    Effect.runSyncExitWith(fiber.context)(line)
  })
})()

/**
 * Logging and error reporting for a Worker, from two settings:
 *
 * - `LOG_LEVEL`: All, Trace, Debug, Info, Warn, Error, Fatal or None. Default Info.
 * - `LOG_FORMAT`: pretty, json, logfmt or structured. Default pretty in development, json in production, which is
 *   what Cloudflare's Workers Logs indexes.
 *
 * It installs the console logger of the format (`loggers`), which writes the trace and span ids on every line, and
 * keeps `Logger.tracerLogger`, so a line is also an event on the span it was logged in. It reports failures through
 * `logReporter`: a defect with `Cause.pretty`, a refusal as one line with no stack.
 *
 * Teardown: a Worker isolate is evicted without a shutdown hook, so layer finalizers never run there. Nothing here
 * holds a resource that needs one: the loggers write to the console synchronously.
 *
 * **Example** (A Worker's composition)
 *
 * ```ts broken
 * app.pipe(Layer.provideMerge(Logging.layer({ production: true })))
 * ```
 *
 * @category layers
 */
export const layer = (options: { readonly production: boolean }) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const settings = yield* logSettings({ format: options.production ? "json" : "pretty" })
      return Layer.mergeAll(
        Logger.layer([loggers[settings.format], Logger.tracerLogger]),
        Layer.succeed(References.MinimumLogLevel, settings.level),
        ErrorReporter.layer([logReporter])
      )
    })
  )
