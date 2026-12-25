/**
 * A model's Api through the kit's atoms, on a small model hosted in memory. The rules that would hurt if wrong: one
 * press is one command, and its resend after a lost answer carries the same command id, so the model decides it once;
 * a watched key changes on every open page when anyone's command changes it, with nothing asked again; a key the view
 * refuses ends in the view's own refusal; a watch is opened on the page's member's own client, with the member's id in
 * the socket's address, and closed the moment the page leaves that member, so another member starts from nothing and
 * no socket stays open for the one it left; a watch kept for the same member is closed when its five minutes run out
 * or `forgetReads` lets go of every read; a watch the server closes to judge it again (code 4000) carries on, with
 * nothing on the page failing; and a log followed from the place a screen kept is sent each later entry once.
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as Socket from "effect/socket/Socket"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import { expectTypeOf } from "vitest"

import {
  apiRuntime,
  forgetReads,
  heldReadMembers,
  keepUnwatched,
  makeHolds,
  provideApi
} from "@inventory/client/Api.runtime"
import { newRequestId } from "@inventory/client/Call.runtime"
import { modelHttpClient } from "@inventory/client/Http.browser"
import { memberKey } from "@inventory/client/Member.atoms"
import { keyOfMember } from "@inventory/client/Member.rules"
import { NotSentElsewhere, provideMember, provideWhoIsSignedInAsked } from "@inventory/client/Member.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
import { Commit } from "@inventory/client/Receipt.schema"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member, MemberKey } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import type { Bumped, CounterId } from "./Counting.fixture"
import {
  BelowZero,
  CounterIds,
  CountingApi,
  CountingHost,
  TooHigh,
  countingOn,
  judging,
  signing
} from "./Counting.fixture"
import { libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"

type CountingClient = Effect.Success<typeof CountingApi.clientInProcess>
type BumpInput = Parameters<CountingClient["Bump"]>[0]

/** Every watch a page opens and closes, by whom it was opened for: the member its own client was made for. */
interface WatchesShape {
  /** Whom each watch was opened for, in the order they opened. */
  readonly opened: MutableRef.MutableRef<ReadonlyArray<O.Option<MemberKey>>>
  /** Whom each watch was opened for, in the order they closed. */
  readonly closed: MutableRef.MutableRef<ReadonlyArray<O.Option<MemberKey>>>
}
class Watches extends Context.Service<Watches, WatchesShape>()("@inventory/client/test/Model.atoms.test/Watches") {}

/**
 * One member's client of the hosted model, made for each live read: it writes down in the page's `Watches` whom each
 * watch of a counter was opened for, when it opens and when it closes.
 */
const watchingFor = (who: O.Option<Member>) =>
  Layer.effect(
    CountingApi.Client,
    Effect.gen(function* () {
      const watches = yield* Watches
      const api = yield* CountingApi.client
      const as = keyOfMember(who)
      const watch: typeof api.CounterTotal.watch = (key, options) =>
        Stream.unwrap(
          Effect.sync(() => {
            MutableRef.update(watches.opened, A.append(as))
            return api.CounterTotal.watch(key, options).pipe(
              Stream.ensuring(Effect.sync(() => MutableRef.update(watches.closed, A.append(as))))
            )
          })
        )
      return { ...api, CounterTotal: { ...api.CounterTotal, watch } }
    })
  ).pipe(Layer.provide(Domain.protocolInProcess(CountingApi)))

const counting = makeModelAtoms(CountingApi.Client, { liveClient: watchingFor })
const bump = counting.command<BumpInput>()((api, input, sent) => api.Bump(input, sent), {
  reactivityKeys: O.none(),
  shows: O.none()
})
/** The same command, naming what it changes for the HTTP reads that show it. */
const bumpShown = counting.command<BumpInput>()((api, input, sent) => api.Bump(input, sent), {
  reactivityKeys: O.some(["counter totals"]),
  shows: O.none()
})
const total = counting.watched((api, counter: CounterId) => api.CounterTotal.watch(counter))

/** Every read of a counter's log a page opened: which counter, and the place it asked to follow from. */
const logReads = MutableRef.make<ReadonlyArray<{ readonly counter: CounterId; readonly after: number }>>([])

/** A counter's log followed from a place on, its state each entry's total in the order they came. */
const noTotals: ReadonlyArray<number> = []
const log = counting.followed({
  events: dual(3, (api: CountingClient, counter: CounterId, after: number) => {
    MutableRef.update(logReads, A.append({ counter, after }))
    return api.CounterLog.events(counter, { after })
  }),
  initial: noTotals,
  fold: dual(2, (totals: ReadonlyArray<number>, entry: { readonly event: Bumped }): ReadonlyArray<number> =>
    A.append(totals, entry.event.total)
  )
})

/** Where the model is served, for a member's socket. */
interface ServedShape {
  /** The address the model is served at. */
  readonly url: string
}
class Served extends Context.Service<Served, ServedShape>()("@inventory/client/test/Model.atoms.test/Served") {}

/**
 * The model's live reads over WebSockets, each on a client made for the member with the member's id in its address,
 * as the app wires it. The path is this test's; the site's Worker reads it at web-02.
 */
const overSockets = makeModelAtoms(CountingApi.Client, {
  liveClient: (who) =>
    Effect.service(Served).pipe(
      Effect.map((served) =>
        CountingApi.layerClientWebSocket(
          O.match(who, { onNone: () => served.url, onSome: (one) => `${served.url}/${one.id}` })
        )
      ),
      Layer.unwrap
    )
})
const totalOverSockets = overSockets.watched((api, counter: CounterId) => api.CounterTotal.watch(counter))

