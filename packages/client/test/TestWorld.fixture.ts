/**
 * The client's tests on the test's own clock: one way to build a registry whose every runtime keeps the time of the
 * `it.effect` test that built it, so a test moves time with `TestClock.adjust` and never waits for real.
 *
 * Build the world, in an `it.effect` test (its `TestClock` stands at 0 until the test moves it):
 *
 *     const registry = yield* registryOnTestClock({ api: layer, initialValues: [provideMember(signedIn)], idleTTL: O.none() })
 *     registry.mount(rows)
 *     yield* TestClock.adjust("200 millis") // a stand-in written `answersAfter("200 millis")` answers
 *     yield* settle // what the read does once answered (`later` in `@inventory/client/Api.runtime`)
 *     expect(AsyncResult.value(registry.get(rows))).toEqual(O.some("rows"))
 *
 * `api` is the layer a test gives `provideApi`; the test's `Clock` and `Scheduler` are merged into it, and the API's
 * runtime is held for the test, as the app's root holds it for the page. Then everything `@inventory/client/Api.runtime` times
 * runs on the test's clock: a read's start (`askAgain`'s `since` is compared with it), the time an answer was given
 * and its age, a write's retries (400 ms exponential, jittered: adjust by 1.2 times each step), the five minutes
 * `keepUnwatched` holds a read, the turn `later` waits; so do the model atoms' live reads, `askedAgainWhenBack`'s half
 * minute, and `apiNow` (the catalog's `lastAnswered`). A runtime the atoms do not own (a `ManagedRuntime` for
 * `makeApi`'s `call`, `callWrite` and `fork`) takes `yield* onTestClock(layer)`.
 *
 * A stand-in server that answers after N millis of test time: `answersAfter("200 millis")(Effect.succeed(rows))`. The
 * request stays out until the test moves the clock past it. It waits on the clock of the runtime it runs on, so it is
 * test time only on a runtime built by `registryOnTestClock` or `onTestClock`. On a live runtime it is a real wait, and
 * one the waits law does not see (`Effect.delay` is among the forms it passes).
 *
 * Moving time: `yield* TestClock.adjust("200 millis")` runs every sleep due by then, in order. A wait in the test's own
 * fiber hangs (nothing moves the clock while it waits): fork it, adjust, then join. An adjust returns once the woken
 * atoms have run, but a write they leave to `later` runs one turn after: `settle` before reading it.
 *
 * Letting work finish without a real sleep: `yield* settle` gives every fiber already started its turns of the scheduler
 * with time standing still (a request answered at once, the turn `later` waits, a refresh it starts), and returns. It
 * counts turns, not millis, so a busy machine changes nothing. A chain longer than its turns takes a second `settle`.
 *
 * What never follows the test's clock, because a library reads the wall clock there, not ours:
 *
 * - the registry's idle sweep (`idleTTL` here, `defaultIdleTTL`, `Atom.setIdleTTL`): `setTimeout` and `Date.now()` in the atom registry;
 * - `Atom.swr`'s staleness (a read's `freshEnough`, one second): `Date.now()`, against the
 *   answer's `AsyncResult` timestamp, itself `Date.now()` for a request's answer. An answer a screen gave a read is
 *   stamped from the runtime's clock, so on the test's clock it reads as long stale to `Atom.swr`;
 * - `Atom.debounce`: `setTimeout`;
 * - what runs on Effect's default runtime: `sayError`'s log, and `request` (`@inventory/client/Http.browser`), whose fetch runs
 *   on a runtime of its own.
 *
 * A test that crosses the idle sweep or `Atom.swr`'s freshness fakes the library's wall clock with vi, scoped to the
 * test: `yield* libraryClockFaked` first, then `yield* libraryTimePasses("300 millis")` where the library's time has to
 * pass. No test sleeps for real.
 * decision: 2026-11-29-vi-timers-for-the-idle-sweep-only
 * decision: 2026-11-29-the-law-has-named-exceptions
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Scheduler from "effect/Scheduler"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpServer from "effect/http/HttpServer"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Mock } from "vitest"
import { vi } from "vitest"

import { apiRuntime, provideApi } from "@inventory/client/Api.runtime"

/** The test's clock and scheduler, as a layer for a runtime: the two `it.effect` gives the test's own fiber. */
export const testTime: Effect.Effect<Layer.Layer<never>> = Effect.map(Effect.context<never>(), (services) =>
  Layer.mergeAll(
    services.pipe(Context.get(Clock.Clock), Layer.succeed(Clock.Clock)),
    services.pipe(Context.get(Scheduler.Scheduler), Layer.succeed(Scheduler.Scheduler))
  )
)

/** `layer` with the test's clock and scheduler merged in, for a runtime the test builds itself. */
export const onTestClock = <R>(layer: Layer.Layer<R>): Effect.Effect<Layer.Layer<R>> =>
  Effect.map(testTime, (time) => Layer.merge(layer, time))

/**
 * A registry whose API runtime runs on the test's clock: `provideApi(api)` with the test's time in it, then
 * `initialValues` (a member, who is signed in), and the idle sweep at `idleTTL` when given (on the wall clock). The
 * runtime is held for the test's life, as the app's root holds it for the page's (its `sessionAskedAgain` keeps a timer
 * on it): an answer a test gives a read before anything is read is then stamped on the test's clock too, never on the
 * wall clock that stands in while no runtime is built.
 */
