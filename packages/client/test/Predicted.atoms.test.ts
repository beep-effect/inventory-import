/**
 * A model command's change shown before the server answers, through the kit's atoms, on a small model hosted in memory
 * whose deliveries wait for the test (`InMemory.make({ manual: true })`), so the view is behind the command until the
 * test lets it catch up. The rules that would hurt if wrong: a press shows the aggregate's own prediction at once,
 * folded by the view's `evolve`; it stays shown after the command has answered, until the view delivers the entry
 * carrying the press's command id, so the screen never steps back; a refused press leaves at once while another still
 * on its way keeps showing; and a press the prediction refuses shows nothing and is still sent, for the server decides.
 * Said plainly: tests of each rule, not a proof.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"
import * as TestSchema from "effect/testing/TestSchema"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"
import * as InMemory from "@alchemy.run/domain/InMemory"
import * as Read from "@alchemy.run/domain/Read"
import { vi } from "vitest"

import { provideMember } from "@inventory/client/Member.runtime"
import type { Frame, Snapshot } from "@inventory/client/Model.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
import type { PredictAt } from "@inventory/client/Model.schema"
import { Commit } from "@inventory/client/Receipt.schema"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import type { Bumped, CounterId } from "./Counting.fixture"
import {
  BelowZero,
  Bump,
  Counter,
  CounterIds,
  CounterTotal,
  CountingApi,
  Take,
  countingOn,
  judging,
  signing
} from "./Counting.fixture"
import { registryOnTestClock, settle } from "./TestWorld.fixture"

type CountingClient = Effect.Success<typeof CountingApi.clientInProcess>
type BumpInput = Parameters<CountingClient["Bump"]>[0]
type TakeInput = Parameters<CountingClient["Take"]>[0]
/** The counter's total as the view and the aggregate hold it, or none yet. */
type CounterTotalState = typeof Counter.definition.initial | null

const counting = makeModelAtoms(CountingApi.Client, { liveClient: () => CountingApi.layerClientInProcess })

/** Entries that gave up on their connection, as the library ends them after the last reconnect. */
const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    message: "Live read CounterTotal.events lost its connection",
    cause: undefined
  })
})

/** The counter's total as a screen shows it, with each press still on its way on top. */
const totals = counting.predicted({
  watch: dual(2, (api: CountingClient, counter: CounterId) => api.CounterTotal.watch(counter)),
  events: dual(3, (api: CountingClient, counter: CounterId, after: number) =>
    api.CounterTotal.events(counter, { after })
  ),
  fold: dual(4, (counter: CounterId, state: CounterTotalState, event: Bumped, envelope: Aggregate.Envelope) =>
    CounterTotal.evolve(state, { name: "Counter", event, source: Counter.ref(counter), envelope })
  )
})

/** The counter as the aggregate holds it, from what the screen shows: one nothing was added to yet starts at 0. */
const counterOf = (state: CounterTotalState) => O.getOrElse(O.fromNullOr(state), () => Counter.definition.initial)

/** A moment on the way to the server: the press's fiber yields, so the answer never comes within the press. */
const onTheWay = Effect.yieldNow

/** A bump, sent after a moment on the way, as over a network. */
const bump = counting.command<BumpInput>()((api, input, sent) => Effect.andThen(onTheWay, api.Bump(input, sent)), {
  reactivityKeys: O.none(),
  shows: O.some(
    totals.predicted({
      key: (input: BumpInput) => input.counterId,
      predict: dual(3, (state: CounterTotalState, input: BumpInput, at: PredictAt) =>
        Counter.predict(counterOf(state), Bump.make(input), at)
      )
    })
  )
})

/** A take, sent the same way. */
const take = counting.command<TakeInput>()((api, input, sent) => Effect.andThen(onTheWay, api.Take(input, sent)), {
  reactivityKeys: O.none(),
  shows: O.some(
    totals.predicted({
      key: (input: TakeInput) => input.counterId,
      predict: dual(3, (state: CounterTotalState, input: TakeInput, at: PredictAt) =>
        Counter.predict(counterOf(state), Take.make(input), at)
      )
    })
  )
})