const memberOf: {
  (organization: string): (id: string) => O.Option<Member>
  (id: string, organization: string): O.Option<Member>
} = dual(2, (id: string, organization: string): O.Option<Member> =>
  O.some(
    Member.make({
      id: MemberId.make(id),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )
)

/** A member's key as the page holds it, from its text (`mem_dana/org_prairie`). */
const keyOf = (text: string): O.Option<MemberKey> => O.some(MemberKey.make(text))

const noExpiry = O.none<Duration.Duration>()
const letGoAtOnce = O.none<number>()
const everySecond = O.some(Duration.seconds(1))

/** What `look` finds now, or a failure saying it found nothing: the test has moved its clock and let the work run first. */
const found = <A>(look: () => O.Option<A>): Effect.Effect<A, Cause.NoSuchElementError> =>
  Effect.suspend(() => Effect.fromOption(look()))

/**
 * What `look` finds in `atom` once a change of it gives something: for what reaches the page over a real socket, which
 * no clock moves, so it is waited for on the atom's own changes, never by asking again.
 */
const seenOverSockets: {
  <A, B>(atom: Atom.Atom<A>, look: (value: A) => O.Option<B>): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<B>
  <A, B>(registry: AtomRegistry.AtomRegistry, atom: Atom.Atom<A>, look: (value: A) => O.Option<B>): Effect.Effect<B>
} = dual(
  3,
  <A, B>(registry: AtomRegistry.AtomRegistry, atom: Atom.Atom<A>, look: (value: A) => O.Option<B>): Effect.Effect<B> =>
    Effect.callback<B>((resume) =>
      O.match(look(registry.get(atom)), {
        onSome: (now) => {
          resume(Effect.succeed(now))
          return Effect.void
        },
        onNone: () => {
          const stop = registry.subscribe(atom, (value) =>
            O.match(look(value), {
              onNone: () => undefined,
              onSome: (seen) => {
                stop()
                resume(Effect.succeed(seen))
              }
            })
          )
          return Effect.sync(stop)
        }
      })
    )
)

/**
 * `wait` of the test's time passes: the work already started first runs to its next wait, then every sleep due by then
 * wakes, then what it woke runs to its next wait. Nothing waits for real.
 */
const passes = (wait: Duration.Input): Effect.Effect<void> =>
  settle.pipe(Effect.andThen(TestClock.adjust(wait)), Effect.andThen(settle))

/** The moment the reads' middleware takes to judge a read that opens (`judging`: 5 ms), and what the read does then. */
const readJudged = passes("5 millis")

/** The first resend of a write that failed in a way that may pass: 400 ms, and up to a fifth more for its jitter. */
const sentAgain = passes("480 millis")

/** The five minutes a read nobody looks at is kept pass, and a second more. */
const fiveMinutesPass = keepUnwatched.pipe(Duration.sum(Duration.seconds(1)), passes)

/**
 * The library's clock, for the registry's idle sweep: it lets an atom nobody reads go on `setTimeout` and `Date.now()`
 * in the registry, which the test's clock cannot move, so a test that crosses it fakes that clock
 * with vi first (`libraryClockFaked`). A screen's leave reaches the read's hold only once the sweep has let the
 * screen's atom go, 50 ms after the leave on `lookingAt`'s page.
 */
const sweptAfterLeave = libraryTimePasses("300 millis")

/**
 * The library's memory host, stamping each command with the test's clock instead of the wall clock it reads by default
 * (`Date.now()`), so its timers follow the test too.
 */
const memoryOnTestClock = Effect.clockWith((clock) =>
  Effect.succeed(InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }))
)

/**
 * The model hosted once, on a memory host of its own, its reads judged by `judge` and its takes by a session that lets
 * everyone in: every client a test connects reaches this one host.
 */
const hosted = (judge: ReturnType<typeof judging>) =>
  Effect.flatMap(memoryOnTestClock, (memory) =>
    Layer.build(Layer.mergeAll(countingOn(memory.layer), judge.layer, signing(true)))
  )

type Host = Effect.Success<ReturnType<typeof hosted>>

type Recording = {
  readonly sent: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly layer: Layer.Layer<Domain.Api.ClientKey<"CountingApi">>
}

/**
 * A client of `host` that writes down the command id of every `Bump` it sends; with `losing`, its first send reaches
 * the model and then loses its answer, as a dropped connection does.
 */
const recording: {
  (losing: boolean): (host: Host) => Recording
  (host: Host, losing: boolean): Recording
} = dual(2, (host: Host, losing: boolean): Recording => {
  const sent = MutableRef.make<ReadonlyArray<string>>([])
  const lostAnswer = RpcClientError.RpcClientError.make({
    reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request: HttpClientRequest.post("http://localhost/api"),
          cause: new TypeError("Failed to fetch")
        })
      })
    )
  })
  const layer = CountingApi.client.pipe(
    Effect.map((api) => {
      const send: typeof api.Bump = (input, options) =>
        Effect.suspend(() => {
          MutableRef.update(sent, A.append(String(options?.commandId)))
          const once = api.Bump(input, options)
          return losing && sent.current.length === 1 ? Effect.andThen(once, Effect.fail(lostAnswer)) : once
        })
      return { ...api, Bump: send }
    }),
    Layer.effect(CountingApi.Client),
    Layer.provide(Domain.protocolInProcess(CountingApi)),
    Layer.provide(Layer.succeedContext(host))
  )
  return { sent, layer }
})

type Page = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly signedIn: Atom.Writable<O.Option<Member>>
}

/**
 * A page: its own registry, signed in as `who`, with its own client of the model, on the test's clock. `idle` is how
 * long the registry keeps an atom nobody reads (the app's is 400 ms, on the wall clock); with none it lets it go at
 * once.
 */
const page: {
  (
    who: O.Option<Member>,
    idle: O.Option<number>
  ): <R>(clientLayer: Layer.Layer<R>) => Effect.Effect<Page, never, Scope.Scope>
  <R>(
    clientLayer: Layer.Layer<R>,
    who: O.Option<Member>,
    idle: O.Option<number>
  ): Effect.Effect<Page, never, Scope.Scope>
} = dual(
  3,
  <R>(
    clientLayer: Layer.Layer<R>,
    who: O.Option<Member>,
    idle: O.Option<number>
  ): Effect.Effect<Page, never, Scope.Scope> => {
    const signedIn = Atom.make(who)
    return Effect.map(
      registryOnTestClock({ api: clientLayer, initialValues: [provideMember(signedIn)], idleTTL: idle }),
      (registry) => ({ registry, signedIn })
    )
  }
)

/**
 * What a page of the hosted model is given: the client its commands go through, and what each member's own client of
 * a live read is made from (the hosted model, and the page's `Watches`, which `opened` and `closed` read).
 */
const served = (host: Host) => {
  const opened: WatchesShape["opened"] = MutableRef.make<ReadonlyArray<O.Option<MemberKey>>>([])
  const closed: WatchesShape["closed"] = MutableRef.make<ReadonlyArray<O.Option<MemberKey>>>([])
  const layer = Layer.mergeAll(
    CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
    Layer.succeedContext(host),
    Layer.sync(Watches, () => Watches.of({ opened, closed }))
  )
  return { opened, closed, layer }
}

/** The app's registry lets an atom nobody reads go 400 ms later: what "at once" is measured against. */
const appIdle = O.some(400)

