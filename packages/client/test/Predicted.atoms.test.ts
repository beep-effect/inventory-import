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
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { provideApi } from "@inventory/client/Api"
import { provideMember } from "@inventory/client/MemberAtoms"
import type { Snapshot } from "@inventory/client/Model"
import { makeModelAtoms } from "@inventory/client/Model"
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

/** A bump's or a take's input: the counter and by how much. */
interface ByInput {
  readonly counterId: CounterId
  readonly by: number
}

const counting = makeModelAtoms(CountingApi.Client, { liveClient: () => CountingApi.layerClientInProcess })

/** The counter's total as a screen shows it, with each press still on its way on top. */
const totals = counting.predicted({
  watch: (api, counter: CounterId) => api.CounterTotal.watch(counter),
  events: (api, counter: CounterId) => api.CounterTotal.events(counter),
  fold: (counter, state, event: Bumped, envelope: Aggregate.Envelope) =>
    CounterTotal.evolve(state, { name: "Counter", event, source: Counter.ref(counter), envelope })
})

/** The counter as the aggregate holds it, from what the screen shows: one nothing was added to yet starts at 0. */
const counterOf = (state: typeof Counter.definition.initial | null) =>
  O.match(O.fromNullOr(state), { onNone: () => Counter.definition.initial, onSome: (held) => held })

/** A moment on the way to the server: the press's fiber yields, so the answer never comes within the press. */
const onTheWay = Effect.yieldNow

/** A bump, sent after a moment on the way, as over a network. */
const bump = counting.command<ByInput>()((api, input, sent) => Effect.andThen(onTheWay, api.Bump(input, sent)), {
  reactivityKeys: O.none(),
  shows: O.some(
    totals.predicted({
      key: (input: ByInput) => input.counterId,
      predict: (state, input, at) => Counter.predict(counterOf(state), Bump.make(input), at)
    })
  )
})

