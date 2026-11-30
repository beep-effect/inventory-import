import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import * as TestClock from "effect/testing/TestClock"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { toTracedServe } from "../../src/server/App.layer.ts"
import { Collector, RequestTelemetry } from "../../src/server/RequestTelemetry.service.ts"
import {
  afterAnswerInto,
  inMemoryApp,
  noNetwork,
  settingsLayer,
  settled,
  testOrigin,
  testSettings
} from "./support/app.ts"

// Tracing that leaves the Worker is built per request (src/server/RequestTelemetry.service.ts): each request gets its own
// exporters, its handler's spans go to them, and they are closed (which sends what they hold) only after the answer,
// once the request's last span has ended, by what the Worker hands to `waitUntil`. Here a recording exporter stands
// in for the collector or the DevTools client, which run the same way.

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

const app = inMemoryApp({
  docs: false,
  http: noNetwork,
  settings: testSettings,
  member: dana,
  ai: OpenRouterTest.off("noKey", ModelId.make("test/model"))
})

/** One recording exporter per request: the spans it was handed, and whether its scope has been closed. */
type Exported = { readonly spans: ReadonlyArray<string>; readonly ended: number; readonly closed: boolean }

/** A `fetch` built as the Worker's, with `collector` per request, and what it handed to `waitUntil`. */
const serving = (collector: O.Option<(scope: Scope.Scope) => Effect.Effect<Tracer.Tracer>>) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const pending: Array<Fiber.Fiber<void>> = []
      const served = toTracedServe({
        app,
        telemetry: RequestTelemetry.layer.pipe(
          Layer.provide(
            Layer.succeed(
              Collector,
              O.map(
                collector,
                (make) => (scope: Scope.Scope) =>
                  Effect.map(make(scope), (tracer) => ({ tracer, context: Context.empty() }))
              )
            )
          ),
          Layer.provide(settingsLayer(testSettings))
        ),
        afterAnswer: afterAnswerInto(pending)
      })
      return { ...served, pending }
    }),
    (served) => served.dispose
  )

it.live("gives each request its own exporters, and closes them after the answer, once its spans have ended", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const exports: Array<Exported> = []
      const served = yield* serving(
        O.some((scope) =>
          Effect.gen(function* () {
            const spans: Array<string> = []
            const ended = MutableRef.make(0)
            const closed = MutableRef.make(false)
            const mine: Exported = {
              spans,
              get ended() {
                return MutableRef.get(ended)
              },
              get closed() {
                return MutableRef.get(closed)
              }
            }
            exports.push(mine)
            yield* Scope.addFinalizer(
              scope,
              Effect.sync(() => {
                MutableRef.set(closed, true)
              })
            )
            return Tracer.make({
              span: (options) => {
                const span = new Tracer.NativeSpan(options)
                spans.push(options.name)
                const end = span.end.bind(span)
                span.end = (endTime, exit) => {
                  MutableRef.update(ended, (count) => count + 1)
                  end(endTime, exit)
                }
                return span
              }
            })
          })
        )
      )
      for (const path of ["/api/v1/identity/me", "/api/v1/activity", "/api/v1/system/status"]) {
        const answer = yield* served.serve(new Request(`${testOrigin}${path}`))
        expect(answer.status).toBe(200)
      }
      // Three requests, three exporters, each with its own request's spans and nobody else's.
      expect(exports.length).toBe(3)
      // The first span of each is its request's own server span ("GET"), then the middleware and the handler.
      expect(A.map(exports, (one) => A.take(one.spans, 3))).toEqual([
        ["GET", "SameOrigin", "Identity"],
        ["GET", "SameOrigin", "Identity"],
        ["GET", "SameOrigin", "Identity"]
      ])
      expect(exports[0]?.spans).toContain("identity.me")
      expect(exports[1]?.spans).toContain("Activities.recent")
      expect(exports[1]?.spans).not.toContain("identity.me")
      // What was handed to `waitUntil` closes each one, and only after every span it was given has ended.
      expect(served.pending.length).toBe(3)
      yield* settled(served.pending)
      for (const one of exports) {
        expect(one.closed).toBe(true)
        expect(one.ended).toBe(one.spans.length)
      }
    })
  )
)

it.live("off, the default: nothing is built, and the request answers as before", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const served = yield* serving(O.none())
      const answer = yield* served.serve(new Request(`${testOrigin}/api/v1/identity/me`))
      expect(answer.status).toBe(200)
      expect(answer.headers.get("cache-control")).toBe("no-store")
      yield* settled(served.pending)
    })
  )
)

it.effect(
  "gives open spans two seconds and a silent exporter four more seconds after the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const closing = yield* Deferred.make<void>()
    const silentCollector = Layer.succeed(
      Collector,
      O.some((scope) =>
        Scope.addFinalizer(
          scope,
          Deferred.succeed(closing, undefined).pipe(Effect.andThen(Effect.never), Effect.interruptible)
        ).pipe(Effect.as({ tracer: Tracer.nativeTracer, context: Context.empty() }))
      )
    )
    const telemetry = yield* RequestTelemetry.layer.pipe(
      Layer.provide(silentCollector),
      Layer.provide(settingsLayer(testSettings)),
      Layer.build,
      Effect.map(Context.get(RequestTelemetry)),
      Effect.orDie
    )
    const request = yield* telemetry.begin
    // Leave a span open, as a request could do when it has already answered.
    yield* Effect.makeSpan("still-open").pipe(Effect.provideContext(request.context))
    const done = yield* request.done.pipe(Effect.forkChild({ startImmediately: true }))
    yield* TestClock.adjust("1999 millis")
    const closedEarly = yield* Deferred.isDone(closing)
    expect(closedEarly).toBe(false)
    yield* TestClock.adjust("1 millis")
    const startedClosing = yield* Deferred.isDone(closing)
    expect(startedClosing).toBe(true)
    yield* TestClock.adjust("3999 millis")
    expect(done.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust("1 millis")
    expect(done.pollUnsafe()).toBeDefined()
    yield* Fiber.join(done)
  })
)