/** The total a watched counter shows now, if it shows one. */
const shown: {
  (counter: CounterId): (registry: AtomRegistry.AtomRegistry) => O.Option<number>
  (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<number>
} = dual(2, (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<number> =>
  registry.get(total(counter)).pipe(
    AsyncResult.value,
    O.flatMap((snapshot) => O.map(O.fromNullishOr(snapshot.state), (state) => state.total))
  )
)

/** The watched counter's total, if it is `expected` now. */
const showsTotal: {
  (
    counter: CounterId,
    expected: number
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<number, Cause.NoSuchElementError>
  (
    registry: AtomRegistry.AtomRegistry,
    counter: CounterId,
    expected: number
  ): Effect.Effect<number, Cause.NoSuchElementError>
} = dual(
  3,
  (
    registry: AtomRegistry.AtomRegistry,
    counter: CounterId,
    expected: number
  ): Effect.Effect<number, Cause.NoSuchElementError> =>
    found(() => O.filter(shown(registry, counter), (now) => now === expected))
)

type FirstSnapshot = Effect.Effect<Atom.Success<ReturnType<typeof total>>, Cause.NoSuchElementError>

/** The watched counter's first snapshot, if it has one now. */
const firstSnapshot: {
  (counter: CounterId): (registry: AtomRegistry.AtomRegistry) => FirstSnapshot
  (registry: AtomRegistry.AtomRegistry, counter: CounterId): FirstSnapshot
} = dual(2, (registry: AtomRegistry.AtomRegistry, counter: CounterId): FirstSnapshot =>
  found(() => AsyncResult.value(registry.get(total(counter))))
)

/** The command's result, if it has one now other than `before`. */
const answered: {
  <A, E>(
    before: O.Option<unknown>,
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<A, Cause.NoSuchElementError>
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    before: O.Option<unknown>,
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<A, Cause.NoSuchElementError>
} = dual(
  3,
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    before: O.Option<unknown>,
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<A, Cause.NoSuchElementError> =>
    found(() => {
      const now = registry.get(command)
      return AsyncResult.isSuccess(now) && !now.waiting && !O.contains(before, now.value) ? O.some(now.value) : O.none()
    })
)

type HeldTotal = ReturnType<Effect.Success<typeof CountingApi.clientInProcess>["CounterTotal"]["get"]>

/**
 * A counter's total as the model holds it once it has applied `receipt`, read past the atoms. Until the view has
 * applied it, the library reads it again every 25 ms of the clock (`atLeast`): the read is forked, and the test's clock
 * moved past ten of those tries.
 */
const totalHeld: {
  (counter: CounterId, receipt: Commit.Encoded): (host: Host) => HeldTotal
  (host: Host, counter: CounterId, receipt: Commit.Encoded): HeldTotal
} = dual(3, (host: Host, counter: CounterId, receipt: Commit.Encoded): HeldTotal =>
  CountingApi.clientInProcess.pipe(
    Effect.flatMap((api) => api.CounterTotal.get(counter, { atLeast: [receipt] })),
    Effect.provideContext(host),
    Effect.scoped,
    Effect.forkChild,
    Effect.flatMap((read) => Effect.andThen(passes("250 millis"), Fiber.join(read)))
  )
)

/**
 * A page of `counter` for Dana, its registry letting an atom nobody reads go 50 ms later, with the counter bumped to 1
 * and shown: what the tests of a watch kept for the same member start from. `leave` is the screen leaving it.
 */
interface LookingAt {
  readonly client: ReturnType<typeof served>
  readonly registry: AtomRegistry.AtomRegistry
  readonly signedIn: Atom.Writable<ReturnType<typeof memberOf>>
  readonly leave: () => void
}
const lookingAt = Effect.fn("lookingAt")(function* (
  counter: CounterId
): Effect.fn.Return<
  LookingAt,
  Effect.Error<ReturnType<typeof hosted>> | Cause.NoSuchElementError,
  Effect.Services<ReturnType<typeof hosted>>
> {
  // The library's wall clock, for the idle sweep the test then crosses, faked before the page's registry sets a timer.
  yield* libraryClockFaked
  // What other tests left held, let go, so the held members read below are this test's only.
  forgetReads()
  const host = yield* hosted(noExpiry.pipe(judging))
  const client = served(host)
  const { registry, signedIn } = yield* page(client.layer, memberOf("mem_dana", "org_prairie"), O.some(50))
  registry.mount(bump)
  const leave = registry.mount(total(counter))
  registry.set(bump, { counterId: counter, by: 1 })
  yield* readJudged
  yield* showsTotal(registry, counter, 1)
  return { client, registry, signedIn, leave }
})

describe("a model's command", () => {
  it.effect(
    "sends the held id and lets each named read acknowledge the same receipt independently",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const client = recording(host, false)
      const { registry } = yield* page(client.layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const commandId = newRequestId()
      const send = apiRuntime.fn<BumpInput>()((input) =>
        counting.sendCommand({
          commandId,
          reactivityKeys: ["rows", "facets"],
          send: ({ client: api, sent }) => api.Bump(input, sent)
        })
      )
      const read = (key: string) =>
        counting.queried((_api, _get, commits) => Effect.succeed(commits), {
          keep: "Unwatched",
          reactivityKeys: [key]
        })
      const rows = read("rows")
      const facets = read("facets")
      registry.mount(send)
      registry.set(send, { counterId: CounterIds.press, by: 3 })
      yield* settle
      const receipt = yield* answered(registry, O.none(), send)
      expect(client.sent.current).toEqual([commandId])
      expect(read("other").receiptsOf(registry)).toEqual([])
      registry.mount(rows)
      yield* settle
      expect(AsyncResult.value(registry.get(rows))).toEqual(O.some(receipt.commits))
      expect(rows.receiptsOf(registry)).toEqual([])
      expect(facets.receiptsOf(registry)).toEqual(receipt.commits)
      registry.mount(facets)
      yield* settle
      expect(AsyncResult.value(registry.get(facets))).toEqual(O.some(receipt.commits))
      expect(facets.receiptsOf(registry)).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "is one command per press: each press is decided once, under its own command id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | Effect.Error<HeldTotal>,
      Scope.Scope
    > {
      const host = yield* hosted(noExpiry.pipe(judging))
      const client = recording(host, false)
      const { registry } = yield* page(client.layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      registry.mount(bump)
      const counter = CounterIds.press
      registry.set(bump, { counterId: counter, by: 2 })
      yield* settle
      const first = yield* answered(registry, O.none(), bump)
      registry.set(bump, { counterId: counter, by: 3 })
      yield* settle
      const second = yield* answered(registry, O.some(first), bump)
      // Two presses, two ids, two events: the view folded both.
      expect([first.version, second.version, A.dedupe(client.sent.current).length]).toEqual([1, 2, 2])
      const held = yield* totalHeld(host, counter, second)
      expect(held).toEqual({ total: 5 })
    }, Effect.scoped)
  )

  it.effect(
    "is sent again with the same command id after a failure that may pass, and decided once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | Effect.Error<HeldTotal>,
      Scope.Scope
    > {
      const host = yield* hosted(noExpiry.pipe(judging))
      const client = recording(host, true)
      const { registry } = yield* page(client.layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      registry.mount(bump)
      const counter = CounterIds.resend
      registry.set(bump, { counterId: counter, by: 7 })
      yield* sentAgain
      const receipt = yield* answered(registry, O.none(), bump)
      // Sent twice, with one id: the second answer is the first receipt, of the one event.
      expect([client.sent.current.length, A.dedupe(client.sent.current).length, receipt.version]).toEqual([2, 1, 1])
      const held = yield* totalHeld(host, counter, receipt)
      expect(held).toEqual({ total: 7 })
    }, Effect.scoped)
  )

  it.effect(
    "asks again the HTTP reads that show what it changed, once it succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const { registry } = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      // A read that shows the counter totals, counting how often it is asked.
      const asked = MutableRef.make(0)
      const totals = counting.query(() => Effect.sync(() => MutableRef.incrementAndGet(asked)), {
        keep: "Unwatched",
        reactivityKeys: O.some(["counter totals"])
      })
      registry.mount(totals)
      registry.mount(bumpShown)
      yield* settle
      const askedFirst = yield* found(() => AsyncResult.value(registry.get(totals)))
      registry.set(bumpShown, { counterId: CounterIds.asked, by: 1 })
      yield* settle
      yield* answered(registry, O.none(), bumpShown)
      yield* settle
      const askedAfter = yield* found(() =>
        registry.get(totals).pipe(
          AsyncResult.value,
          O.filter((now) => now > 1)
        )
      )
      expect([askedFirst, askedAfter]).toEqual([1, 2])
    }, Effect.scoped)
  )
})

describe("a watched key", () => {
  it.effect(
    "changes on another member's open page when a command changes it, with nothing asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const dana = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const observer = served(host)
      const sam = yield* page(observer.layer, memberOf("mem_sam", "org_prairie"), letGoAtOnce)
      const counter = CounterIds.shared
      dana.registry.mount(bump)
      const looking = sam.registry.mount(total(counter))
      yield* readJudged
      yield* firstSnapshot(sam.registry, counter)
      dana.registry.set(bump, { counterId: counter, by: 4 })
      yield* settle
      const four = yield* showsTotal(sam.registry, counter, 4)
      expect([observer.opened.current, observer.closed.current]).toEqual([[keyOf("mem_sam/org_prairie")], []])
      dana.registry.set(bump, { counterId: counter, by: 6 })
      yield* settle
      const ten = yield* showsTotal(sam.registry, counter, 10)
      expect([four, ten]).toEqual([4, 10])
      expect([observer.opened.current, observer.closed.current]).toEqual([[keyOf("mem_sam/org_prairie")], []])
      looking()
    }, Effect.scoped)
  )

  it.effect(
    "ends in the view's own refusal once the key may no longer be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const { registry } = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const counter = CounterIds.refused
      registry.mount(bump)
      const looking = registry.mount(total(counter))
      registry.set(bump, { counterId: counter, by: 60 })
      yield* readJudged
      yield* showsTotal(registry, counter, 60)
      registry.set(bump, { counterId: counter, by: 50 })
      yield* settle
      const refused = yield* found(() => {
        const now = registry.get(total(counter))
        return AsyncResult.isFailure(now) ? O.some(now.cause.pipe(Cause.squash)) : O.none()
      })
      expect(refused).toBeInstanceOf(TooHigh)
      looking()
    }, Effect.scoped)
  )

  it.effect(
    "is opened for the page's member, closed at once for the organization it left, and starts from nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const client = served(host)
      const { registry, signedIn } = yield* page(client.layer, memberOf("mem_lee", "org_prairie"), appIdle)
      const counter = CounterIds.switched
      registry.mount(bump)
      const looking = registry.mount(total(counter))
      registry.set(bump, { counterId: counter, by: 9 })
      yield* readJudged
      yield* showsTotal(registry, counter, 9)
      registry.set(signedIn, memberOf("mem_lee", "org_harbor"))
      // The other organization's read: waiting, with nothing of the last one's state.
      const switched = registry.get(total(counter))
      expect([switched.waiting, switched.pipe(AsyncResult.value, O.isNone)]).toEqual([true, true])
      // With no real time passed, so well within the 400 ms the registry keeps an atom nobody reads: the left
      // organization's watch is closed.
      yield* settle
      expect([client.opened.current, client.closed.current]).toEqual([
        [keyOf("mem_lee/org_prairie"), keyOf("mem_lee/org_harbor")],
        [keyOf("mem_lee/org_prairie")]
      ])
      expect(heldReadMembers()).not.toContainEqual(keyOf("mem_lee/org_prairie"))
      yield* readJudged
      const again = yield* showsTotal(registry, counter, 9)
      expect(again).toBe(9)
      looking()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "kept while nobody looks, is closed at once when the person signs out or another signs in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { client, registry, signedIn, leave } = yield* lookingAt(CounterIds.left)
      const counter = CounterIds.left
      const dana = memberOf("mem_dana", "org_prairie")
      // The person leaves the screen: for the same member the watch is kept open.
      leave()
      yield* sweptAfterLeave
      expect([client.closed.current, heldReadMembers()]).toEqual([[], [keyOf("mem_dana/org_prairie")]])
      // Signed out: the watch nobody looks at is closed, without waiting for its five minutes or a `forgetReads`.
      registry.set(signedIn, O.none())
      yield* settle
      expect([client.closed.current, heldReadMembers()]).toEqual([[keyOf("mem_dana/org_prairie")], []])
      // Signed in again as somebody else and back: each member's is opened anew and closed when the page leaves them.
      registry.set(signedIn, memberOf("mem_sam", "org_prairie"))
      const looking = registry.mount(total(counter))
      yield* readJudged
      yield* showsTotal(registry, counter, 1)
      registry.set(signedIn, dana)
      yield* readJudged
      looking()
      expect([client.opened.current, client.closed.current]).toEqual([
        [keyOf("mem_dana/org_prairie"), keyOf("mem_sam/org_prairie"), keyOf("mem_dana/org_prairie")],
        [keyOf("mem_dana/org_prairie"), keyOf("mem_sam/org_prairie")]
      ])
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "kept while nobody looks, is closed when `forgetReads` lets go of every read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { client, leave } = yield* lookingAt(CounterIds.forgotten)
      leave()
      yield* sweptAfterLeave
      expect([client.closed.current, heldReadMembers()]).toEqual([[], [keyOf("mem_dana/org_prairie")]])
      // What a sign-out from the page does (`leavePage`): the watch kept for the same member is closed now.
      forgetReads()
      yield* settle
      expect([client.closed.current, heldReadMembers()]).toEqual([[keyOf("mem_dana/org_prairie")], []])
    }, Effect.scoped)
  )

  it.effect(
    "let go by `forgetReads` while it is looked at, is not kept when the screen then leaves it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const dana = keyOf("mem_dana/org_prairie")
      const { client, leave } = yield* lookingAt(CounterIds.forgottenLooked)
      // `leavePage` lets go of every read, and then the screen leaves: the watch let go is closed, and none is opened
      // again for the person the page is leaving, so nothing is kept.
      forgetReads()
      leave()
      yield* sweptAfterLeave
      expect([client.opened.current, client.closed.current, heldReadMembers()]).toEqual([[dana], [dana], []])
    }, Effect.scoped)
  )

  it.effect(
    "let go by `forgetReads` while the screen shows it, is closed, and none is opened until it is refreshed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const counter = CounterIds.forgottenShown
      const dana = keyOf("mem_dana/org_prairie")
      const { client, registry, leave } = yield* lookingAt(counter)
      // The screen still shows it: the watch is closed all the same, and the screen waits, with nothing of its state.
      forgetReads()
      yield* settle
      const waiting = registry.get(total(counter))
      expect([client.opened.current, client.closed.current, AsyncResult.isInitial(waiting)]).toEqual([
        [dana],
        [dana],
        true
      ])
      // A change pushed meanwhile opens nothing for the member the page is leaving.
      registry.set(bump, { counterId: counter, by: 2 })
      yield* settle
      yield* answered(registry, O.none(), bump)
      yield* readJudged
      expect([client.opened.current, shown(registry, counter)]).toEqual([[dana], O.none()])
      // A refresh opens one watch again, which shows the state as it is now.
      registry.refresh(total(counter))
      yield* readJudged
      const again = yield* showsTotal(registry, counter, 3)
      expect([again, client.opened.current, client.closed.current]).toEqual([3, [dana, dana], [dana]])
      leave()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "let go by `forgetReads` while the screen shows it, opens a watch for the next member the page has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const counter = CounterIds.forgottenShown
      const { client, registry, signedIn, leave } = yield* lookingAt(counter)
      forgetReads()
      yield* settle
      registry.set(signedIn, memberOf("mem_sam", "org_prairie"))
      yield* readJudged
      const now = yield* showsTotal(registry, counter, 1)
      expect([now, client.opened.current, client.closed.current]).toEqual([
        1,
        [keyOf("mem_dana/org_prairie"), keyOf("mem_sam/org_prairie")],
        [keyOf("mem_dana/org_prairie")]
      ])
      leave()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "kept while nobody looks, is closed when its five minutes run out, and a return opens it anew",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const counter = CounterIds.expired
      const { client, registry, leave } = yield* lookingAt(counter)
      leave()
      yield* sweptAfterLeave
      expect([client.closed.current, heldReadMembers()]).toEqual([[], [keyOf("mem_dana/org_prairie")]])
      yield* fiveMinutesPass
      // Nothing holds it any more, and nothing names the member it was held for.
      expect([client.closed.current, heldReadMembers()]).toEqual([[keyOf("mem_dana/org_prairie")], []])
      const back = registry.mount(total(counter))
      yield* readJudged
      yield* showsTotal(registry, counter, 1)
      back()
      expect(client.opened.current).toEqual([keyOf("mem_dana/org_prairie"), keyOf("mem_dana/org_prairie")])
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "looked at again, is no longer held: its five minutes run only while nobody looks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const counter = CounterIds.returned
      const { client, registry, leave } = yield* lookingAt(counter)
      leave()
      yield* sweptAfterLeave
      const back = registry.mount(total(counter))
      yield* settle
      // Five minutes on a screen that shows it: the watch is the same one, still the member's.
      yield* fiveMinutesPass
      expect([client.closed.current, heldReadMembers()]).toEqual([[], [keyOf("mem_dana/org_prairie")]])
      // The screen leaves it again: kept, as on the first leave.
      back()
      yield* sweptAfterLeave
      expect([client.opened.current, client.closed.current, heldReadMembers()]).toEqual([
        [keyOf("mem_dana/org_prairie")],
        [],
        [keyOf("mem_dana/org_prairie")]
      ])
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "is kept open while nobody looks, so a return shows its state at once, with the watch not opened again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      // The library's wall clock, for the idle sweep the test crosses, faked before the registry sets a timer.
      yield* libraryClockFaked
      const judge = noExpiry.pipe(judging)
      const host = yield* hosted(judge)
      // The registry lets an atom nobody reads go 50 ms later (the app's: 400 ms).
      const { registry } = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), O.some(50))
      const counter = CounterIds.kept
      registry.mount(bump)
      const leave = registry.mount(total(counter))
      registry.set(bump, { counterId: counter, by: 5 })
      yield* readJudged
      yield* showsTotal(registry, counter, 5)
      const judgedBefore = judge.judged.current
      // The person leaves the screen; meanwhile someone changes the counter; the person comes back.
      leave()
      yield* sweptAfterLeave
      const before = registry.get(bump)
      registry.set(bump, { counterId: counter, by: 2 })
      yield* settle
      yield* answered(registry, AsyncResult.value(before), bump)
      yield* readJudged
      const back = registry.mount(total(counter))
      // At once: the state the watch kept following while nobody looked, never a skeleton, from the same watch.
      expect([shown(registry, counter), judge.judged.current - judgedBefore]).toEqual([O.some(7), 0])
      back()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "carries on when the server closes it to judge it again, every socket with the member's id in its address",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | HttpServerError.ServeError,
      Scope.Scope
    > {
      // The model served over HTTP and WebSockets on a local port, its reads judged with a verdict that holds for
      // one second (the server's floor), so the server closes each open read every second with code 4000.
      const judge = judging(everySecond)
      const host = yield* hosted(judge)
      const { fetch } = yield* CountingApi.pipe(Effect.provideContext(host))
      // The address of every socket the server is asked to open, and each one as it is asked: the server judges
      // the read in that same request, so once it is here the judging has begun.
      const upgrades = MutableRef.make<ReadonlyArray<string>>([])
      const upgraded = yield* Queue.unbounded<string>()
      const recorded = Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (Headers.has(request.headers, "upgrade")) {
          MutableRef.update(upgrades, A.append(request.url))
          yield* Queue.offer(upgraded, request.url)
        }
        return yield* fetch
      })
      const server = yield* Layer.build(NodeHttpServer.layerTest)
      yield* HttpServer.serveEffect()(recorded.pipe(Effect.interruptible)).pipe(Effect.provideContext(server))
      const url: ServedShape["url"] = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(
        Effect.provideContext(server)
      )
      const sockets = Layer.merge(modelHttpClient, Socket.layerWebSocketConstructorGlobal)
      // The page's own client, for its commands, is at the address every member shares.
      const clientLayer = Layer.mergeAll(
        CountingApi.layerClientWebSocket(url).pipe(Layer.provide(sockets)),
        sockets,
        Layer.sync(Served, () => Served.of({ url }))
      )
      const { registry } = yield* page(clientLayer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const counter = CounterIds.judged
      const seen: Array<AsyncResult.AsyncResult<unknown, unknown>> = []
      registry.mount(bump)
      const looking = registry.subscribe(totalOverSockets(counter), (now) => seen.push(now), { immediate: true })
      // A socket is asked for, its read judged: the server's verdict holds from now for its second.
      const judgedOnOpen = Effect.andThen(Queue.take(upgraded), readJudged)
      yield* judgedOnOpen
      yield* seenOverSockets(registry, totalOverSockets(counter), AsyncResult.value)
      const judgedAtOpen = judge.judged.current
      // Two verdicts later: the server closed the read twice, once each second, and the client opened it again
      // each time.
      yield* passes("1 second")
      yield* judgedOnOpen
      yield* passes("1 second")
      yield* judgedOnOpen
      const judgedAgain = yield* found(() =>
        O.liftPredicate(judge.judged.current - judgedAtOpen, (again) => again >= 2)
      )
      registry.set(bump, { counterId: counter, by: 3 })
      const after = yield* seenOverSockets(registry, totalOverSockets(counter), (now) =>
        now.pipe(
          AsyncResult.value,
          O.flatMap((snapshot) => O.map(O.fromNullishOr(snapshot.state), (state) => state.total)),
          O.filter((total) => total === 3)
        )
      )
      expect([judgedAgain >= 2, after, A.filter(seen, AsyncResult.isFailure)]).toEqual([true, 3, []])
      // Every socket, the first and each one opened again, at the member's own address.
      expect([
        upgrades.current.length >= 3,
        A.filter(upgrades.current, (address) => !Str.startsWith("/mem_dana?")(address))
      ]).toEqual([true, []])
      looking()
    }, Effect.scoped)
  )
})

