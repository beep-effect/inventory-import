/**
 * A read that could not be made is made again by itself once the connection is back: when the browser says it is online,
 * when the server has answered anything else, and every half minute while nothing does. Never a read the server refused, which would be refused again, and
 * never in a loop on a server that keeps failing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { afterEach, beforeEach, vi } from "vitest"

import { heldReadMembers, makeApiAtoms } from "@inventory/client/Api.runtime"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { serverAnswered } from "@inventory/client/Connection.browser"
import { modelHttpClient, request } from "@inventory/client/Http.browser"
import { provideMember } from "@inventory/client/Member.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
import { isBrokenOff, isTransient, isUnreadable } from "@inventory/client/SayError.rules"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { CounterIds, CountingApi } from "./Counting.fixture"
import { answered, cutOffBody, heldFetch, libraryClockFaked, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"
import { makeFetch } from "./support/Fetch.fixture"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})

afterEach(() => vi.unstubAllGlobals())

/**
 * The abort controller of code outside Effect that calls `request` with its own signal (a component's, a browser
 * API's): what the test aborts by hand, as that code would, apart from the interruption Effect gives the request.
 */
const callerController = (): AbortController => new AbortController()

type Refusal = HttpApiError.InternalServerErrorProblem | Forbidden
interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string, Refusal>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Connection.atoms.test/RowServer"
) {}

/**
 * A read whose server answers at once, as the test says, followed by what asks it again; `times` counts the requests.
 * The API's runtime runs on the test's clock (`registryOnTestClock`).
 */
const world = Effect.gen(function* () {
  const server = MutableRef.make<{ readonly answer: Effect.Effect<string, Refusal>; readonly times: number }>({
    answer: Effect.succeed("rows"),
    times: 0
  })
  const layer = Layer.sync(RowServer, () => {
    const rows: RowServerShape["rows"] = Effect.suspend(() => {
      server.current = { ...server.current, times: server.current.times + 1 }
      return server.current.answer
    })
    return RowServer.of({ rows })
  })
  const rows = makeApiAtoms(RowServer).query((api) => api.rows, { keep: "Unwatched", reactivityKeys: O.none() })
  const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.none() })
  const stop = registry.mount(
    askedAgainWhenBack({ mayPass: isTransient, read: rows, askAgain: (at) => rows.askAgain(at, O.none()) })
  )
  const read = () => registry.get(rows)
  const down = Effect.fail(HttpApiError.InternalServerErrorProblem.make({}))
  return { registry, rows, read, server, stop, down }
})