/**
 * The model hosted on a memory host whose deliveries wait for `drain`: a command is stored at once, and the view
 * applies it only when the test drains.
 */
const heldBack = Effect.gen(function* () {
  const memory = InMemory.make({ manual: true })
  const host = yield* Layer.build(Layer.mergeAll(countingOn(memory.layer), judging(O.none()).layer, signing(true)))
  return { control: memory.control, host }
})

type Host = Effect.Success<typeof heldBack>["host"]

const danaSignedIn = O.some(
  Member.make({
    id: MemberId.make("mem_dana"),
    name: DisplayName.make("Dana Whitfield"),
    role: "admin",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: DisplayName.make("org_prairie")
  })
)

const danasSession = Atom.make(danaSignedIn)

/** Dana's page of the hosted model: its own registry and its own client. */
const danasPage = (host: Host) =>
  registryOnTestClock({
    api: Layer.mergeAll(
      CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
      Layer.succeedContext(host)
    ),
    initialValues: [provideMember(danasSession)],
    idleTTL: O.none()
  })

/** What someone else sends straight to the model, past the page. */
const elsewhere: {
  <A, E>(send: (api: CountingClient) => Effect.Effect<A, E>): (host: Host) => Effect.Effect<A, E>
  <A, E>(host: Host, send: (api: CountingClient) => Effect.Effect<A, E>): Effect.Effect<A, E>
} = dual(2, <A, E>(host: Host, send: (api: CountingClient) => Effect.Effect<A, E>): Effect.Effect<A, E> =>
  Effect.flatMap(CountingApi.clientInProcess, send).pipe(Effect.provideContext(host), Effect.scoped)
)

/** What a screen shows of a counter: its total, and how many presses are still on their way. */
interface Showing {
  readonly total: number
  readonly pending: number
  readonly waiting: boolean
}