describe("a followed log", () => {
  /** What the log followed from `after` on shows now, if it shows anything. */
  const followedNow: {
    (counter: CounterId, after: number): (registry: AtomRegistry.AtomRegistry) => O.Option<unknown>
    (registry: AtomRegistry.AtomRegistry, counter: CounterId, after: number): O.Option<unknown>
  } = dual(3, (registry: AtomRegistry.AtomRegistry, counter: CounterId, after: number): O.Option<unknown> =>
    AsyncResult.value(registry.get(log({ key: counter, after })))
  )

  /** The places `counter`'s log was asked to be followed from, in the order the reads opened. */
  const placesAsked = (counter: CounterId): ReadonlyArray<number> =>
    A.filterMap(logReads.current, (read) => (read.counter === counter ? Result.succeed(read.after) : Result.failVoid))

  /** Adds `by` to the counter from the page and lets the log's entry arrive. */
  const adds: {
    (counter: CounterId, by: number): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<void>
    (registry: AtomRegistry.AtomRegistry, counter: CounterId, by: number): Effect.Effect<void>
  } = dual(3, (registry: AtomRegistry.AtomRegistry, counter: CounterId, by: number): Effect.Effect<void> =>
    Effect.andThen(
      Effect.sync(() => registry.set(bump, { counterId: counter, by })),
      Effect.andThen(settle, settle)
    )
  )

  /** Dana's page, the counter bumped by 1 and by 2, and its log followed from the start. */
  const followingTwo = Effect.fn("followingTwo")(function* (
    counter: CounterId
  ): Effect.fn.Return<
    Page & { readonly leave: () => void },
    Effect.Error<ReturnType<typeof hosted>>,
    Effect.Services<ReturnType<typeof hosted>>
  > {
    const host = yield* hosted(noExpiry.pipe(judging))
    const { registry, signedIn } = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
    registry.mount(bump)
    yield* adds(registry, counter, 1)
    yield* adds(registry, counter, 2)
    const leave = registry.mount(log({ key: counter, after: 0 }))
    yield* settle
    yield* settle
    expect(followedNow(registry, counter, 0)).toEqual(O.some({ state: [1, 3], live: true, cursor: 2 }))
    return { registry, signedIn, leave }
  })

  it.effect(
    "mounted again with the cursor it had, receives each later entry once and none twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const counter = CounterIds.followed
      const { registry, leave } = yield* followingTwo(counter)
      leave()
      forgetReads()
      // One entry written while nothing follows the log, and one once it is followed again.
      yield* adds(registry, counter, 3)
      const back = registry.mount(log({ key: counter, after: 2 }))
      yield* settle
      yield* settle
      expect(followedNow(registry, counter, 2)).toEqual(O.some({ state: [6], live: true, cursor: 3 }))
      yield* adds(registry, counter, 4)
      expect(followedNow(registry, counter, 2)).toEqual(O.some({ state: [6, 10], live: true, cursor: 4 }))
      expect(placesAsked(counter)).toEqual([0, 2])
      back()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "refreshed while it is shown, goes on after the last entry it folded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const counter = CounterIds.followedAgain
      const { registry, leave } = yield* followingTwo(counter)
      registry.refresh(log({ key: counter, after: 0 }))
      yield* settle
      yield* settle
      yield* adds(registry, counter, 3)
      expect(followedNow(registry, counter, 0)).toEqual(O.some({ state: [1, 3, 6], live: true, cursor: 3 }))
      expect(placesAsked(counter)).toEqual([0, 2])
      leave()
      forgetReads()
    }, Effect.scoped)
  )

  it.effect(
    "for another member starts from its own place, with nothing of the last one's entries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const counter = CounterIds.followedSwitched
      const { registry, signedIn, leave } = yield* followingTwo(counter)
      registry.set(signedIn, memberOf("mem_sam", "org_prairie"))
      expect(followedNow(registry, counter, 0)).toEqual(O.none())
      yield* settle
      yield* settle
      expect(followedNow(registry, counter, 0)).toEqual(O.some({ state: [1, 3], live: true, cursor: 2 }))
      expect(placesAsked(counter)).toEqual([0, 0])
      leave()
      forgetReads()
    }, Effect.scoped)
  )
})

