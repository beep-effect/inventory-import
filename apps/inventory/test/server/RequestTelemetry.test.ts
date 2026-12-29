import { expect, it } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Scheduler from "effect/Scheduler"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as UrlParams from "effect/http/UrlParams"
import * as TestClock from "effect/testing/TestClock"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { UnknownValue } from "@beep/schema/Wire"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { Invariant } from "@inventory/kernel/Invariant"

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
import { dana } from "./support/members.ts"
import { endedInterrupted, recordingTracer } from "./support/spans.ts"

// Tracing that leaves the Worker is built per request: each request gets its own
// exporters, its handler's spans go to them, and they are closed (which sends what they hold) only after the answer,
// once the request's last span has ended, by what the Worker hands to `waitUntil`. Here a recording exporter stands
// in for the collector or the DevTools client, which run the same way.

const app = inMemoryApp({
  docs: false,
  http: noNetwork,
  settings: testSettings,
  member: dana,
  ai: OpenRouterTest.off("NoKey", ModelId.make("test/model"))
})

/** One recording exporter per request: the spans it was handed, and whether its scope has been closed. */
type Exported = { readonly spans: ReadonlyArray<string>; readonly ended: number; readonly closed: boolean }

/** The collector's stand-in as a layer: the one place this file provides `Collector`. */
const collecting = (exporters: typeof Collector.Service) => Layer.succeed(Collector, exporters)

/** A `fetch` built as the Worker's, with `collector` per request, and what it handed to `waitUntil`. */
const serving = (collector: O.Option<(scope: Scope.Scope) => Effect.Effect<Tracer.Tracer>>) =>
  Effect.contextWith((context: Context.Context<never>) => {
    const time = context.pipe(Context.pick(Clock.Clock, Scheduler.Scheduler), Layer.succeedContext)
    return Effect.acquireRelease(
      Effect.sync(() => {
        const pending: Array<Fiber.Fiber<void>> = []
        const served = toTracedServe({
          app: Layer.merge(app, time),
          telemetry: RequestTelemetry.layer.pipe(
            Layer.provide(
              collector.pipe(
                O.map(
                  (make) => (scope: Scope.Scope) =>
                    Effect.map(make(scope), (tracer) => ({ tracer, context: Context.empty() }))
                ),
                collecting
              )
            ),
            Layer.provide(settingsLayer(testSettings)),
            Layer.merge(time)
          ),
          afterAnswer: afterAnswerInto(pending)
        })
        return { ...served, pending }
      }),
      (served) => served.dispose
    )
  })

it.live(
  "gives each request its own exporters, and closes them after the answer, once its spans have ended",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const exports: Array<Exported> = []
    const served = yield* serving(
      O.some(
        Effect.fnUntraced(function* (scope: Scope.Scope): Effect.fn.Return<Tracer.Tracer> {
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
                MutableRef.update(ended, Num.increment)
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
      ["GET", "SameOrigin.check", "ReaderMiddleware.provide"],
      ["GET", "SameOrigin.check", "ReaderMiddleware.provide"],
      ["GET", "SameOrigin.check", "ReaderMiddleware.provide"]
    ])
    const [first, second] = exports
    assertDefined(first)
    assertDefined(second)
    expect(first.spans).toContain("Identity.provide")
    expect(first.spans).toContain("identity.me")
    expect(second.spans).toContain("Activities.recent")
    expect(second.spans).not.toContain("identity.me")
    // What was handed to `waitUntil` closes each one, and only after every span it was given has ended.
    expect(served.pending.length).toBe(3)
    yield* settled(served.pending)
    for (const one of exports) {
      expect(one.closed).toBe(true)
      expect(one.ended).toBe(one.spans.length)
    }
  }, Effect.scoped)
)

it.live(
  "off, the default: nothing is built, and the request answers as before",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const served = yield* serving(O.none())
    const answer = yield* served.serve(new Request(`${testOrigin}/api/v1/identity/me`))
    expect(answer.status).toBe(200)
    expect(answer.headers.get("cache-control")).toBe("no-store")
    yield* settled(served.pending)
  }, Effect.scoped)
)

