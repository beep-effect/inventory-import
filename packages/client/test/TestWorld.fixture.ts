/**
 * The client's tests on the test's own clock: one way to build a registry whose every runtime keeps the time of the
 * `it.effect` test that built it, so a test moves time with `TestClock.adjust` and never waits for real.
 *
 * Build the world, in an `it.effect` test (its `TestClock` stands at 0 until the test moves it):
 *
 *     const registry = yield* registryOnTestClock({ api: layer, initialValues: [provideMember(signedIn)], idleTTL: O.none() })
 *
 * `api` is the layer a test gives `provideApi`; the test's `Clock` and `Scheduler` are merged into it. Every read and
 * write of `@inventory/client/Api` (its retries, the five minutes `keepUnwatched` holds a read, the turn `later` waits),
 * the model atoms' live reads and `askedAgainWhenBack`'s half-minute timer then run on the test's clock. A runtime the
 * atoms do not own (a `ManagedRuntime` for `makeApi`'s `call`, `callWrite` and `fork`) takes `yield* onTestClock(layer)`.
 *
 * A stand-in server that answers after N millis of test time: `answersAfter("200 millis")(Effect.succeed(rows))`. The
 * request stays out until the test moves the clock past it. Write the stand-in's wait this way, never with
 * `Effect.sleep`: the waits law counts every `Effect.sleep` in a test, on any clock.
 *
 * Moving time: `yield* TestClock.adjust("200 millis")` runs every sleep due by then, in order. A wait in the test's own
 * fiber hangs (nothing moves the clock while it waits): fork it, adjust, then join.
 *
 * Letting work finish without a real sleep: `yield* settle` gives every fiber already started its turns of the scheduler
 * with time standing still (a request answered at once, the turn `later` waits, a refresh it starts), and returns. It
 * counts turns, not millis, so a busy machine changes nothing. A chain longer than its turns takes a second `settle`.
 *
 * What never follows the test's clock, because a library reads the wall clock there, not ours:
 *
 * - the registry's idle sweep (`idleTTL` here, `defaultIdleTTL`, `Atom.setIdleTTL`): `setTimeout` and `Date.now()` in
 *   `effect/reactivity/AtomRegistry.ts`;
 * - `Atom.swr`'s staleness (a read's `freshEnough`, one second): `Date.now()` in `effect/reactivity/Atom.ts`, against the
 *   answer's `AsyncResult` timestamp, itself `Date.now()` for a request's answer. An answer a screen gave a read is
 *   stamped from the runtime's clock, so on the test's clock it reads as long stale to `Atom.swr`;
 * - `Atom.debounce`: `setTimeout`;
 * - what runs on Effect's default runtime: `sayError`'s log, and `request` (`@inventory/client/Http`), whose fetch runs
 *   on a runtime of its own.
 *
 * A test that crosses one of these keeps its wait as it is, for Benjamin to name an exception
 * (`explorations/effect-test-services/decisions/2026-11-29-the-law-has-named-exceptions.md`).
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as R from "effect/Record"
import * as Scheduler from "effect/Scheduler"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { provideApi } from "@inventory/client/Api"

/** The test's clock and scheduler, as a layer for a runtime: the two `it.effect` gives the test's own fiber. */
export const testTime: Effect.Effect<Layer.Layer<never>> = Effect.map(Effect.context<never>(), (services) =>
  Layer.mergeAll(
    Layer.succeed(Clock.Clock, Context.get(services, Clock.Clock)),
    Layer.succeed(Scheduler.Scheduler, Context.get(services, Scheduler.Scheduler))
  )
)

/** `layer` with the test's clock and scheduler merged in, for a runtime the test builds itself. */
export const onTestClock = <R>(layer: Layer.Layer<R>): Effect.Effect<Layer.Layer<R>> =>
  Effect.map(testTime, (time) => Layer.merge(layer, time))

/**
 * A registry whose API runtime runs on the test's clock: `provideApi(api)` with the test's time in it, then
 * `initialValues` (a member, who is signed in), and the idle sweep at `idleTTL` when given (on the wall clock).
 */
export const registryOnTestClock = <R>(options: {
  readonly api: Layer.Layer<R>
  readonly initialValues: ReadonlyArray<readonly [Atom.Atom<unknown>, unknown]>
  readonly idleTTL: O.Option<number>
}): Effect.Effect<AtomRegistry.AtomRegistry> =>
  Effect.map(onTestClock(options.api), (api) =>
    AtomRegistry.make({
      initialValues: [provideApi(api), ...options.initialValues],
      ...R.getSomes({ defaultIdleTTL: options.idleTTL })
    })
  )

/** A stand-in's answer, given `after` the request reached it, on the clock of the runtime it runs on. */
export const answersAfter =
  (after: Duration.Input) =>
  <A, E>(answer: Effect.Effect<A, E>): Effect.Effect<A, E> =>
    Effect.delay(answer, after)

/** The scheduler's turns `settle` gives: each hop of a chain of work (an answer, `later`, a refresh) takes one. */
const turnsToSettle = 10

/** Lets the work already started run to its next wait, with time standing still: turns of the scheduler, no sleep. */
export const settle: Effect.Effect<void> = Effect.replicateEffect(Effect.yieldNow, turnsToSettle, { discard: true })