describe("a live read's hold", () => {
  it.effect(
    "holds nothing for a member the page has already left, and says so to the read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* page(Layer.empty, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      // The page has heard who is signed in now before the read it left is let go.
      expect(registry.get(memberKey)).toEqual(keyOf("mem_dana/org_prairie"))
      const left = MutableRef.make<ReadonlyArray<O.Option<MemberKey>>>([])
      const holds = makeHolds({
        forget: () => {},
        leave: (who) => MutableRef.update(left, A.append(who)),
        members: () => []
      })
      const read = Atom.make(0)
      holds.left(registry, keyOf("mem_sam/org_prairie"), read)
      // Nothing keeps it: the registry lets it go at its next turn, as it does any atom nobody reads.
      yield* settle
      expect([left.current, registry.getNodes().has(read)]).toEqual([[keyOf("mem_sam/org_prairie")], false])
    })
  )

  it.effect(
    "ends when its five minutes run out, says so to the read once, and hears no later change of member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, signedIn } = yield* page(Layer.empty, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const left = MutableRef.make<ReadonlyArray<O.Option<MemberKey>>>([])
      const holds = makeHolds({
        forget: () => {},
        leave: (who) => MutableRef.update(left, A.append(who)),
        members: () => []
      })
      const read = Atom.make(0)
      holds.left(registry, keyOf("mem_dana/org_prairie"), read)
      yield* settle
      expect([left.current, registry.getNodes().has(read)]).toEqual([[], true])
      yield* fiveMinutesPass
      expect([left.current, registry.getNodes().has(read)]).toEqual([[keyOf("mem_dana/org_prairie")], false])
      // The page's member changes after the hold ended: nothing more is said for it.
      registry.set(signedIn, memberOf("mem_sam", "org_prairie"))
      yield* settle
      expect(left.current).toEqual([keyOf("mem_dana/org_prairie")])
    })
  )

  it.effect(
    "taken again for the same member, lets go of the earlier one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* page(Layer.empty, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      const holds = makeHolds({ forget: () => {}, leave: () => {}, members: () => [] })
      const earlier = Atom.make(0)
      const later = Atom.make(1)
      holds.left(registry, keyOf("mem_dana/org_prairie"), earlier)
      holds.left(registry, keyOf("mem_dana/org_prairie"), later)
      yield* settle
      expect([registry.getNodes().has(earlier), registry.getNodes().has(later)]).toEqual([false, true])
      holds.looked(keyOf("mem_dana/org_prairie"))
      yield* settle
      expect(registry.getNodes().has(later)).toBe(false)
    })
  )
})

