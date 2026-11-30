/**
 * A read that could not be made is made again by itself once the connection is back: when the browser says it is online,
 * when the server has answered anything else, and every half minute while nothing does. Never a read the server refused, which would be refused again, and
 * never in a loop on a server that keeps failing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { beforeEach } from "vitest"

import { makeApiAtoms, provideApi } from "@inventory/client/Api"
import { askedAgainWhenBack, serverAnswered } from "@inventory/client/ConnectionAtoms"
import { request } from "@inventory/client/Http"
import { provideMember } from "@inventory/client/MemberAtoms"
import { makeModelAtoms } from "@inventory/client/Model"
import { isTransient } from "@inventory/client/SayError"
import { Forbidden } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { assertedValue } from "./support"

beforeEach(() => {
  Object.assign(globalThis, { window: new EventTarget() })
})

const settle = Effect.sleep("30 millis")

type Refusal = HttpApiError.InternalServerErrorProblem | Forbidden
interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string, Refusal>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Connection.atoms.test/RowServer"
) {}

/**
 * A read whose server answers as the test says, followed by what asks it again; `times` counts the requests. With a
 * `clock` (the test's own), the API's runtime runs on it and the server answers at once.
 */
const world = (clock: O.Option<Clock.Clock>) => {
  const server = MutableRef.make<{ readonly answer: Effect.Effect<string, Refusal>; readonly times: number }>({
    answer: Effect.succeed("rows"),
    times: 0
  })
  const layer = Layer.sync(RowServer, () => {
    const rows: RowServerShape["rows"] = Effect.suspend(() => {
      server.current = { ...server.current, times: server.current.times + 1 }
      return O.match(clock, {
        onNone: () => Effect.sleep("1 millis").pipe(Effect.andThen(server.current.answer)),
        onSome: () => server.current.answer
      })
    })
    return RowServer.of({ rows })
  }).pipe(
    Layer.merge(O.match(clock, { onNone: () => Layer.empty, onSome: (clock) => Layer.succeed(Clock.Clock, clock) }))
  )
  const rows = makeApiAtoms(RowServer).query((api) => api.rows, { keep: "unwatched", reactivityKeys: O.none() })
  const registry = AtomRegistry.make({ initialValues: [provideApi(layer)] })
  const stop = registry.mount(
    askedAgainWhenBack({ mayPass: isTransient, read: rows, askAgain: (at) => rows.askAgain(at, O.none()) })
  )
  const read = () => registry.get(rows)
  const down = Effect.fail(HttpApiError.InternalServerErrorProblem.make({}))
  return { registry, rows, read, server, stop, down }
}

describe("a read that could not be made", () => {
  it.live("is made again when the browser is online, and when the server has answered something else", () =>
    Effect.gen(function* () {
      const t = world(O.none())
      yield* settle
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      expect(AsyncResult.isFailure(t.read())).toBe(true)
      const before = t.server.current.times
      window.dispatchEvent(new Event("online"))
      yield* settle
      // Still down: tried (and once more, as every read is), and left until the next sign.
      expect([t.server.current.times - before, AsyncResult.isFailure(t.read())]).toEqual([2, true])
      t.server.current = { ...t.server.current, answer: Effect.succeed("fresh rows") }
      serverAnswered(200)
      yield* settle
      expect(AsyncResult.value(t.read())).toEqual(O.some("fresh rows"))
      const after = t.server.current.times
      serverAnswered(200)
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect(t.server.current.times).toBe(after)
    })
  )

  it.live("is made again when a request made outside the atoms has been answered (the session's, a sign-in's)", () =>
    Effect.gen(function* () {
      const t = world(O.none())
      yield* settle
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      t.server.current = { ...t.server.current, answer: Effect.succeed("fresh rows") }
      const context = yield* Effect.context<never>()
      const signal = yield* Effect.abortSignal
      let observed: RequestInit | undefined
      const native = new Response("native response", { status: 201 })
      Object.assign(globalThis, {
        location: { href: "http://localhost/" },
        fetch: (_input: unknown, init: RequestInit) => {
          observed = init
          return Effect.runPromiseWith(context)(Effect.succeed(native))
        }
      })
      const response = yield* Effect.promise(() =>
        request("/api/v1/items", {
          method: "POST",
          body: "request body",
          credentials: "include",
          cache: "no-store",
          redirect: "manual",
          integrity: "sha256-example",
          signal
        })
      )
      assertDefined(observed)
      expect([observed.credentials, observed.cache, observed.redirect, observed.integrity]).toEqual([
        "include",
        "no-store",
        "manual",
        "sha256-example"
      ])
      const observedSignal = O.fromNullishOr(observed.signal)
      const forwarded = assertedValue(observedSignal)
      expect(forwarded.aborted).toBe(false)
      expect(response).toBe(native)
      const text = yield* Effect.promise(() => response.text())
      expect(text).toBe("native response")
      yield* settle
      expect(AsyncResult.value(t.read())).toEqual(O.some("fresh rows"))
    })
  )

  it.live("is not made again for a refusal, for the server failing elsewhere, or once nothing follows it", () =>
    Effect.gen(function* () {
      const t = world(O.none())
      yield* settle
      t.server.current = {
        ...t.server.current,
        answer: Effect.fail(Forbidden.make({ reason: "Your role is viewer.", required: "editor" }))
      }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      const refused = t.server.current.times
      serverAnswered(200)
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect(t.server.current.times).toBe(refused)
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      const failed = t.server.current.times
      serverAnswered(503)
      serverAnswered(429)
      yield* settle
      expect(t.server.current.times).toBe(failed)
      t.registry.mount(t.rows)
      t.stop()
      yield* settle
      serverAnswered(200)
      yield* settle
      expect(t.server.current.times).toBe(failed)
    })
  )
})

