/**
 * The browser's OTLP exporters, a chunk fetched only when the server says telemetry is on (./Telemetry.layer.ts). They post
 * to /api/otlp on this origin, which the Worker forwards to the collector. A browser keeps a page alive, so unlike the
 * Worker's these live as long as the page and send on a timer; what is waiting is sent when the page is hidden.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as OtlpExporter from "effect/observability/OtlpExporter"
import * as OtlpLogger from "effect/observability/OtlpLogger"
import * as OtlpMetrics from "effect/observability/OtlpMetrics"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import * as OtlpTracer from "effect/observability/OtlpTracer"

import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import { AppPath } from "@/Shell/values/AppPath.value"

import { otlpSignalPath } from "../../api/Otlp.contract.ts"
import { exportedLogger } from "./Failures.layer.ts"
import { pageLoads } from "./Otlp.metrics.ts"
import { plugIn } from "./Telemetry.layer.ts"

// Each page load is its own instance: its counters start at zero, so without an id of its own every page's
// `web_page_loads` would be one series stuck at 1, however many pages were opened.
const resource = {
  serviceName: "inventory-web",
  attributes: {
    "deployment.environment.name": import.meta.env.DEV ? "development" : "production",
    "service.instance.id": SecureRandom.uuidV4Unsafe()
  }
}

const exporters = Layer.mergeAll(
  Layer.effect(
    Tracer.Tracer,
    OtlpTracer.make({ url: otlpSignalPath("traces"), resource, exportInterval: "2 seconds" })
  ),
  Layer.effectDiscard(OtlpMetrics.make({ url: otlpSignalPath("metrics"), resource, exportInterval: "10 seconds" })),
  Logger.layer([OtlpLogger.make({ url: otlpSignalPath("logs"), resource, exportInterval: "2 seconds" })])
).pipe(
  Layer.provideMerge(OtlpExporter.layerFlusher),
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer)
)

/**
 * The page's known first path segment, or "other" for a path the app does not recognize.
 *
 * @category getters
 */
export const pageRoute = (path: string): string => {
  const page = O.map(A.get(Str.split("/")(path), 1), (segment) => `/${segment}`)
  return O.isSome(page) && S.is(AppPath)(page.value) ? page.value : "other"
}

/** The exporters built into `scope`, plugged into the browser's runtime, and one line that says so. */
const startedIn = Effect.fnUntraced(function* (scope: Scope.Closeable): Effect.fn.Return<void> {
  const context = yield* Layer.buildWithScope(exporters, scope)
  plugIn({
    tracer: context.pipe(Context.get(Tracer.Tracer), Span.withoutExceptionDetails),
    loggers: context.pipe(Context.get(Logger.CurrentLoggers), A.fromIterable, A.map(exportedLogger))
  })
  const flusher = Context.get(context, OtlpExporter.Flusher)
  const services = yield* Effect.context<never>()
  const flush = flusher.flush.pipe(
    Effect.catchCause((cause) => Effect.logWarning("Browser telemetry could not flush", cause))
  )
  const run = Effect.runForkWith(services)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") run(flush)
  })
  yield* Meter.put(pageLoads, { "http.route": pageRoute(window.location.pathname) }, 1)
  yield* Effect.logInfo("Browser telemetry started")
})

/**
 * Builds the exporters for the life of the page, plugs them into the browser's runtime, and says so in one line. Their
 * scope is opened by hand and never closed while they run: a page has no moment to close it, and what waits is sent
 * when the page is hidden. If they cannot be started, the scope is closed here, so half of them are not left running.
 *
 * @category programs
 */
export const start = Effect.uninterruptibleMask((restore) =>
  Effect.flatMap(Scope.make(), (scope) =>
    restore(startedIn(scope)).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))))
  )
)