/** The model's session refusing a call: the page that sent it was opened for somebody else than is signed in now. */
const nobodyAsNamed = NotSignedIn.make({
  detail: AccessReason.cases.AnotherMember.make({})
})

/** A live read that gave up on its connection, as the library ends it after its last reconnect. */
const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    message: "Live read CounterTotal.watch lost its connection",
    cause: undefined
  })
})

/** How the server answers a watch of `counter` before it is read: refused for want of a member, a lost connection, or not at all. */
const refusalOf = (counter: CounterId): Effect.Effect<void, NotSignedIn | RpcClientError.RpcClientError> =>
  counter === CounterIds.unsigned || counter === CounterIds.unsignedToo
    ? Effect.fail(nobodyAsNamed)
    : counter === CounterIds.lost
      ? Effect.fail(lostConnection)
      : Effect.void

/**
 * A watched counter whose watch the server refuses for want of a member (two counters), or which loses its
 * connection (one), and any other as the model answers it.
 */
const guardedTotal = counting.watched((api, counter: CounterId) =>
  refusalOf(counter).pipe(Effect.as(api.CounterTotal.watch(counter)), Stream.unwrap)
)

/** Refused for want of a member the first `refusals` times it is sent, then sent to the model. */
const refusedFirst = (refusals: number) => {
  const sent = MutableRef.make(0)
  const refusedNow: Effect.Effect<void, NotSignedIn> = Effect.suspend(() =>
    MutableRef.incrementAndGet(sent) <= refusals ? Effect.fail(nobodyAsNamed) : Effect.void
  )
  const press = counting.command<BumpInput>()(
    (api, input, options) => Effect.andThen(refusedNow, api.Bump(input, options)),
    { reactivityKeys: O.none(), shows: O.none() }
  )
  return { sent, press }
}