describe("a read that could not be made", () => {
  it.effect(
    "is made again when the browser is online, and when the server has answered something else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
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

  it.effect(
    "leaves an active recovery alone when online and server answers arrive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      yield* settle
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      expect(AsyncResult.isFailure(t.read())).toBe(true)

      const recovery = yield* Deferred.make<string>()
      t.server.current = { ...t.server.current, answer: Deferred.await(recovery) }
      const failed = t.server.current.times
      window.dispatchEvent(new Event("online"))
      yield* settle
      const recovering = t.read()
      expect([AsyncResult.isFailure(recovering), recovering.waiting, t.server.current.times]).toEqual([
        true,
        true,
        failed + 1
      ])

      window.dispatchEvent(new Event("online"))
      serverAnswered(200)
      yield* settle
      expect(t.read()).toBe(recovering)
      expect(t.server.current.times).toBe(failed + 1)

      yield* Deferred.succeed(recovery, "fresh rows")
      yield* settle
      expect(AsyncResult.value(t.read())).toEqual(O.some("fresh rows"))
      expect(t.read().waiting).toBe(false)
      expect(t.server.current.times).toBe(failed + 1)
    })
  )

  it.effect(
    "is made again when a request made outside the atoms has been answered (the session's, a sign-in's)",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpClientError.HttpClientError | Cause.UnknownError,
      Scope.Scope
    > {
      const t = yield* world
      yield* settle
      t.server.current = { ...t.server.current, answer: t.down }
      t.rows.askAgain(t.registry, O.none())
      yield* settle
      t.server.current = { ...t.server.current, answer: Effect.succeed("fresh rows") }
      const signal = yield* Effect.abortSignal
      const native = new Response("native response", { status: 201 })
      const context = yield* Effect.context<never>()
      let observed: { readonly input: RequestInfo | URL; readonly init: RequestInit } | undefined
      vi.stubGlobal("location", { href: "http://localhost/" })
      vi.stubGlobal(
        "fetch",
        makeFetch({
          context,
          observe: dual(2, (init: RequestInit, input: RequestInfo | URL): void => {
            observed = { input, init }
          }),
          response: native
        })
      )
      const response = yield* request("/api/v1/items", {
        method: "POST",
        body: "request body",
        credentials: "include",
        cache: "no-store",
        redirect: "manual",
        integrity: "sha256-example",
        signal
      })
      assertDefined(observed)
      const { input, init } = observed
      expect(init.body).toBe("request body")
      const forwardedRequest = new Request(input, init)
      expect(forwardedRequest.url).toBe("http://localhost/api/v1/items")
      expect(forwardedRequest.method).toBe("POST")
      const body = yield* Effect.tryPromise({
        try: () => forwardedRequest.text(),
        catch: (cause) => new Cause.UnknownError(cause)
      })
      expect(body).toBe("request body")
      expect([init.credentials, init.cache, init.redirect, init.integrity]).toEqual([
        "include",
        "no-store",
        "manual",
        "sha256-example"
      ])
      const observedSignal = O.fromNullishOr(init.signal)
      const forwarded = assertedValue(observedSignal)
      expect(forwarded.aborted).toBe(false)
      expect(response).toBe(native)
      const text = yield* Effect.tryPromise({
        try: () => response.text(),
        catch: (cause) => new Cause.UnknownError(cause)
      })
      expect(text).toBe("native response")
      const reread = yield* Effect.exit(
        Effect.tryPromise({ try: () => response.text(), catch: (cause) => new Cause.UnknownError(cause) })
      )
      expect(Exit.isFailure(reread) && reread.cause.pipe(Cause.findErrorOption, O.exists(Cause.isUnknownError))).toBe(
        true
      )
      yield* settle
      expect(AsyncResult.value(t.read())).toEqual(O.some("fresh rows"))
    })
  )

  it.effect(
    "aborts the signal received by fetch when an in-flight request is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { started } = yield* heldFetch
      const sending = yield* request("/api/v1/held", { method: "POST", body: "held" }).pipe(Effect.forkChild)
      const signal = yield* started
      expect(signal.aborted).toBe(false)
      yield* Fiber.interrupt(sending)
      expect(signal.aborted).toBe(true)
    })
  )

  it.effect(
    "aborts the fetch when the caller aborts its own signal, and fails as the transport's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { started } = yield* heldFetch
      const caller = callerController()
      const sending = yield* request("/api/v1/held", { method: "POST", body: "held", signal: caller.signal }).pipe(
        Effect.forkChild
      )
      const signal = yield* started
      expect(signal.aborted).toBe(false)
      caller.abort()
      expect(signal.aborted).toBe(true)
      const failed = yield* Fiber.join(sending).pipe(Effect.flip)
      expect(failed.reason).toBeInstanceOf(HttpClientError.TransportError)
    })
  )

  it.effect(
    "fails as a request it could not make, never a defect, and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const spy = vi.spyOn(globalThis, "fetch")
      yield* Effect.addFinalizer(() => Effect.sync(() => spy.mockRestore()))
      vi.stubGlobal("location", { href: "http://localhost/" })
      const address = yield* request("http://[not an address").pipe(Effect.flip)
      const options = yield* request("/api/v1/items", { method: "GET", body: "a GET has no body" }).pipe(Effect.flip)
      expect([address.reason, options.reason]).toEqual([
        expect.any(HttpClientError.InvalidUrlError),
        expect.any(HttpClientError.EncodeError)
      ])
      expect([address.reason.request.url, options.reason.request.method]).toEqual(["http://[not an address", "GET"])
      expect(spy).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "is not made again for a refusal, for the server failing elsewhere, or once nothing follows it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      yield* settle
      t.server.current = {
        ...t.server.current,
        answer: Effect.fail(
          Forbidden.make({
            detail: AccessReason.cases.MemberRole.make({
              role: "viewer",
              organization: "Example Works",
              required: "editor"
            }),
            required: "editor"
          })
        )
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
      serverAnswered(500)
      serverAnswered(429)
      yield* settle
      expect(t.server.current.times).toBe(failed)
      serverAnswered(499)
      yield* settle
      const afterAnswer = t.server.current.times
      expect(afterAnswer).toBeGreaterThan(failed)
      t.registry.mount(t.rows)
      t.stop()
      yield* settle
      serverAnswered(200)
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect(t.server.current.times).toBe(afterAnswer)
    })
  )
})