describe("a read that could not be made, on a quiet page", () => {
  it.effect("is made again every half minute while it stays failed, and no more once it is answered", () =>
    Effect.gen(function* () {
      const clock = yield* Clock.clockWith(Effect.succeed)
      const t = world(O.some(clock))
      const tick = (by: Duration.Input) => TestClock.adjust(by)
      yield* tick("1 second")
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* tick("1 second")
      expect(AsyncResult.isFailure(t.read())).toBe(true)
      const failed = t.server.current.times
      // Half a minute after it failed, and not before.
      yield* tick("28 seconds")
      expect(t.server.current.times).toBe(failed)
      yield* tick("1 second")
      // Asked again (and once more, as every read is), still down: and again half a minute later.
      expect(t.server.current.times - failed).toBe(2)
      yield* tick("30 seconds")
      expect(t.server.current.times - failed).toBe(4)
      t.server.current = { ...t.server.current, answer: Effect.succeed("fresh rows") }
      yield* tick("30 seconds")
      expect(AsyncResult.value(t.read())).toEqual(O.some("fresh rows"))
      const answered = t.server.current.times
      yield* tick("2 minutes")
      expect(t.server.current.times).toBe(answered)
    })
  )
})

/** A live read as a model's client gives it: one key's state, pushed for as long as it is open. */
type WatchError = RpcClientError.RpcClientError | ConsistencyTimeout | Forbidden
interface WatchServerShape {
  /** One key's total, pushed for as long as it is open. */
  readonly total: (key: string) => Stream.Stream<number, WatchError>
}
class WatchServer extends Context.Service<WatchServer, WatchServerShape>()(
  "@inventory/client/test/Connection.atoms.test/WatchServer"
) {}

/** A live read that gave up on its connection, as the library ends it after its last reconnect. */
const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    message: "Live read Counter.watch lost its connection",
    cause: undefined
  })
})

type WatchAnswer = Stream.Stream<number, WatchError>
type WatchedWorld = {
  readonly server: MutableRef.MutableRef<{ readonly answer: WatchAnswer; readonly times: number }>
  readonly stop: () => void
  readonly failures: () => number
  readonly read: () => AsyncResult.AsyncResult<number, Cause.NoSuchElementError | WatchError>
}

/**
 * A watched key on a model's client stub, run on the test's clock: the stub's `watch` answers as the test says, its
 * state then kept open, and `times` counts how often it was opened. Seen by a page signed in as Dana.
 */
