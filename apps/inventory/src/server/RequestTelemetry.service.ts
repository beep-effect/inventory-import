/**
 * SPANS OUT OF THE WORKER, ONE REQUEST AT A TIME. The Workers runtime refuses to let one request's I/O be awaited from
 * another: a client built once for the isolate keeps a connection, a batching fiber and timers that belong to the
 * first request, and after that request has answered they never run again. So each request gets its own: its
 * handler runs with their tracer (the context handed to the router's web handler, App.layer.ts `toServe`), and once it has
 * answered and its last span has ended, `done` closes their scope under `waitUntil`, inside the same request, which
 * sends what they hold.
 *
 * **Details**
 *
 * Measured on local workerd (`bun run dev`), 2026-11-17, with a stand-in DevTools server counting what arrived:
 * - one Effect DevTools client for the isolate: connected during the first request, then delivered nothing
 *   (0 spans of 8 requests and of 6 in two runs; in a third it stopped after 4 of 7);
 * - one client per request, as here: 8 requests of 8 each delivered every span (12 or 16 span messages, a start and
 *   an end for each, then a metrics snapshot), answering in 0.03 to 0.06 s after a first one of 0.15 s. With nothing
 *   listening the client's build waits up to a second for the connection (the first request took 1.08 s), so one
 *   such miss turns it off for thirty seconds (`devToolsMissedAt`): the next requests took 0.03 to 0.07 s.
 *
 * Off, the default, nothing here runs: no client is built, no request waits.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import * as DevTools from "effect/devtools/DevTools"

import { $I } from "../internal/identity.ts"
import { devToolsSettings } from "./Settings.config.ts"

/**
 * One request's tracing: the context its handler runs in, and what to run once it has answered.
 *
 * @category models
 */
export type RequestScope = {
  readonly context: Context.Context<never>
  readonly done: Effect.Effect<void>
}

/**
 * What a per-request exporter gives its request: the tracer spans go to, and services the handler runs with.
 *
 * @category models
 */
export type RequestExports = {
  readonly tracer: Tracer.Tracer
  readonly context: Context.Context<never>
}

/**
 * Exporters to a collector, built into one request's scope (closing that scope sends what they hold). None by
 * default; a telemetry module provides them. Effect DevTools, when on, sees every span they see.
 *
 * @category services
 */
export const Collector = Context.Reference<O.Option<(scope: Scope.Scope) => Effect.Effect<RequestExports>>>(
  $I.id("Collector"),
  { defaultValue: () => O.none() }
)

const off: RequestScope = { context: Context.empty(), done: Effect.void }

/**
 * A tracer that hands every span to `tracer` and counts the ones still open, so the flush waits for the request's
 * last span (the HTTP server span ends a moment after the answer is sent) instead of guessing with a delay.
 */
const countingOpenSpans = (tracer: Tracer.Tracer) => {
  let open = 0
  const allEnded = Deferred.makeUnsafe<void>()
  const counting = Tracer.make({
    span(options) {
      const span = tracer.span(options)
      open += 1
      const end = span.end
      span.end = function (endTime, exit) {
        // A span ended once is not counted again: told by its status's case.
        Match.valueTags(span.status, {
          Ended: () => undefined,
          Started: () => {
            end.call(this, endTime, exit)
            open -= 1
            if (open === 0) Deferred.doneUnsafe(allEnded, Exit.void)
          }
        })
      }
      return span
    },
    context: tracer.context
  })
  return {
    tracer: counting,
    settled: Effect.suspend(() => (open > 0 ? Deferred.await(allEnded) : Effect.void))
  }
}

/**
 * When the DevTools client last found nothing listening. Only the instant is retained: nothing here
 * crosses from one request's I/O to another's.
 */
let devToolsMissedAt = O.none<DateTime.Utc>()

/** How long after a miss the DevTools client is left out. */
const devToolsBackOff = Duration.seconds(30)

/** How long a DevTools build takes when nothing answered: it gives up waiting after a second. */
const devToolsGaveUp = Duration.millis(950)