/** What the screen shows of a counter now. */
const showing: {
  (counter: CounterId): (registry: AtomRegistry.AtomRegistry) => O.Option<Showing>
  (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<Showing>
} = dual(2, (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<Showing> => {
  const now = registry.get(totals.shown(counter))
  return now.pipe(
    AsyncResult.value,
    O.map(
      (
        snapshot: Snapshot<{
          readonly total: number
        }>
      ) => ({
        total: O.match(O.fromNullOr(snapshot.state), {
          onNone: () => {
            const initial = CounterTotal.definition.initial
            assertDefined(initial)
            return initial.total
          },
          onSome: (state) => state.total
        }),
        pending: registry.get(totals.pending(counter)).length,
        waiting: now.waiting
      })
    )
  )
})

/** The screen once it shows `expected` of its counter. */
const shows: {
  (
    expected: Omit<Showing, "waiting"> & { readonly counter: CounterId }
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<void>
  (
    registry: AtomRegistry.AtomRegistry,
    expected: Omit<Showing, "waiting"> & { readonly counter: CounterId }
  ): Effect.Effect<void>
} = dual(
  2,
  (registry: AtomRegistry.AtomRegistry, expected: Omit<Showing, "waiting"> & { readonly counter: CounterId }) =>
    settle.pipe(
      Effect.andThen(TestClock.adjust("5 millis")),
      Effect.andThen(settle),
      Effect.map(() => {
        const now = showing(registry, expected.counter)
        expect(now).toEqual(O.some({ total: expected.total, pending: expected.pending, waiting: true }))
      })
    )
)

/** The command's outcome once it has one. */
const outcome: {
  <A, E>(
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<Exit.Exit<A, E>, Cause.NoSuchElementError>
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<Exit.Exit<A, E>, Cause.NoSuchElementError>
} = dual(2, <A, E>(registry: AtomRegistry.AtomRegistry, command: Atom.Atom<AsyncResult.AsyncResult<A, E>>) =>
  settle.pipe(
    Effect.andThen((): Effect.Effect<Exit.Exit<A, E>, Cause.NoSuchElementError> => {
      const now = registry.get(command)
      if (now.waiting) return Effect.fromOption(O.none())
      if (AsyncResult.isSuccess(now)) return Effect.succeed(Exit.succeed(now.value))
      if (AsyncResult.isFailure(now)) return now.cause.pipe(Exit.failCause, Effect.succeed)
      return Effect.fromOption(O.none())
    })
  )
)

describe("a model command's predicted change", () => {
  it.effect(
    "reads as pending at once, and settles only when the view delivers the entry carrying its command id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | Effect.Error<ReturnType<CountingClient["CounterTotal"]["list"]>>,
      Scope.Scope
    > {
      const { control, host } = yield* heldBack
      const registry = yield* danasPage(host)
      const counter = CounterIds.predicted
      registry.mount(bump)
      registry.mount(totals.shown(counter))
      registry.mount(totals.pending(counter))
      yield* shows(registry, { counter, total: 0, pending: 0 })
      registry.set(bump, { counterId: counter, by: 4 })
      // At once, before any answer: the model's own prediction.
      expect(showing(registry, counter)).toEqual(O.some({ total: 4, pending: 1, waiting: true }))
      const [pressed] = registry.get(totals.pending(counter))
      const answer = yield* outcome(registry, bump)
      expect(Exit.isSuccess(answer)).toBe(true)
      // Answered, but the view has not delivered its entry (nothing is delivered until the test drains): still shown.
      expect(showing(registry, counter)).toEqual(O.some({ total: 4, pending: 1, waiting: true }))
      yield* control.drain
      yield* shows(registry, { counter, total: 4, pending: 0 })
      // The entry that settled it carries the press's command id.
      const listing = yield* elsewhere(host, (api) => api.CounterTotal.list(counter, { atLeast: [] })).pipe(
        Effect.forkChild
      )
      yield* settle
      yield* TestClock.adjust("5 millis")
      const entries = yield* Fiber.join(listing)
      expect(A.map(entries.entries, (entry) => entry.envelope.commandId)).toEqual([pressed])
    }, Effect.scoped)
  )

  it.effect(
    "taken with nothing recorded, leaves once the view has applied the stream's version it answered with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { control, host } = yield* heldBack
      const registry = yield* danasPage(host)
      const counter = CounterIds.nothing
      registry.mount(bump)
      registry.mount(totals.shown(counter))
      registry.mount(totals.pending(counter))
      registry.set(bump, { counterId: counter, by: 2 })
      yield* outcome(registry, bump)
      yield* control.drain
      yield* shows(registry, { counter, total: 2, pending: 0 })
      // A bump by nothing: the server records nothing, so no entry will carry its id.
      registry.set(bump, { counterId: counter, by: 0 })
      expect(showing(registry, counter)).toEqual(O.some({ total: 2, pending: 1, waiting: true }))
      const answer = yield* outcome(registry, bump)
      assertTrue(Exit.isSuccess(answer))
      expect(answer.value.version).toBe(1)
      // The view already applied version 1 of the counter's stream: settled, with nothing drained.
      yield* shows(registry, { counter, total: 2, pending: 0 })
    }, Effect.scoped)
  )

  it.effect(
    "refused, leaves at once, while another press still on its way keeps showing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | Effect.Error<ReturnType<CountingClient["Take"]>>,
      Scope.Scope
    > {
      const { control, host } = yield* heldBack
      const registry = yield* danasPage(host)
      const counter = CounterIds.refusedBeside
      registry.mount(bump)
      registry.mount(take)
      registry.mount(totals.shown(counter))
      registry.mount(totals.pending(counter))
      registry.set(bump, { counterId: counter, by: 6 })
      yield* outcome(registry, bump)
      yield* control.drain
      yield* shows(registry, { counter, total: 6, pending: 0 })
      // Someone else takes the six; Dana's screen has not heard of it yet.
      yield* elsewhere(host, (api) => api.Take({ counterId: counter, by: 6 }))
      registry.set(bump, { counterId: counter, by: 1 })
      yield* outcome(registry, bump)
      const [stillOnItsWay] = registry.get(totals.pending(counter))
      // Predicted on the 7 the screen shows: taken, and shown at once. The server holds 1: refused.
      registry.set(take, { counterId: counter, by: 5 })
      expect(showing(registry, counter)).toEqual(O.some({ total: 2, pending: 2, waiting: true }))
      const refused = yield* outcome(registry, take)
      assertTrue(Exit.isFailure(refused))
      expect(O.exists(Cause.findErrorOption(refused.cause), BelowZero.is)).toBe(true)
      // At once: the refused one is off, the bump still on its way still shows.
      expect([showing(registry, counter), registry.get(totals.pending(counter))]).toEqual([
        O.some({ total: 7, pending: 1, waiting: true }),
        [stillOnItsWay]
      ])
      yield* control.drain
      yield* shows(registry, { counter, total: 1, pending: 0 })
    }, Effect.scoped)
  )

  it.effect(
    "refused by the prediction, shows nothing and is still sent: the server decides",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | Effect.Error<ReturnType<CountingClient["Bump"]>>,
      Scope.Scope
    > {
      const { control, host } = yield* heldBack
      const registry = yield* danasPage(host)
      const counter = CounterIds.predictedRefused
      registry.mount(take)
      registry.mount(totals.shown(counter))
      registry.mount(totals.pending(counter))
      yield* shows(registry, { counter, total: 0, pending: 0 })
      // Someone else adds ten; Dana's screen still shows nothing in the counter.
      yield* elsewhere(host, (api) => api.Bump({ counterId: counter, by: 10 }))
      registry.set(take, { counterId: counter, by: 3 })
      // The prediction, on the 0 the screen shows, refuses: nothing is shown.
      expect(showing(registry, counter)).toEqual(O.some({ total: 0, pending: 0, waiting: true }))
      const taken = yield* outcome(registry, take)
      assertTrue(Exit.isSuccess(taken))
      expect(taken.value.version).toBe(2)
      yield* control.drain
      yield* shows(registry, { counter, total: 7, pending: 0 })
    }, Effect.scoped)
  )
})

