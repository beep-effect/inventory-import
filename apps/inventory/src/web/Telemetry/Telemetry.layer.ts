/**
 * THE BROWSER'S TRACES AND LOGS, to the collector when the server says telemetry is on (src/server/Telemetry.layer.ts).
 * The browser's one runtime (`appRuntime`) runs with the tracer and logger below, which pass everything
 * on to whatever is plugged in. At start the page asks the server once (`GET /api/otlp/status`); off, nothing more
 * happens. On, the exporters (./Otlp.layer.ts, a chunk of its own) are fetched and plugged in: they post to /api/otlp on this
 * origin, which the Worker forwards to the collector, so the page's policy (`connect-src 'self'`) needs nothing new.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Tracer from "effect/Tracer"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { loadChunk } from "@inventory/client/Chunk.browser"

import { OtlpStatus, otlpStatusPath } from "../../api/Otlp.contract.ts"
import { browserReporter, quietConsole } from "./Failures.layer.ts"
import { sendTraceContext, traceContextGate } from "./TraceContext.layer.ts"

let tracer: Tracer.Tracer = Tracer.nativeTracer
let loggers: ReadonlyArray<Logger.Logger<unknown, void>> = []

/**
 * Sends the browser's spans and log lines to `next` from now on.
 *
 * @category programs
 */
export const plugIn = (next: {
  readonly tracer: Tracer.Tracer
  readonly loggers: ReadonlyArray<Logger.Logger<unknown, void>>
}) => {
  tracer = next.tracer
  loggers = next.loggers
  sendTraceContext()
}

const switchingTracer = Tracer.make({ span: (options) => tracer.span(options) })

const switchingLogger = Logger.make((options) => {
  for (const logger of loggers) logger.log(options)
})

/**
 * The tracer and logger the browser's runtime runs with: nothing is sent until `startTelemetry` plugs exporters in.
 * Effect's own console logger is kept beside it in development, and Warn and Error lines print in every stage; a
 * defect is reported through `browserReporter` (./Failures.layer.ts). The HTTP client is the one `startTelemetry` asks with.
 * A request gets a span and sends its trace context only once exporters are plugged in (./TraceContext.layer.ts).
 *
 * @category layers
 */
export const browserTelemetry = Layer.mergeAll(
  Layer.succeed(Tracer.Tracer, switchingTracer),
  // In development Effect's own console logger stays; a deployed stage gets Warn and Error lines only (./Failures.layer.ts).
  Logger.layer(import.meta.env.DEV ? [switchingLogger] : [switchingLogger, quietConsole], {
    mergeWithExisting: import.meta.env.DEV
  }),
  ErrorReporter.layer([browserReporter]),
  FetchHttpClient.layer,
  traceContextGate
)

/** Whether the server forwards the browser's telemetry. False when it cannot say: the page then sends nothing. */
const telemetryIsOn = HttpClient.get(otlpStatusPath).pipe(
  Effect.flatMap(HttpClientResponse.schemaBodyJson(OtlpStatus)),
  Effect.map((answer) => answer.on),
  Effect.catch(() => Effect.as(Effect.logDebug("Telemetry status could not be read; the page sends nothing"), false))
)

/**
 * Asks the server once and, when telemetry is on, loads and plugs in the exporters. Called once, at start.
 *
 * @category programs
 */
export const startTelemetry = Effect.gen(function* () {
  if (!(yield* telemetryIsOn)) return
  // The exporters' code may not load (a deploy replaced it): the app runs on without telemetry, and says so at Warn.
  const exporters = yield* loadChunk(() => import("./Otlp.layer.ts")).pipe(
    Effect.asSome,
    Effect.catchTag("ChunkNotLoaded", () =>
      Effect.logWarning("The telemetry exporters' code did not load").pipe(
        Effect.annotateLogs("error.type", "ChunkNotLoaded"),
        Effect.as(O.none())
      )
    )
  )
  if (O.isSome(exporters)) yield* exporters.value.start
})