it.effect(
  "gives open spans two seconds and a silent exporter four more seconds after the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const closing = yield* Deferred.make<void>()
    const silentCollector = collecting(
      O.some((scope: Scope.Scope) =>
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

it.effect(
  "waitUntil stops waiting at four seconds even when a finalizer cannot be interrupted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const started = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    yield* Effect.addFinalizer(() => Deferred.succeed(release, undefined))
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
  }, Effect.scoped)
)

// What a person types into the Items search or a filter is private: a request's own span would carry the query
// string, so those two parameters are redacted there on any address that carries them (the Items page now asks the
// catalog's model; RichSpans.slow.test.ts reads that query's spans).
it.live(
  "a search leaves its words, and a filter its value, in no span attribute",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const recording = recordingTracer()
    const served = yield* serving(O.some(() => Effect.succeed(recording.tracer)))
    const query = yield* ItemQueryParams.encodeEffect(
      ItemQueryParams.make({
        page: 1,
        perPage: 20,
        sort: [],
        filters: [{ id: "name", value: "flangewort", variant: "text", operator: "iLike" }],
        joinOperator: "and",
        search: "steel bracket"
      })
    )
    const address = `${testOrigin}/api/v1/activity?${UrlParams.toString(UrlParams.fromInput(query))}`
    const answer = yield* served.serve(new Request(address))
    expect(answer.status).toBe(200)
    yield* settled(served.pending)
    const spans = recording.spans()
    const requestSpan = A.findFirst(spans, (span) => span.name === "GET")
    assertTrue(O.isSome(requestSpan), "expected the request's own span")
    // Every attribute of every span of the request, as text: none holds a word of the search or the filter.
    const said = A.flatMap(spans, (span) =>
      A.map(A.fromIterable(span.attributes), ([key, value]) => `${span.name} ${key}=${String(value)}`)
    )
    expect(
      A.filter(said, (line) => A.some(["steel", "bracket", "flangewort"], (word) => Str.includes(word)(line)))
    ).toEqual([])
    // The request's own span keeps the parameters' names, so a reader sees a search was made.
    expect(R.fromEntries(requestSpan.value.attributes)).toMatchObject({
      "url.query": expect.stringContaining("search=REDACTED"),
      "url.full": expect.stringContaining("filters=REDACTED")
    })
  }, Effect.scoped)
)

it.live(
  "a malformed import row selector leaves its value in no span attribute",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const recording = recordingTracer()
    const served = yield* serving(O.some(() => Effect.succeed(recording.tracer)))
    const rejectedValue = "private-row-selector"
    const address = `${testOrigin}/api/v1/imports/00000000-0000-4000-8000-000000000045?row=${rejectedValue}`
    const answer = yield* served.serve(new Request(address))
    expect(answer.status).toBe(400)
    yield* settled(served.pending)
    const spans = recording.spans()
    const requestSpan = A.findFirst(spans, (span) => span.name === "GET")
    assertSome(
      O.map(requestSpan, (span) => {
        const attributes = R.fromEntries(span.attributes)
        return [attributes["url.query"], Str.includes("row=REDACTED")(String(attributes["url.full"]))]
      }),
      ["row=REDACTED", true]
    )
    expect(
      A.some(spans, (span) =>
        A.some(A.fromIterable(span.attributes), ([, value]) => Str.includes(rejectedValue)(String(value)))
      )
    ).toBe(false)
  }, Effect.scoped)
)