/** A take, sent the same way. */
const take = counting.command<ByInput>()((api, input, sent) => Effect.andThen(onTheWay, api.Take(input, sent)), {
  reactivityKeys: O.none(),
  shows: O.some(
    totals.predicted({
      key: (input: ByInput) => input.counterId,
      predict: (state, input, at) => Counter.predict(counterOf(state), Take.make(input), at)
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
  AtomRegistry.make({
    initialValues: [
      provideApi(
        Layer.mergeAll(
          CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
          Layer.succeedContext(host)
        )
      ),
      provideMember(danasSession)
    ]
  })

type CountingClient = Effect.Success<typeof CountingApi.clientInProcess>

/** What someone else sends straight to the model, past the page. */
const elsewhere: {
  <A, E>(send: (api: CountingClient) => Effect.Effect<A, E>): (host: Host) => Effect.Effect<A, E>
  <A, E>(host: Host, send: (api: CountingClient) => Effect.Effect<A, E>): Effect.Effect<A, E>
} = dual(2, <A, E>(host: Host, send: (api: CountingClient) => Effect.Effect<A, E>): Effect.Effect<A, E> =>
  Effect.flatMap(CountingApi.clientInProcess, send).pipe(Effect.provideContext(host), Effect.scoped)
)

/** What `look` finds, once it finds it: asked every 10 ms, for 5 s at most. */
const until = <A>(look: () => O.Option<A>): Effect.Effect<A, Cause.NoSuchElementError> =>
  Effect.suspend(() => Effect.fromOption(look())).pipe(
    Effect.retry({ schedule: Schedule.spaced("10 millis"), times: 500 })
  )

/** What a screen shows of a counter: its total, and how many presses are still on their way. */
interface Showing {
  readonly total: number
  readonly pending: number
}

/** What the screen shows of a counter now. */
const showing: {
  (counter: CounterId): (registry: AtomRegistry.AtomRegistry) => O.Option<Showing>
  (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<Showing>
} = dual(2, (registry: AtomRegistry.AtomRegistry, counter: CounterId): O.Option<Showing> => {
  const now = registry.get(totals.shown(counter))
  return O.map(AsyncResult.value(now), (snapshot: Snapshot<{ readonly total: number }>) => ({
    total: O.match(O.fromNullOr(snapshot.state), { onNone: () => 0, onSome: (state) => state.total }),
    pending: registry.get(totals.pending(counter)).length
  }))
})

/** The screen once it shows `expected` of its counter. */
const shows: {
  (
    expected: Showing & { readonly counter: CounterId }
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<Showing, Cause.NoSuchElementError>
  (
    registry: AtomRegistry.AtomRegistry,
    expected: Showing & { readonly counter: CounterId }
  ): Effect.Effect<Showing, Cause.NoSuchElementError>
} = dual(2, (registry: AtomRegistry.AtomRegistry, expected: Showing & { readonly counter: CounterId }) =>
  until(() =>
    O.filter(
      showing(registry, expected.counter),
      (now) => now.total === expected.total && now.pending === expected.pending
    )
  )
)

/** What a command came to: its answer, or its failure. */
interface Outcome<A> {
  readonly answered: O.Option<A>
  readonly refused: O.Option<unknown>
}

/** The command's outcome once it has one. */
const outcome: {
  <A, E>(
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<Outcome<A>, Cause.NoSuchElementError>
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    command: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<Outcome<A>, Cause.NoSuchElementError>
} = dual(2, <A, E>(registry: AtomRegistry.AtomRegistry, command: Atom.Atom<AsyncResult.AsyncResult<A, E>>) =>
  until((): O.Option<Outcome<A>> => {
    const now = registry.get(command)
    if (now.waiting) return O.none()
    if (AsyncResult.isSuccess(now)) return O.some({ answered: O.some(now.value), refused: O.none<unknown>() })
    if (AsyncResult.isFailure(now)) return O.some({ answered: O.none<A>(), refused: Cause.findErrorOption(now.cause) })
    return O.none()
  })
)

describe("a model command's predicted change", () => {
  it.live("reads as pending at once, and settles only when the view delivers the entry carrying its command id", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { control, host } = yield* heldBack
        const registry = danasPage(host)
        const counter = CounterIds.predicted
        registry.mount(bump)
        registry.mount(totals.shown(counter))
        registry.mount(totals.pending(counter))
        yield* shows(registry, { counter, total: 0, pending: 0 })
        registry.set(bump, { counterId: counter, by: 4 })
        // At once, before any answer: the model's own prediction.
        expect(showing(registry, counter)).toEqual(O.some({ total: 4, pending: 1 }))
        const [pressed] = registry.get(totals.pending(counter))
        const answer = yield* outcome(registry, bump)
        expect(O.isSome(answer.answered)).toBe(true)
        // Answered, but the view has not delivered its entry (nothing is delivered until the test drains): still shown.
        expect(showing(registry, counter)).toEqual(O.some({ total: 4, pending: 1 }))
        yield* control.drain
        yield* shows(registry, { counter, total: 4, pending: 0 })
        // The entry that settled it carries the press's command id.
        const entries = yield* elsewhere(host, (api) => api.CounterTotal.list(counter, { atLeast: [] }))
        expect(A.map(entries.entries, (entry) => entry.envelope.commandId)).toEqual([pressed])
      })
    )
  )

  it.live("taken with nothing recorded, leaves once the view has applied the stream's version it answered with", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { control, host } = yield* heldBack
        const registry = danasPage(host)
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
        expect(showing(registry, counter)).toEqual(O.some({ total: 2, pending: 1 }))
        const answer = yield* outcome(registry, bump)
        expect(O.map(answer.answered, (receipt) => receipt.version)).toEqual(O.some(1))
        // The view already applied version 1 of the counter's stream: settled, with nothing drained.
        yield* shows(registry, { counter, total: 2, pending: 0 })
      })
    )
  )

  it.live("refused, leaves at once, while another press still on its way keeps showing", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { control, host } = yield* heldBack
        const registry = danasPage(host)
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
        expect(showing(registry, counter)).toEqual(O.some({ total: 2, pending: 2 }))
        const refused = yield* outcome(registry, take)
        expect(O.exists(refused.refused, S.is(BelowZero))).toBe(true)
        // At once: the refused one is off, the bump still on its way still shows.
        expect([showing(registry, counter), registry.get(totals.pending(counter))]).toEqual([
          O.some({ total: 7, pending: 1 }),
          [stillOnItsWay]
        ])
        yield* control.drain
        yield* shows(registry, { counter, total: 1, pending: 0 })
      })
    )
  )

  it.live("refused by the prediction, shows nothing and is still sent: the server decides", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { control, host } = yield* heldBack
        const registry = danasPage(host)
        const counter = CounterIds.predictedRefused
        registry.mount(take)
        registry.mount(totals.shown(counter))
        registry.mount(totals.pending(counter))
        yield* shows(registry, { counter, total: 0, pending: 0 })
        // Someone else adds ten; Dana's screen still shows nothing in the counter.
        yield* elsewhere(host, (api) => api.Bump({ counterId: counter, by: 10 }))
        registry.set(take, { counterId: counter, by: 3 })
        // The prediction, on the 0 the screen shows, refuses: nothing is shown.
        expect(showing(registry, counter)).toEqual(O.some({ total: 0, pending: 0 }))
        const taken = yield* outcome(registry, take)
        expect(O.map(taken.answered, (receipt) => receipt.version)).toEqual(O.some(2))
        yield* control.drain
        yield* shows(registry, { counter, total: 7, pending: 0 })
      })
    )
  )
})