/**
 * The members provided by `RequestTelemetry`.
 *
 * @category services
 */
export interface RequestTelemetryShape {
  /** Starts tracing for one request and hands back the bounded work to schedule under waitUntil. */
  readonly begin: Effect.Effect<RequestScope>
}

/**
 * Per-request tracing for the Worker: `begin` builds it for one request, and the `done` it returns flushes it.
 *
 * @category services
 */
export class RequestTelemetry extends Context.Service<RequestTelemetry, RequestTelemetryShape>()(
  $I.id("RequestTelemetry")
) {
  /**
   * From the settings: an Effect DevTools client per request when EFFECT_DEVTOOLS_URL is set (development builds
   * only), the `Collector`'s exporters when one is provided, nothing at all when neither is.
   */
  static readonly layer = Layer.effect(
    RequestTelemetry,
    Effect.gen(function* () {
      // `import.meta.env.DEV` first, here and where the client is built below: a production build folds both to
      // false and leaves the DevTools client out of the Worker (checked 2026-11-17: no `DevToolsClient` in `dist/`).
      const devTools = import.meta.env.DEV ? yield* devToolsSettings : O.none<URL>()
      const collector = yield* Collector
      if (O.isNone(devTools) && O.isNone(collector)) {
        const begin: RequestTelemetryShape["begin"] = Effect.succeed(off)
        return RequestTelemetry.of({ begin })
      }
      // What one request's scope holds, built into it: the exporters, DevTools around them, and the flush.
      const builtIn = Effect.fnUntraced(function* (scope: Scope.Closeable): Effect.fn.Return<RequestScope> {
        const exports = O.isSome(collector)
          ? yield* collector.value(scope)
          : { tracer: Tracer.nativeTracer, context: Context.empty() }
        const now = yield* DateTime.now
        // DevTools wraps the collector's tracer, so it sees every span the collector does.
        const traced =
          import.meta.env.DEV &&
          O.isSome(devTools) &&
          !O.exists(devToolsMissedAt, (at) => Duration.isLessThanOrEqualTo(DateTime.distance(at, now), devToolsBackOff))
            ? yield* Effect.map(
                Effect.timed(
                  Layer.buildWithScope(
                    DevTools.layer(devTools.value.href).pipe(
                      Layer.provide(Layer.succeed(Tracer.Tracer, exports.tracer))
                    ),
                    scope
                  ).pipe(Effect.provideContext(Context.pick(Metric.MetricRegistry)(exports.context)))
                ),
                ([took, context]) => {
                  // The build gives up waiting after a second: nothing answered.
                  if (Duration.isGreaterThanOrEqualTo(took, devToolsGaveUp)) devToolsMissedAt = O.some(now)
                  return Context.get(context, Tracer.Tracer)
                }
              )
            : exports.tracer
        const counting = countingOpenSpans(traced)
        return {
          context: Context.add(exports.context, Tracer.Tracer, counting.tracer),
          done: Effect.gen(function* () {
            yield* counting.settled.pipe(Effect.timeoutOption("2 seconds"))
            // Scope.close runs finalizers uninterruptibly. Time the join so waitUntil can finish at its deadline
            // even if a finalizer stalls. The OTLP exporters have their own shorter shutdown deadline.
            const closing = yield* Effect.forkDetach(Scope.close(scope, Exit.void))
            yield* Fiber.join(closing).pipe(Effect.timeoutOption("4 seconds"))
          })
        }
      })
      // The scope is opened by hand, since it outlives the request's fiber (`done` closes it under `waitUntil`). So a
      // build that fails, dies or is interrupted closes it here: nobody else holds it yet.
      const begin: RequestTelemetryShape["begin"] = Effect.uninterruptibleMask((restore) =>
        Effect.flatMap(Scope.make("parallel"), (scope) =>
          restore(builtIn(scope)).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))))
        )
      )
      return RequestTelemetry.of({ begin })
    })
  )
}
