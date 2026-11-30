/**
 * Logging and error reporting for the API.
 * The one thing a reader must not break: span exporters belong to the request that owns their connection.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import { TraceId } from "@inventory/kernel/Ids"

import type { LogFormat } from "./Settings.config.ts"
import { logSettings } from "./Settings.config.ts"

/**
 * Logging and error reporting for the API.
 *
 * Spans and log annotations come for free: every `Effect.fn("Name")` and every HTTP request is a span, and the
 * identity middleware stamps every span and log line inside a request with the actor and organization ids (never a
 * name). This layer decides the rest from two settings (src/server/Settings.config.ts):
 *
 * - `LOG_LEVEL`: All, Trace, Debug, Info, Warn, Error, Fatal or None. Default Info.
 * - `LOG_FORMAT`: pretty, json, logfmt or structured. Default pretty in development, json in production, which is
 *   what Cloudflare's Workers Logs indexes (`observability` is enabled in wrangler.jsonc).
 *
 * And it reports failures: Effect's HTTP layer hands every failed request to the configured error reporters, and
 * `logReporter` writes each as one log line: a defect with `Cause.pretty`, a refusal with no stack.
 *
 * Teardown: a Worker isolate is evicted without a shutdown hook, so layer finalizers never run there. Nothing here
 * holds a resource that needs one: loggers write to the console synchronously, and request-scoped resources close
 * with their request. In Node (tests), `HttpRouter.toWebHandler`'s `dispose` closes the layer and runs finalizers.
 *
 * Not here: anything that sends spans out of the Worker. A client or exporter built once for the isolate keeps a
 * connection and a batching fiber that belong to the first request, and the Workers runtime will not let a later
 * request wake them (measured on 2026-11-17: Effect DevTools built here connected, then delivered nothing after the
 * first request). They are built per request instead and finished under `waitUntil` (RequestTelemetry.service.ts), which
 * delivered every span of 8 requests out of 8: Effect DevTools on the server in development, with
 * EFFECT_DEVTOOLS_URL. The browser has its own client (src/web/lib/DevTools.layer.ts, VITE_EFFECT_DEVTOOLS), and the Node
 * tests take one when EFFECT_DEVTOOLS_URL is set in the shell (test/server/support/app.ts).
 */
export const layer = (options: { readonly production: boolean }) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const settings = yield* logSettings({ format: options.production ? "json" : "pretty" })
      return Layer.mergeAll(
        Logger.layer([loggers[settings.format]]),
        Layer.succeed(References.MinimumLogLevel, settings.level),
        ErrorReporter.layer([logReporter])
      )
    })
  )

/** The console logger for each `LOG_FORMAT`. */
export const loggers: Record<LogFormat, Logger.Logger<unknown, void>> = {
  pretty: Logger.consolePretty(),
  json: Logger.consoleJson,
  logfmt: Logger.consoleLogFmt,
  structured: Logger.consoleStructured
}

/**
 * What a refusal's line says was refused: the request's method and path (never its query, which can hold a person's
 * search), then the error's tag. Outside a request, the tag alone.
 *
 * @example refusedLine("Forbidden", O.some({ method: "POST", path: "/api/v1/people/mem_tom/role" }))
 * // "Refused POST /api/v1/people/mem_tom/role: Forbidden"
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
 * An error's name as a line says it: the last part of a class identifier ("@beep/inventory/kernel/AccessError/Forbidden"
 * reads "Forbidden"), a plain name as it is.
 */
const shortName = (name: string): string =>
  O.match(A.last(Str.split(name, "/")), { onNone: () => name, onSome: identity })

/** The method and path of the request a fiber serves, when it serves one. */
const requestOf = (context: Context.Context<never>) =>
  O.flatMap(Context.getOption(context, HttpServerRequest.HttpServerRequest), (request) =>
    O.map(HttpServerRequest.toURL(request), (url) => ({ method: request.method, path: url.pathname }))
  )

/** The trace id of the request a fiber serves, as the `reference` a defect's line carries; nothing where no span is. */
const referenceOf = (context: Context.Context<never>): { readonly reference?: TraceId } =>
  O.match(
    O.flatMap(Context.getOption(context, Tracer.ParentSpan), (span) => S.decodeOption(TraceId)(span.traceId)),
    { onNone: () => ({}), onSome: (reference) => ({ reference }) }
  )

/**
 * Writes each failure Effect reports as one log line. A defect (a bug) is written at Error with `Cause.pretty`, its
 * stack included: only a defect carries a stack. A typed failure (a refused write, a missing member, a model that did
 * not answer) is one line with no stack (Benjamin, 2026-11-29, "a routine refusal is one log line with no stack"):
 * what was refused (`refusedLine`), at the level the error declares (`ErrorReporter.severity`: Warn for a 409 and a
 * 429, Info for the rest, `bun run reporting:check`), and who was refused, by the actor and organization ids the
 * identity middleware puts on every line inside a request. Interruptions are not reported.
 *
 * What it can print is safe by construction: a refusal's line names its tag and never its `reason` or another field
 * (an error's own `ErrorReporter.attributes` aside, which hold no row content), `Cause.pretty` prints a defect's tag
 * and stack, schema errors name the field and the rule but never the value, and a secret is a `Redacted` that prints
 * as "<redacted>". It never throws: logging runs as an Effect on the failing fiber's own services, and its exit is
 * dropped.
 */
export const logReporter: ErrorReporter.ErrorReporter = (() => {
  // One line per cause: Effect reports a cause once per reason, and the HTTP layer can report one cause twice. Weak,
  // so a cause already written is let go with it; Effect has no weak collection to use instead.
  const written = new WeakSet<Cause.Cause<unknown>>()
  return ErrorReporter.make(({ attributes, cause, error, fiber, severity }) => {
    if (written.has(cause)) return
    written.add(cause)
    const line = Cause.hasDies(cause)
      ? cause.pipe(
          Cause.pretty,
          Effect.logWithLevel("Error"),
          // The reference the person was shown (`RequestReference`): with it a report finds this line.
          Effect.annotateLogs({ ...attributes, ...referenceOf(fiber.context), "error.kind": "defect" })
        )
      : Effect.logWithLevel(severity)(refusedLine(shortName(error.name), requestOf(fiber.context))).pipe(
          Effect.annotateLogs({ ...attributes, "error.kind": "failure", "error.type": error.name })
        )
    Effect.runSyncExitWith(fiber.context)(line)
  })
})()