it.effect(
  "waits for the snapshot cursor after a matching entry and keeps a later press applied",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { host } = yield* heldBack
    const registry = yield* danasPage(host)
    const snapshots = yield* Queue.unbounded<Snapshot<number>>()
    const entries = yield* Queue.unbounded<Frame>()
    const counter = CounterIds.predicted
    const view = counting.predicted({
      watch: dual(2, (_api: CountingClient, _key: CounterId) => Stream.take(Stream.fromQueue(snapshots), 1)),
      events: dual(3, (_api: CountingClient, _key: CounterId, _after: number) => Stream.fromQueue(entries)),
      fold: dual(4, (_key: CounterId, state: number | null, _event: unknown, _envelope: unknown) => state)
    })
    const press = counting.command<number>()((_api, input) => Effect.succeed(input), {
      reactivityKeys: O.none(),
      shows: O.some(
        view.byHand({
          key: () => counter,
          apply: dual(2, (state: number | null, input: number) =>
            O.match(O.fromNullOr(state), { onNone: () => input, onSome: (value) => value * 10 + input })
          )
        })
      )
    })
    const shown = view.shown(counter)
    const pending = view.pending(counter)
    registry.mount(shown)
    registry.mount(pending)
    registry.mount(press)
    const seen = () => {
      const result = registry.get(shown)
      return [
        result.pipe(
          AsyncResult.value,
          O.map((snapshot) => snapshot.state)
        ),
        result.waiting
      ]
    }
    yield* Queue.offer(snapshots, { state: 0, cursor: 0, position: null })
    yield* Queue.offerAll(
      entries,
      A.map(A.range(1, 1_000), (seq) => ({ envelope: { commandId: `other-${seq}`, seq } }))
    )
    yield* Queue.offer(entries, Read.CaughtUp.make({ cursor: 1_000 }))
    yield* settle
    expect(seen()).toEqual([O.some(0), false])
    const largestHistory = () =>
      A.reduce(A.fromIterable(registry.getNodes().values()), 0, (size, node) =>
        node
          .valueOption()
          .pipe(
            O.filter(AsyncResult.isAsyncResult),
            O.flatMap(AsyncResult.value),
            O.filter(HashMap.isHashMap),
            O.match({ onNone: () => size, onSome: (history) => Math.max(size, HashMap.size(history)) })
          )
      )
    expect(largestHistory()).toBe(0)
    registry.set(press, 1)
    registry.set(press, 2)
    const [first, second] = registry.get(pending)
    expect(seen()).toEqual([O.some(12), true])
    expect(first).toBeDefined()
    expect(second).toBeDefined()
    const before = yield* registry.get(shown).pipe(AsyncResult.value, Effect.fromOption)
    yield* Queue.offer(entries, { envelope: { commandId: "unrelated-while-pending", seq: 1 } })
    yield* settle
    const after = yield* registry.get(shown).pipe(AsyncResult.value, Effect.fromOption)
    expect(after).toBe(before)
    yield* O.fromUndefinedOr(first).pipe(
      Effect.fromOption,
      Effect.flatMap((commandId) => Queue.offer(entries, { envelope: { commandId, seq: 1 } }))
    )
    yield* settle
    expect(seen()).toEqual([O.some(12), true])
    expect(registry.get(pending)).toEqual([first, second])
    expect(largestHistory()).toBeLessThanOrEqual(2)
    yield* Queue.offer(snapshots, { state: 1, cursor: 1, position: null })
    registry.refresh(shown)
    yield* settle
    expect(registry.get(pending)).toEqual([second])
    expect(seen()).toEqual([O.some(12), true])
    yield* O.fromUndefinedOr(second).pipe(
      Effect.fromOption,
      Effect.flatMap((commandId) => Queue.offer(entries, { envelope: { commandId, seq: 2 } }))
    )
    yield* Queue.offer(snapshots, { state: 12, cursor: 2, position: null })
    registry.refresh(shown)
    yield* settle
    expect(seen()).toEqual([O.some(12), false])
    expect(registry.get(pending)).toEqual([])
    expect(largestHistory()).toBe(0)
  })
)