describe("a read that could not be made, on a quiet page", () => {
  it.effect(
    "is made again every half minute while it stays failed, and no more once it is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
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

/** An answer that came and could not be read, as the RPC client says of one cut off or over its limit. */
const unread = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Error decoding HTTP response", cause: undefined })
})

const neverRead = Stream.fail(unread)

/** What the stub's `watch` answers. */
type WatchAnswer = Stream.Stream<number, WatchError>

/** What a test of a watched read holds: the stub's state, the page's subscription, its failures seen, its read. */
interface WatchedWorld {
  readonly server: MutableRef.MutableRef<{ readonly answer: WatchAnswer; readonly times: number }>
  readonly stop: () => void
  readonly failures: () => number
  readonly read: () => AsyncResult.AsyncResult<number, Cause.NoSuchElementError | WatchError>
}

/**
 * A watched key on a model's client stub, run on the test's clock: the stub's `watch` answers as the test says, its
 * state then kept open, and `times` counts how often it was opened. Seen by a page signed in as Dana.
 */
const watchedWorld = Effect.fnUntraced(function* (
  first: WatchAnswer
): Effect.fn.Return<WatchedWorld, never, Scope.Scope> {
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
  const registry = yield* registryOnTestClock({
    api: Layer.empty,
    initialValues: [provideMember(signedIn)],
    idleTTL: O.none()
  })
  const seen: Array<AsyncResult.AsyncResult<number, unknown>> = []
  const stop = registry.subscribe(total("c-1"), (now) => seen.push(now), { immediate: true })
  const failures = () => A.filter(seen, (now) => AsyncResult.isFailure(now) && !now.waiting).length
  const read = () => registry.get(total("c-1"))
  return { server, stop, failures, read }
})

/** The stub's state once it answers: the key's total, and the read kept open. */
const answers = (total: number) => Stream.concat(Stream.make(total), Stream.never)

/** The model's client over Effect's own RPC client, its requests answered by `fetch`. */
const countingOver = (fetch: typeof globalThis.fetch) =>
  CountingApi.layerClientHttp("http://localhost:5173").pipe(
    Layer.provide(modelHttpClient),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch))
  )

/** A counter's row, asked for over `live`. */
const countedRow = (live: ReturnType<typeof countingOver>) =>
  makeModelAtoms(CountingApi.Client, { liveClient: () => live }).queried(
    (api) => api.CounterRow({ counterId: CounterIds.asked }, { atLeast: [] }),
    { reactivityKeys: [], keep: "Page" }
  )

/** A counter's row over Effect's own RPC client, whose first `times` answers have `body` and whose next comes whole. */
const cutOff = Effect.fnUntraced(function* ({
  body,
  times
}: {
  readonly body: () => Response
  readonly times: number
}): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly row: ReturnType<typeof countedRow>
    readonly asked: () => number
  },
  never,
  Scope.Scope
> {
  const fetch = vi.fn<typeof globalThis.fetch>()
  for (const _ of A.range(1, times)) fetch.mockResolvedValueOnce(body())
  // The counter's total.
  fetch.mockResolvedValueOnce(answered(fetch, "4"))
  const live = countingOver(fetch)
  const row = countedRow(live)
  const registry = yield* registryOnTestClock({
    api: live,
    initialValues: [provideMember(Atom.make<O.Option<Member>>(O.none()))],
    idleTTL: O.none()
  })
  registry.mount(row)
  registry.mount(row.back)
  return { registry, row, asked: () => fetch.mock.calls.length }
})