/**
 * A page whose session is a stand-in that counts how often who is signed in is asked, and is then being asked until
 * the test answers (`answer`), as the app's session is: the member it answers is who the page is for from then on. Its
 * registry is on the test's clock.
 */
const askingPage = Effect.fn("askingPage")(function* (clientLayer: Layer.Layer<never>): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly asks: MutableRef.MutableRef<number>
    readonly answer: (who: ReturnType<typeof memberOf>) => void
  },
  never,
  Scope.Scope
> {
  const signedIn = Atom.make(memberOf("mem_dana", "org_prairie")).pipe(Atom.keepAlive)
  const asking = Atom.make(false).pipe(Atom.keepAlive)
  const asks = MutableRef.make(0)
  const session = Atom.readable(
    (get) => get(signedIn),
    () => {
      MutableRef.increment(asks)
      registry.set(asking, true)
    }
  )
  const registry = yield* registryOnTestClock({
    api: clientLayer,
    initialValues: [provideMember(session), provideWhoIsSignedInAsked(asking)],
    idleTTL: O.none()
  })
  const answer = (who: ReturnType<typeof memberOf>) => {
    registry.set(signedIn, who)
    registry.set(asking, false)
  }
  return { registry, asks, answer }
})

/** What a watched counter or a command ended in, if it has failed now: the failure itself. */
const failureOf: {
  <A, E>(
    atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<unknown, Cause.NoSuchElementError>
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<unknown, Cause.NoSuchElementError>
} = dual(
  2,
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<unknown, Cause.NoSuchElementError> =>
    found(() => {
      const now = registry.get(atom)
      return AsyncResult.isFailure(now) && !now.waiting ? O.some(now.cause.pipe(Cause.squash)) : O.none()
    })
)

/** How often the page has asked who is signed in, if it has asked at all by now. */
const askedYet = (asks: MutableRef.MutableRef<number>) =>
  found(() =>
    asks.pipe(
      MutableRef.get,
      O.liftPredicate((n) => n > 0)
    )
  )

describe("a model call refused for want of a member", () => {
  it.effect(
    "two refused watches ask once and end when the same member's retry is refused again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const t = yield* askingPage(served(host).layer)
      t.registry.mount(guardedTotal(CounterIds.unsigned))
      t.registry.mount(guardedTotal(CounterIds.unsignedToo))
      yield* settle
      expect(MutableRef.get(t.asks)).toBe(1)
      t.answer(memberOf("mem_dana", "org_prairie"))
      yield* settle
      const first = yield* failureOf(t.registry, guardedTotal(CounterIds.unsigned))
      const second = yield* failureOf(t.registry, guardedTotal(CounterIds.unsignedToo))
      expect([first, second, MutableRef.get(t.asks)]).toEqual([nobodyAsNamed, nobodyAsNamed, 1])
    }, Effect.scoped)
  )

  it.effect(
    "a one-shot query waits for its original member before resending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const constructed: Array<O.Option<MemberKey>> = []
      const sent: Array<readonly [O.Option<MemberKey>, O.Option<MemberKey>]> = []
      const host = yield* hosted(noExpiry.pipe(judging))
      const t = yield* askingPage(served(host).layer)
      const original = keyOf("mem_dana/org_prairie")
      const other = keyOf("mem_dana/org_northline")
      const row = counting.queried(
        (_client, get) => {
          const owner = get.registry.get(memberKey)
          constructed.push(owner)
          return Effect.suspend(() => {
            const forMember = get.registry.get(memberKey)
            sent.push([owner, forMember])
            return sent.length === 1 ? Effect.fail(nobodyAsNamed) : Effect.succeed(forMember)
          })
        },
        { reactivityKeys: [], keep: "Page" }
      )
      t.registry.mount(row)
      yield* settle
      expect([t.asks.current, constructed, sent]).toEqual([1, [original], [[original, original]]])
      t.answer(memberOf("mem_dana", "org_northline"))
      yield* settle
      expect(constructed).toEqual([original, other])
      expect(sent).toEqual([
        [original, original],
        [other, other]
      ])
      expect(AsyncResult.value(t.registry.get(row))).toEqual(O.some(other))
      expect(heldReadMembers()).toContainEqual(original)
      t.answer(memberOf("mem_dana", "org_prairie"))
      yield* settle
      expect([t.asks.current, constructed, sent]).toEqual([
        1,
        [original, other],
        [
          [original, original],
          [other, other],
          [original, original]
        ]
      ])
      expect(AsyncResult.value(t.registry.get(row))).toEqual(O.some(original))
    })
  )

  it.effect(
    "a watched read that lost its connection asks nothing: it was not refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const t = yield* askingPage(served(host).layer)
      t.registry.mount(guardedTotal(CounterIds.lost))
      yield* settle
      const lost = yield* failureOf(t.registry, guardedTotal(CounterIds.lost))
      expect([lost, MutableRef.get(t.asks)]).toEqual([lostConnection, 0])
    }, Effect.scoped)
  )

  it.effect(
    "a command: asks once, waits for the answer, and is sent once more for the same member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const t = yield* askingPage(served(host).layer)
      const { sent, press } = refusedFirst(1)
      t.registry.mount(press)
      t.registry.set(press, { counterId: CounterIds.unsigned, by: 1 })
      yield* settle
      yield* askedYet(t.asks)
      // Asked, and held: not sent again until who is signed in is known.
      yield* settle
      expect([MutableRef.get(t.asks), MutableRef.get(sent), t.registry.get(press).waiting]).toEqual([1, 1, true])
      t.answer(memberOf("mem_dana", "org_prairie"))
      yield* settle
      const receipt = yield* answered(t.registry, O.none(), press)
      expect([MutableRef.get(sent), receipt.version]).toEqual([2, 1])
    }, Effect.scoped)
  )

  it.effect(
    "a command, after the person's own switch of organization: not sent there, and said so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const host = yield* hosted(noExpiry.pipe(judging))
      const t = yield* askingPage(served(host).layer)
      const { sent, press } = refusedFirst(1)
      t.registry.mount(press)
      t.registry.set(press, { counterId: CounterIds.unsignedToo, by: 1 })
      yield* settle
      yield* askedYet(t.asks)
      t.answer(memberOf("mem_dana", "org_northline"))
      yield* settle
      const failed = yield* failureOf(t.registry, press)
      expect([NotSentElsewhere.is(failed), MutableRef.get(sent)]).toEqual([true, 1])
    }, Effect.scoped)
  )
})