it.effect(
  "looks for a press after the place it was made at, also when its entries are opened again later",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    // What failed is asked again by itself only where the page has a window.
    vi.stubGlobal("window", new EventTarget())
    yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
    const { host } = yield* heldBack
    const registry = yield* danasPage(host)
    const snapshots = yield* Queue.unbounded<Snapshot<number>>()
    const cut = yield* Deferred.make<never, RpcClientError.RpcClientError>()
    const counter = CounterIds.predicted
    const asked = MutableRef.make<ReadonlyArray<number>>([])
    const recorded = MutableRef.make<ReadonlyArray<{ readonly commandId: string; readonly seq: number }>>([])
    const view = counting.predicted({
      watch: dual(2, (_api: CountingClient, _key: CounterId) => Stream.fromQueue(snapshots)),
      // The entries after the place asked for, as the server holds them then; the first time cut off before any.
      events: dual(3, (_api: CountingClient, _key: CounterId, after: number): Stream.Stream<Frame, unknown> => {
        MutableRef.update(asked, A.append(after))
        if (MutableRef.get(asked).length === 1) return Deferred.await(cut).pipe(Stream.fromEffect)
        const later = recorded.pipe(
          MutableRef.get,
          A.filter(({ seq }) => seq > after)
        )
        return Stream.concat(Stream.fromIterable(A.map(later, (envelope) => ({ envelope }))), Stream.never)
      }),
      fold: dual(4, (_key: CounterId, state: number | null, _event: unknown, _envelope: unknown) => state)
    })
    // Its answer names no commit: only the entry with its command id can settle it.
    const press = counting.command<number>()((_api, input) => Effect.succeed(input), {
      reactivityKeys: O.none(),
      shows: O.some(view.byHand({ key: () => counter, apply: dual(2, (_: number | null, input: number) => input) }))
    })
    const pending = view.pending(counter)
    registry.mount(view.shown(counter))
    registry.mount(pending)
    registry.mount(press)
    yield* settle
    // No state shown yet, so no place to begin at: nothing is asked for.
    expect(MutableRef.get(asked)).toEqual([])
    yield* Queue.offer(snapshots, { state: 0, cursor: 3_500, position: null })
    yield* settle
    expect(MutableRef.get(asked)).toEqual([3_500])
    registry.set(press, 1)
    yield* settle
    const [commandId] = registry.get(pending)
    assertDefined(commandId)
    // Recorded, and followed by more than the page has seen: the snapshot moves past it while its entries are cut off.
    MutableRef.set(recorded, [{ commandId, seq: 3_501 }])
    yield* Queue.offer(snapshots, { state: 9, cursor: 3_510, position: null })
    yield* settle
    expect(registry.get(pending)).toEqual([commandId])
    yield* Deferred.fail(cut, lostConnection)
    yield* settle
    yield* TestClock.adjust("31 seconds")
    yield* settle
    expect(MutableRef.get(asked)).toEqual([3_500, 3_500])
    expect(registry.get(pending)).toEqual([])
  }, Effect.scoped)
)