describe("a watched read whose connection was lost", () => {
  it.effect(
    "shows the failure once, is opened again when online and after half a minute, and not once it answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const lost = Stream.fail(lostConnection)
      const t = yield* watchedWorld(lost)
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

  it.effect(
    "whose view fell behind, is opened again by itself, as the library's own ConsistencyTimeout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The read waited for a write its view had not handled in time: the next try may find it caught up.
      const behind = ConsistencyTimeout.make({ view: "CounterTotal", key: "c-1", stream: "Counter/c-1", version: 4 })
      const fellBehind = Stream.fail(behind)
      const t = yield* watchedWorld(fellBehind)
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

  it.effect(
    "whose answer cannot be read is asked for twice more, and then only when the browser is online again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* watchedWorld(neverRead)
      const tick = (by: Duration.Input) => TestClock.adjust(by)
      // Other answers of the server do not hurry it.
      yield* tick("1 second")
      serverAnswered(200)
      yield* settle
      expect(t.server.current.times).toBe(1)
      yield* tick("4 seconds")
      expect(t.server.current.times).toBe(3)
      serverAnswered(200)
      yield* tick("5 minutes")
      expect([t.server.current.times, t.failures()]).toEqual([3, 3])
      // The connection was lost and is back: asked for once more each time, and never in a loop.
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect(t.server.current.times).toBe(4)
      serverAnswered(200)
      yield* tick("5 minutes")
      expect(t.server.current.times).toBe(4)
      t.server.current = { ...t.server.current, answer: answers(7) }
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect([t.server.current.times, AsyncResult.value(t.read())]).toEqual([5, O.some(7)])
      t.stop()
    })
  )

  it.effect(
    "cut off part way through its body is asked for once more before anything is said",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* cutOff({ body: cutOffBody, times: 1 })
      const failure = yield* AtomRegistry.getResult(t.registry, t.row, { suspendOnWaiting: true }).pipe(Effect.flip)
      // As Effect's own client says it: the 200 came, and its body did not.
      assertTrue(S.is(RpcClientError.RpcClientError)(failure))
      assertTrue(S.is(HttpClientError.HttpClientErrorSchema)(failure.reason))
      assertTrue(failure.reason.cause instanceof HttpClientError.DecodeError)
      expect(failure.reason.cause.response.status).toBe(200)
      expect([isUnreadable(failure), isBrokenOff(failure), isTransient(failure)]).toEqual([true, true, false])
      expect([t.registry.get(t.row.back), t.asked()]).toEqual([true, 1])
      yield* TestClock.adjust("2 seconds")
      const total = yield* AtomRegistry.getResult(t.registry, t.row, { suspendOnWaiting: true })
      expect([total, t.registry.get(t.row.back), t.asked()]).toEqual([4, false, 2])
      yield* TestClock.adjust("5 minutes")
      expect(t.asked()).toBe(2)
    })
  )

  it.effect(
    "cut off time after time is said after the two quick tries, and asked for every half minute until it comes whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* cutOff({ body: cutOffBody, times: 4 })
      const tick = (by: Duration.Input) => TestClock.adjust(by).pipe(Effect.andThen(settle))
      yield* settle
      yield* tick("2 seconds")
      yield* tick("2 seconds")
      expect([t.asked(), t.registry.get(t.row.back), AsyncResult.isFailure(t.registry.get(t.row))]).toEqual([
        3,
        false,
        true
      ])
      // Other answers of the server do not hurry it, nor does the browser say anything.
      serverAnswered(200)
      yield* tick("29 seconds")
      expect(t.asked()).toBe(3)
      yield* tick("1 second")
      expect(t.asked()).toBe(4)
      yield* tick("30 seconds")
      const total = yield* AtomRegistry.getResult(t.registry, t.row, { suspendOnWaiting: true })
      expect([t.asked(), total]).toEqual([5, 4])
      yield* tick("5 minutes")
      expect(t.asked()).toBe(5)
    })
  )

  it.effect.each<readonly [string, string, boolean]>([
    ["that ends before its first byte", "", true],
    ["that ends part way, with no error", '{"_tag":"Exit","requestId":', true],
    ["that is no answer of the model", "<html>\n", false]
  ])(
    "%s is asked for every half minute after the quick tries only where another try can bring it whole",
    Effect.fnUntraced(function* ([, text, comesAgain]): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* cutOff({ body: () => new Response(text), times: 3 })
      const failure = yield* AtomRegistry.getResult(t.registry, t.row, { suspendOnWaiting: true }).pipe(Effect.flip)
      expect([isUnreadable(failure), isBrokenOff(failure), isTransient(failure)]).toEqual([true, comesAgain, false])
      const tick = (by: Duration.Input) => TestClock.adjust(by).pipe(Effect.andThen(settle))
      yield* tick("2 seconds")
      yield* tick("2 seconds")
      expect(t.asked()).toBe(3)
      yield* tick("30 seconds")
      expect([t.asked(), AsyncResult.isSuccess(t.registry.get(t.row))]).toEqual([comesAgain ? 4 : 3, comesAgain])
    })
  )

  it.effect(
    "counts the answers that cannot be read from the last one that was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* watchedWorld(neverRead)
      const tick = (by: Duration.Input) => TestClock.adjust(by)
      yield* tick("3 seconds")
      expect(t.server.current.times).toBe(2)
      // Read once, then cut off again: the two tries are there again.
      const readOnce = Stream.concat(Stream.make(7), neverRead)
      t.server.current = { ...t.server.current, answer: readOnce }
      yield* tick("2 seconds")
      expect([t.server.current.times, AsyncResult.value(t.read())]).toEqual([3, O.some(7)])
      t.server.current = { ...t.server.current, answer: neverRead }
      yield* tick("5 minutes")
      expect(t.server.current.times).toBe(5)
      t.stop()
    })
  )

  it.effect(
    "refused by the model, is never opened again by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // A role taken away: refused, as it would be on every try.
      const refused = Stream.fail(
        Forbidden.make({
          detail: AccessReason.cases.MemberRole.make({
            role: "viewer",
            organization: "Example Works",
            required: "editor"
          }),
          required: "editor"
        })
      )
      const t = yield* watchedWorld(refused)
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

it.effect(
  "disposes a mounted query, an open watch and an unwatched hold without starting more work",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    let reads = 0
    let opened = 0
    let closed = 0
    const row = Effect.sync(() => ++reads)
    const api = makeApiAtoms(AtomRegistry.AtomRegistry)
    const query = api.query(() => row, { keep: "Unwatched", reactivityKeys: O.none() })
    const left = api.query(() => row, { keep: "Unwatched", reactivityKeys: O.none() })
    const stub = Layer.sync(WatchServer, () => {
      const total: WatchServerShape["total"] = () =>
        Effect.sync(() => ++opened).pipe(
          Stream.fromEffect,
          Stream.concat(Stream.never),
          Stream.ensuring(
            Effect.sync(() => {
              closed++
            })
          )
        )
      return WatchServer.of({ total })
    })
    const total = makeModelAtoms(WatchServer, { liveClient: () => stub }).watched((client, key: string) =>
      client.total(key)
    )
    const registry = yield* registryOnTestClock({ api: Layer.empty, initialValues: [], idleTTL: O.none() })
    registry.mount(query)
    registry.mount(total("open"))
    const leave = registry.mount(left)
    yield* settle
    leave()
    yield* settle
    expect(registry.getNodes().has(left)).toBe(false)
    expect(left.peek(registry)).toEqual(O.some(2))
    expect([reads, opened, closed]).toEqual([2, 1, 0])
    expect(() => registry.dispose()).not.toThrow()
    yield* TestClock.adjust("6 minutes")
    yield* settle
    expect([reads, opened, closed, registry.getNodes().size]).toEqual([2, 1, 1, 0])
    expect(heldReadMembers()).toEqual([])
  })
)

it.effect(
  "closes the watched stream before the surrounding fixture scope releases its resources",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const released: Array<string> = []
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* libraryClockFaked
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            released.push("host")
          })
        )
        const live = Stream.succeed(1).pipe(
          Stream.concat(Stream.never),
          Stream.ensuring(
            Effect.sync(() => {
              released.push("stream")
            })
          )
        )
        const t = yield* watchedWorld(live)
        yield* settle
        expect(AsyncResult.value(t.read())).toEqual(O.some(1))
        expect(released).toEqual([])
      })
    )
    expect(released).toEqual(["stream", "host"])
  })
)