export const registryOnTestClock = <R>(options: {
  readonly api: Layer.Layer<R>
  readonly initialValues: ReadonlyArray<readonly [Atom.Atom<unknown>, unknown]>
  readonly idleTTL: O.Option<number>
}): Effect.Effect<AtomRegistry.AtomRegistry, never, Scope.Scope> =>
  options.api.pipe(
    onTestClock,
    Effect.flatMap((api) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const registry = AtomRegistry.make({
            initialValues: [provideApi(api), ...options.initialValues],
            ...R.getSomes({ defaultIdleTTL: options.idleTTL })
          })
          registry.mount(apiRuntime)
          return registry
        }),
        (registry) => Effect.sync(() => registry.dispose())
      )
    )
  )

/**
 * A stand-in's answer, given `after` the request reached it, on the clock of the runtime it runs on: test time on a
 * runtime `registryOnTestClock` or `onTestClock` built, a real wait the waits law does not see on a live one.
 */
export const answersAfter =
  (after: Duration.Input) =>
  <A, E>(answer: Effect.Effect<A, E>): Effect.Effect<A, E> =>
    Effect.delay(answer, after)

/** The scheduler's turns `settle` gives: each hop of a chain of work (an answer, `later`, a refresh) takes one. */
const turnsToSettle = 10

/** Lets the work already started run to its next wait, with time standing still: turns of the scheduler, no sleep. */
export const settle: Effect.Effect<void> = Effect.replicateEffect(Effect.yieldNow, turnsToSettle, { discard: true })

/**
 * The library's wall clock faked for the rest of the test's scope, then put back: vi's fake `setTimeout`,
 * `clearTimeout` and `Date`, for the two places in `effect/reactivity` that read the wall clock and no `Clock`: the
 * registry's idle sweep (`setTimeout` and `Date.now()`) and `Atom.swr`'s
 * freshness (`Date.now()`, against the `Date.now()` stamp `AsyncResult` puts on an
 * answer). Yield it first in the test, before the registry is built, so every timer the sweep sets is a fake one.
 * Effect's own scheduler turns on `setImmediate`, which is left real, and the test's `TestClock` is not touched: the
 * two clocks move apart, each only when the test moves it (`TestClock.adjust` for ours, `libraryTimePasses` for the
 * library's).
 */
export const libraryClockFaked: Effect.Effect<void, never, Scope.Scope> = Effect.acquireRelease(
  Effect.sync(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
  }),
  () =>
    Effect.sync(() => {
      vi.useRealTimers()
    })
)

/**
 * `by` of the library's wall clock passes (under `libraryClockFaked`), with the test's clock standing still: the idle
 * sweep and `Atom.swr`'s freshness see the time go by. It settles first, since the registry sets a sweep's timer one
 * turn after an atom is let go, and again after, so what the sweep let go has run when it returns.
 */
export const libraryTimePasses = (by: Duration.Input): Effect.Effect<void> =>
  settle.pipe(
    Effect.andThen(
      Effect.sync(() => {
        vi.advanceTimersByTime(Duration.toMillis(Duration.fromInputUnsafe(by)))
      })
    ),
    Effect.andThen(settle)
  )

/** A native fetch whose server never answers. The test can inspect each transport signal as the call starts. */
export const heldFetch = Effect.gen(function* () {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  const arrived = yield* Queue.unbounded<void>()
  const handler = Queue.offer(arrived, undefined).pipe(Effect.andThen(Effect.never), Effect.interruptible)
  yield* HttpServer.serveEffect()(handler).pipe(Effect.provideContext(server))
  const href = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
  const spy = vi.spyOn(globalThis, "fetch")
  vi.stubGlobal("location", { href })
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      spy.mockRestore()
    })
  )
  const started = Queue.take(arrived).pipe(
    Effect.andThen(() =>
      A.last(spy.mock.calls).pipe(
        O.flatMap(([, init]) => O.fromNullishOr(init?.signal)),
        Effect.fromOption
      )
    )
  )
  return { started }
})

type FetchStandIn = Mock<typeof globalThis.fetch>

/** A 200 of a model's server whose body ends in the connection's own error after its first bytes. */
export const cutOffBody = (): Response => {
  const parts = MutableRef.make(0)
  return new Response(
    new ReadableStream<Uint8Array>({
      pull: (controller) => {
        if (MutableRef.getAndUpdate(parts, Num.increment) === 0)
          controller.enqueue(new TextEncoder().encode('{"_tag":'))
        else controller.error(new TypeError("network error"))
      }
    })
  )
}

/** The number the client gave the last request it sent, which its answer names. */
const lastRequest = (fetch: FetchStandIn): O.Option<string> =>
  A.last(fetch.mock.calls).pipe(
    O.map(([, init]) => init?.body),
    O.filter(P.isUint8Array),
    O.flatMap((body) => Str.match(/"id":(\d+)/)(new TextDecoder().decode(body))),
    O.flatMap((found) => A.get(found, 1))
  )

/** The whole answer to the last request, `value` its JSON text, a message a line, as a model's server writes it. */
export const answered: {
  (value: string): (fetch: FetchStandIn) => Response
  (fetch: FetchStandIn, value: string): Response
} = dual(
  2,
  (fetch: FetchStandIn, value: string): Response =>
    new Response(
      new ReadableStream<Uint8Array>(
        {
          pull: (controller) =>
            O.match(lastRequest(fetch), {
              onNone: () => controller.error(new TypeError("no request to answer")),
              onSome: (id) => {
                const said = `{"_tag":"Exit","requestId":${id},"exit":{"_tag":"Success","value":${value}}}\n`
                controller.enqueue(new TextEncoder().encode(said))
                controller.close()
              }
            })
        },
        // Written when it is read: the number is not known before the request is sent.
        { highWaterMark: 0 }
      )
    )
)