it.live(
  "model upgrades use bounded trace paths and queries even when routing refuses them",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const recording = recordingTracer()
    const served = yield* serving(O.some(() => Effect.succeed(recording.tracer)))
    const supplied = "private-live-read"
    const rejectedMember = "mem_private_address"
    const read = yield* UnknownValue.FromJson.encodeEffect({ id: "request", tag: supplied, payload: {} })
    const unknownModel = "private-undeclared-model"
    const memberPath = "/api/model/usage/member"
    const legacyPath = `${memberPath}/REDACTED`
    const cases = [
      { path: memberPath, diagnostic: memberPath, status: 400 },
      { path: `${memberPath}/${rejectedMember}`, diagnostic: legacyPath, status: 400 },
      { path: `${memberPath}/${Str.repeat(12)(rejectedMember)}`, diagnostic: legacyPath, status: 404 },
      { path: `${memberPath}/${rejectedMember}%ZZ`, diagnostic: legacyPath, status: 404 },
      { path: `${memberPath}/${rejectedMember}/extra`, diagnostic: legacyPath, status: 404 },
      { path: `/%61PI//MODEL/usage/MeMbEr/${rejectedMember}`, diagnostic: legacyPath, status: 400 },
      { path: `/api/model/${unknownModel}/member/${rejectedMember}`, diagnostic: "/api/model/REDACTED", status: 404 }
    ]
    for (const { path, diagnostic, status } of cases) {
      const from = recording.spans().length
      const address = new URL(`${testOrigin}${path}`)
      address.searchParams.set("member", rejectedMember)
      address.searchParams.set("read", read)
      const answer = yield* served.serve(new Request(address, { headers: R.singleton("upgrade", "websocket") }))
      expect(answer.status).toBe(status)
      yield* settled(served.pending)
      const spans = A.drop(recording.spans(), from)
      const http = A.filter(spans, (span) => span.attributes.has("url.path"))
      expect(A.map(http, (span) => R.fromEntries(span.attributes))).toEqual([
        expect.objectContaining({
          "url.path": diagnostic,
          "url.query": "member=REDACTED&read=REDACTED",
          "url.full": expect.stringContaining(`${diagnostic}?member=REDACTED&read=REDACTED`),
          "http.response.status_code": status
        })
      ])
      expect(
        A.some(spans, (span) =>
          A.some(
            [supplied, rejectedMember, unknownModel],
            (privateValue) =>
              Str.includes(privateValue)(span.name) ||
              A.some(A.fromIterable(span.attributes), ([, value]) => Str.includes(privateValue)(String(value)))
          )
        )
      ).toBe(false)
    }
  }, Effect.scoped)
)

it.live(
  "retains the normal path and a benign query on an unrelated request",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const recording = recordingTracer()
    const served = yield* serving(O.some(() => Effect.succeed(recording.tracer)))
    const answer = yield* served.serve(new Request(`${testOrigin}/api/v1/system/status?mode=summary`))
    expect(answer.status).toBe(200)
    yield* settled(served.pending)
    expect(
      A.map(
        A.filter(recording.spans(), (span) => span.attributes.has("url.path")),
        (span) => R.fromEntries(span.attributes)
      )
    ).toEqual([
      expect.objectContaining({
        "url.path": "/api/v1/system/status",
        "url.query": "mode=summary",
        "url.full": expect.stringContaining("/api/v1/system/status?mode=summary")
      })
    ])
  }, Effect.scoped)
)

// The scope a request's exporters live in is opened by hand, since it is closed after the request's fiber has ended
// (`RequestTelemetry`). So each way a request can end without an answer is checked to close it.

it.live(
  "a request whose exporters cannot be built closes the scope they were being built into",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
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
  }, Effect.scoped)
)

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
  const closed = MutableRef.make(false)
  const client = aClient()
  const recording = recordingTracer({
    onStart: (name) => {
      if (name === at) client.abort()
    }
  })
  const served = yield* serving(
    O.some((scope) =>
      Scope.addFinalizer(
        scope,
        Effect.sync(() => {
          MutableRef.set(closed, true)
        })
      ).pipe(Effect.as(recording.tracer))
    )
  )
  return { served, spans: recording.spans(), closed, signal: client.signal }
})

// A read whose client leaves is in WhenLeft.slow.test.ts, on the real store: the in-memory one answers a read in one
// turn, before the request's `signal` is listened to, so there is nothing here to stop.

it.live(
  "a write whose client leaves runs to its end and answers as it would have",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { closed, served, signal, spans } = yield* servingUntil("people.add")
    const answer = yield* served.serve(
      new Request(`${testOrigin}/api/v1/people`, {
        method: "POST",
        headers: R.singleton("content-type", "application/json"),
        body: '{"email":"someone@example.com","role":"editor"}',
        signal
      })
    )
    expect(signal.aborted).toBe(true)
    expect(A.filter(spans, endedInterrupted)).toEqual([])
    // Nobody has set up this organization, and the write went on to ask the model for that after the client had left.
    expect(answer.status).toBe(409)
    const refusal: unknown = yield* Effect.promise(() => answer.json())
    expect(refusal).toMatchObject({ reason: "People can be changed once an operator has set up this organization." })
    yield* settled(served.pending)
    expect(MutableRef.get(closed)).toBe(true)
  }, Effect.scoped)
)