/** A take's input: the counter and how much it takes. */
type TakeInput = Parameters<CountingClient["Take"]>[0]

const take = counting.command<TakeInput>()((api, input, sent) => api.Take(input, sent), {
  reactivityKeys: O.none(),
  shows: O.none()
})

/**
 * The model hosted on a memory host whose control the test holds (`commits`: every event it stored, by stream), its
 * takes judged by a session that lets everyone in or (`signedIn` false) nobody.
 */
const hostedWithControl = (signedIn: boolean) =>
  Effect.flatMap(memoryOnTestClock, (memory) =>
    Layer.mergeAll(countingOn(memory.layer), noExpiry.pipe(judging).layer, signing(signedIn)).pipe(
      Layer.build,
      Effect.map((host) => ({ control: memory.control, host }))
    )
  )

/** The events the memory host stored on `counter`'s stream. */
const commitsOn: {
  (counter: CounterId): (control: InMemory.Control) => InMemory.Control["commits"]
  (control: InMemory.Control, counter: CounterId): InMemory.Control["commits"]
} = dual(2, (control: InMemory.Control, counter: CounterId): InMemory.Control["commits"] =>
  A.filter(control.commits, (commit) => commit.aggregate === "Counter" && commit.id === counter)
)

describe("the kit's atoms on a real model in process", () => {
  it.effect(
    "a press whose answer was lost is sent again under its command id and stored once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { control, host } = yield* hostedWithControl(true)
      const client = recording(host, true)
      const { registry } = yield* page(client.layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      registry.mount(bump)
      registry.set(bump, { counterId: CounterIds.taken, by: 3 })
      yield* sentAgain
      yield* answered(registry, O.none(), bump)
      // Sent twice under one id; the model stored one event.
      expect([client.sent.current.length, A.dedupe(client.sent.current).length]).toEqual([2, 1])
      expect(commitsOn(control, CounterIds.taken).length).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "a refused command leaves the atom holding the refusal's own class, and stores nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { control, host } = yield* hostedWithControl(true)
      const { registry } = yield* page(served(host).layer, memberOf("mem_dana", "org_prairie"), letGoAtOnce)
      registry.mount(take)
      registry.set(take, { counterId: CounterIds.overdrawn, by: 5 })
      yield* settle
      const refused = yield* failureOf(registry, take)
      const cause = yield* found(() => {
        const now = registry.get(take)
        return AsyncResult.isFailure(now) ? O.some(now.cause) : O.none()
      })
      expect([BelowZero.is(refused), Cause.hasDies(cause), commitsOn(control, CounterIds.overdrawn)]).toEqual([
        true,
        false,
        []
      ])
    }, Effect.scoped)
  )

  it.effect(
    "a command its session refuses leaves the atom holding the session's error, and stores nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { control, host } = yield* hostedWithControl(false)
      const t = yield* askingPage(served(host).layer)
      t.registry.mount(take)
      t.registry.set(take, { counterId: CounterIds.nobody, by: 0 })
      // Refused for want of a member: the page asks who is signed in once, is told the same member, and sends it
      // once more, which the session refuses again.
      yield* settle
      yield* askedYet(t.asks)
      t.answer(memberOf("mem_dana", "org_prairie"))
      yield* settle
      const refused = yield* failureOf(t.registry, take)
      expect([NotSignedIn.is(refused), commitsOn(control, CounterIds.nobody)]).toEqual([true, []])
    }, Effect.scoped)
  )

  const provideApiRequiresSession = () => {
    const withoutSession = CountingApi.layerClientInProcess.pipe(
      Layer.provide(Layer.mergeAll(CountingHost, noExpiry.pipe(judging).layer))
    )
    const withSession = CountingApi.layerClientInProcess.pipe(
      Layer.provide(Layer.mergeAll(CountingHost, noExpiry.pipe(judging).layer, signing(true)))
    )
    // @ts-expect-error The API provider cannot be called with a layer that still requires a session.
    expectTypeOf<typeof provideApi>().toExtend<(layer: typeof withoutSession) => unknown>()
    provideApi(withSession)
  }
  void provideApiRequiresSession
})
