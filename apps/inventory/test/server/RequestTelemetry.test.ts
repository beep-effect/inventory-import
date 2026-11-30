import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as UrlParams from "effect/http/UrlParams"
import * as TestClock from "effect/testing/TestClock"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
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
        O.some(
          Effect.fnUntraced(function* (scope): Effect.fn.Return<Tracer.Tracer> {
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
        ["GET", "SameOrigin.check", "Identity.provide"],
        ["GET", "SameOrigin.check", "Identity.provide"],
        ["GET", "SameOrigin.check", "Identity.provide"]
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

it.effect("waitUntil stops waiting at four seconds even when a finalizer cannot be interrupted", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const served = yield* serving(
        O.some((scope) =>
          Scope.addFinalizer(
            scope,
            Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(release)))
          ).pipe(Effect.as(Tracer.nativeTracer))
        )
      )
      const response = yield* served.serve(new Request(`${testOrigin}/api/v1/identity/me`))
      expect(response.status).toBe(200)
      yield* Deferred.await(started)
      yield* TestClock.adjust("3 seconds")
      const before = A.map(served.pending, (fiber) => fiber.pollUnsafe())
      yield* TestClock.adjust("1 second")
      const atDeadline = A.map(served.pending, (fiber) =>
        O.fromUndefinedOr(fiber.pollUnsafe()).pipe(O.exists(Exit.isSuccess))
      )
      yield* Deferred.succeed(release, undefined)
      yield* settled(served.pending)
      expect(before).toEqual([undefined])
      expect(atDeadline).toEqual([true])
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

// What a person types into the Items search or a filter is theirs (Benjamin, 2026-11-29): the request's own span
// would carry the query string, so those two parameters are redacted there (RichSpans.slow.test.ts reads our own).
it.live("a search leaves its words, and a filter its value, in no span attribute", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      const served = yield* serving(
        O.some(() =>
          Effect.succeed(
            Tracer.make({
              span: (options) => {
                const span = new Tracer.NativeSpan(options)
                spans.push(span)
                return span
              }
            })
          )
        )
      )
      const query = yield* S.encodeEffect(ItemQueryParams)(
        ItemQueryParams.make({
          page: 1,
          perPage: 20,
          sort: [],
          filters: [{ id: "name", value: "flangewort", variant: "text", operator: "iLike" }],
          joinOperator: "and",
          search: "steel bracket"
        })
      )
      const address = `${testOrigin}/api/v1/items/page?${UrlParams.toString(UrlParams.fromInput(query))}`
      const answer = yield* served.serve(new Request(address))
      expect(answer.status).toBe(200)
      yield* settled(served.pending)
      const requestSpan = O.match(
        A.findFirst(spans, (span) => span.name === "GET"),
        { onNone: () => ({}), onSome: (span) => R.fromEntries(span.attributes) }
      )
      // Every attribute of every span of the request, as text: none holds a word of the search or the filter.
      const said = A.flatMap(spans, (span) =>
        A.map(A.fromIterable(span.attributes), ([key, value]) => `${span.name} ${key}=${String(value)}`)
      )
      expect(
        A.filter(said, (line) => A.some(["steel", "bracket", "flangewort"], (word) => Str.includes(word)(line)))
      ).toEqual([])
      // The request's own span keeps the parameters' names, so a reader sees a search was made.
      expect(requestSpan).toMatchObject({
        "url.query": expect.stringContaining("search=REDACTED"),
        "url.full": expect.stringContaining("filters=REDACTED")
      })
    })
  )
)

// The scope a request's exporters live in is opened by hand, since it is closed after the request's fiber has ended
// (src/server/RequestTelemetry.service.ts). So each way a request can end without an answer is checked to close it.

it.live("a request whose exporters cannot be built closes the scope they were being built into", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const closed = MutableRef.make(false)
      const served = yield* serving(
        O.some((scope) =>
          Scope.addFinalizer(
            scope,
            Effect.sync(() => {
              MutableRef.set(closed, true)
            })
          ).pipe(Effect.andThen(Effect.die(Invariant.make({ message: "The exporters could not be built" }))))
        )
      )
      const answer = yield* served.serve(new Request(`${testOrigin}/api/v1/identity/me`))
      // Nothing was served, and nothing was handed on: the scope was closed where it was opened.
      expect(answer.status).toBe(500)
      expect(served.pending.length).toBe(0)
      expect(MutableRef.get(closed)).toBe(true)
    })
  )
)

/** Whether a span ended because its fiber was interrupted, and for no other reason. */
const endedInterrupted = (span: Tracer.NativeSpan): boolean =>
  Match.valueTags(span.status, {
    Started: () => false,
    Ended: ({ exit }) => Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
  })

/** A client that can leave: its `signal` goes on a request, and `abort` is the client closing the connection. */
const aClient = (): AbortController => new AbortController()

/**
 * A `fetch` whose tracer records every span and, when the one named `at` starts, makes the request's client leave:
 * the request's `signal` aborts while that span's work is still to run, as it does when a person closes the tab.
 */
const servingUntil = Effect.fnUntraced(function* (at: string): Effect.fn.Return<
  {
    readonly served: Effect.Success<ReturnType<typeof serving>>
    readonly spans: ReadonlyArray<Tracer.NativeSpan>
    readonly closed: MutableRef.MutableRef<boolean>
    readonly signal: AbortSignal
  },
  never,
  Scope.Scope
> {
  const spans: Array<Tracer.NativeSpan> = []
  const closed = MutableRef.make(false)
  const client = aClient()
  const served = yield* serving(
    O.some((scope) =>
      Scope.addFinalizer(
        scope,
        Effect.sync(() => {
          MutableRef.set(closed, true)
        })
      ).pipe(
        Effect.as(
          Tracer.make({
            span: (options) => {
              const span = new Tracer.NativeSpan(options)
              spans.push(span)
              if (options.name === at) client.abort()
              return span
            }
          })
        )
      )
    )
  )
  return { served, spans, closed, signal: client.signal }
})

// A read whose client leaves is in WhenLeft.slow.test.ts, on the real store: the in-memory one answers a read in one
// turn, before the request's `signal` is listened to, so there is nothing here to stop.

it.live("a write whose client leaves runs to its end and answers as it would have", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const { closed, served, signal, spans } = yield* servingUntil("people.add")
      const answer = yield* served.serve(
        new Request(`${testOrigin}/api/v1/people`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: '{"email":"someone@example.com","role":"editor"}',
          signal
        })
      )
      expect(signal.aborted).toBe(true)
      expect(A.filter(spans, endedInterrupted)).toEqual([])
      expect(answer.status).toBe(200)
      yield* settled(served.pending)
      expect(MutableRef.get(closed)).toBe(true)
    })
  )
)