const watchedWorld: {
  (first: WatchAnswer): (clock: Clock.Clock) => WatchedWorld
  (clock: Clock.Clock, first: WatchAnswer): WatchedWorld
} = dual(2, (clock: Clock.Clock, first: WatchAnswer): WatchedWorld => {
  const server = MutableRef.make<{ readonly answer: Stream.Stream<number, WatchError>; readonly times: number }>({
    answer: first,
    times: 0
  })
  const stub = Layer.sync(WatchServer, () => {
    const total: WatchServerShape["total"] = () =>
      Stream.unwrap(
        Effect.sync(() => {
          server.current = { ...server.current, times: server.current.times + 1 }
          return server.current.answer
        })
      )
    return WatchServer.of({ total })
  })
  const atoms = makeModelAtoms(WatchServer, { liveClient: () => stub })
  const total = atoms.watched((api, key: string) => api.total(key))
  const dana = Member.make({
    id: MemberId.make("mem_dana"),
    name: DisplayName.make("Dana Whitfield"),
    role: "admin",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: DisplayName.make("Prairie")
  })
  const signedIn = Atom.make<O.Option<Member>>(O.some(dana))
  const registry = AtomRegistry.make({
    initialValues: [provideApi(Layer.succeed(Clock.Clock, clock)), provideMember(signedIn)]
  })
  const seen: Array<AsyncResult.AsyncResult<number, unknown>> = []
  const stop = registry.subscribe(total("c-1"), (now) => seen.push(now), { immediate: true })
  const failures = () => A.filter(seen, (now) => AsyncResult.isFailure(now) && !now.waiting).length
  const read = () => registry.get(total("c-1"))
  return { server, stop, failures, read }
})

/** The stub's state once it answers: the key's total, and the read kept open. */
const answers = (total: number) => Stream.concat(Stream.make(total), Stream.never)

describe("a watched read whose connection was lost", () => {
  it.effect(
    "shows the failure once, is opened again when online and after half a minute, and not once it answers",
    () =>
      Effect.gen(function* () {
        const clock = yield* Clock.clockWith(Effect.succeed)
        const t = watchedWorld(clock, Stream.fail(lostConnection))
        const tick = (by: Duration.Input) => TestClock.adjust(by)
        yield* tick("1 second")
        expect([t.server.current.times, t.failures(), AsyncResult.isFailure(t.read())]).toEqual([1, 1, true])
        // Back online: opened again, still lost, and said once more.
        window.dispatchEvent(new Event("online"))
        yield* tick("1 second")
        expect([t.server.current.times, t.failures()]).toEqual([2, 2])
        // Nothing else on a quiet page: half a minute after it failed, and not before.
        yield* tick("28 seconds")
        expect(t.server.current.times).toBe(2)
        t.server.current = { ...t.server.current, answer: answers(7) }
        yield* tick("2 seconds")
        expect([t.server.current.times, AsyncResult.value(t.read())]).toEqual([3, O.some(7)])
        // Answered and open: never opened again by itself.
        window.dispatchEvent(new Event("online"))
        serverAnswered(200)
        yield* tick("2 minutes")
        expect([t.server.current.times, t.failures()]).toEqual([3, 2])
        t.stop()
      })
  )

  it.effect("whose view fell behind, is opened again by itself, as the library's own ConsistencyTimeout", () =>
    Effect.gen(function* () {
      const clock = yield* Clock.clockWith(Effect.succeed)
      // The read waited for a write its view had not handled in time: the next try may find it caught up.
      const behind = ConsistencyTimeout.make({ view: "CounterTotal", key: "c-1", stream: "Counter/c-1", version: 4 })
      const t = watchedWorld(clock, Stream.fail(behind))
      const tick = (by: Duration.Input) => TestClock.adjust(by)
      yield* tick("1 second")
      expect([t.server.current.times, t.failures()]).toEqual([1, 1])
      t.server.current = { ...t.server.current, answer: answers(7) }
      window.dispatchEvent(new Event("online"))
      yield* tick("1 second")
      expect([t.server.current.times, AsyncResult.value(t.read())]).toEqual([2, O.some(7)])
      t.stop()
    })
  )

  it.effect("refused by the model, is never opened again by itself", () =>
    Effect.gen(function* () {
      const clock = yield* Clock.clockWith(Effect.succeed)
      // A role taken away: refused, as it would be on every try.
      const t = watchedWorld(clock, Stream.fail(Forbidden.make({ reason: "Your role is viewer.", required: "editor" })))
      const tick = (by: Duration.Input) => TestClock.adjust(by)
      yield* tick("1 second")
      expect([t.server.current.times, t.failures()]).toEqual([1, 1])
      window.dispatchEvent(new Event("online"))
      serverAnswered(200)
      yield* tick("2 minutes")
      expect([t.server.current.times, t.failures()]).toEqual([1, 1])
      t.stop()
    })
  )
})