describe.each([false, true])("interrupting a prediction with registry disposal set to %s", (close) => {
  it.effect(
    "finalizes the send with an interrupt and writes only to a live registry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { host } = yield* heldBack
      const registry = yield* danasPage(host)
      const finished = yield* Deferred.make<Exit.Exit<unknown, unknown>>()
      const counter = CounterIds.predicted
      const view = counting.predicted({
        watch: dual(2, (_api: CountingClient, _key: CounterId) =>
          Stream.succeed<Snapshot<number>>({ state: 0, cursor: 0, position: null })
        ),
        events: dual(3, (_api: CountingClient, _key: CounterId, _after: number): Stream.Stream<Frame> => Stream.never),
        fold: dual(4, (_key: CounterId, state: number | null, _event: unknown, _envelope: unknown) => state)
      })
      const press = counting.command<number>()(
        () =>
          Effect.withFiber((fiber) => {
            fiber.addObserver((exit) => Deferred.doneUnsafe(finished, Effect.succeed(exit)))
            return Effect.never
          }),
        {
          reactivityKeys: O.none(),
          shows: O.some(view.byHand({ key: () => counter, apply: dual(2, (_: number | null, input: number) => input) }))
        }
      )
      const pending = view.pending(counter)
      registry.mount(view.shown(counter))
      registry.mount(pending)
      const unmount = registry.mount(press)
      yield* settle
      registry.set(press, 1)
      yield* settle
      expect(registry.get(pending)).toHaveLength(1)

      const update = vi.spyOn(registry, "update")
      if (close) registry.dispose()
      else unmount()
      const exit = yield* Deferred.await(finished)
      expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
      if (close) expect(update).not.toHaveBeenCalled()
      else expect(registry.get(pending)).toEqual([])
    })
  )
})

it.effect(
  "starts the counter and view at zero and requires a total when decoding",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    expect(Counter.definition.initial.total).toBe(0)
    expect(CounterTotal.definition.initial).toEqual({ total: 0 })
    const decoding = new TestSchema.Asserts(Counter.definition.state).decoding()
    yield* decoding.succeedEffect({ total: 0 })
    const omitted = yield* Effect.exit(decoding.decodeUnknownEffect({}))
    expect(Exit.isFailure(omitted) && omitted.cause.pipe(Cause.findErrorOption, O.isSome)).toBe(true)
  })
)

it("covers a commit only at or above its version on the same stream", () => {
  const commit = Commit.make({ stream: "Counter/c-1", version: 4 })
  expect(Commit.coveredBy(commit, { stream: "Counter/c-2", seq: 5 })).toBe(false)
  expect(Commit.coveredBy(commit, { stream: "Counter/c-1", seq: 3 })).toBe(false)
  expect(Commit.coveredBy(commit, { stream: "Counter/c-1", seq: 4 })).toBe(true)
  expect(Commit.coveredBy(commit, { stream: "Counter/c-1", seq: 5 })).toBe(true)
})
