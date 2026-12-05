/**
 * A model read after a write, through the kit's atoms, on a small model hosted in memory whose projection is held
 * behind the command until the test lets it catch up (`InMemory.make({ manual: true })`). The rules that would hurt if
 * wrong: the read under the keys a command names waits for that command's receipt, so its answer holds the write the
 * first time it answers; a read that does not pass the receipt, or a query with nothing to wait for, answers what the
 * store held before; each read drops a receipt once it answered with it, while another read under the key that has
 * not asked still owes it; a read under other keys owes nothing; and another member's page, or the same page once
 * somebody else is signed in, holds no receipt of this one's. Said plainly: tests of each rule, not a proof.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"
import * as TestSchema from "effect/testing/TestSchema"

import * as InMemory from "@alchemy.run/domain/InMemory"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { onTestFinished, vi } from "vitest"

import { serverAnswered } from "@inventory/client/Connection.browser"
import { provideMember } from "@inventory/client/Member.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"
import { Commit } from "@inventory/client/Receipt.schema"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { CounterIds, CounterRowValue, CountingApi, countingOn, judging, signing } from "./Counting.fixture"
import { registryOnTestClock, settle } from "./TestWorld.fixture"

it("generates valid counter rows for the projection", () => {
  new TestSchema.Asserts(CounterRowValue).arbitrary().verifyGeneration()
})

type BumpInput = Parameters<Effect.Success<typeof CountingApi.clientInProcess>["Bump"]>[0]

const counting = makeModelAtoms(CountingApi.Client, { liveClient: () => CountingApi.layerClientInProcess })

/** The keys a bump names: what the counter rows show. */
const counterRows = ["counter rows"]

const bump = counting.command<BumpInput>()((api, input, sent) => api.Bump(input, sent), {
  reactivityKeys: O.some(counterRows),
  shows: O.none()
})

const counter = CounterIds.behind

/** The counter's row, waiting for every bump it owes. */
const row = counting.queried((api, _get, atLeast) => api.CounterRow({ counterId: counter }, { atLeast }), {
  reactivityKeys: counterRows,
  keep: "Unwatched"
})
/** The same row read by a second screen, which has not asked yet. */
const rowElsewhere = counting.queried((api, _get, atLeast) => api.CounterRow({ counterId: counter }, { atLeast }), {
  reactivityKeys: counterRows,
  keep: "Unwatched"
})
/** The row read without the receipts it owes. */
const rowAtOnce = counting.queried((api) => api.CounterRow({ counterId: counter }, { atLeast: [] }), {
  reactivityKeys: counterRows,
  keep: "Unwatched"
})
/** The row read from a query that waits for nothing, given the receipts all the same. */
const rowUnwaited = counting.queried(
  (api, _get, atLeast) => api.CounterRowUnwaited({ counterId: counter }, { atLeast }),
  { reactivityKeys: counterRows, keep: "Unwatched" }
)
const memberOf = (id: string) =>
  O.some(
    Member.make({
      id: MemberId.make(id),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make("org_prairie"),
      organizationName: DisplayName.make("org_prairie")
    })
  )

/** A read's answer once it is no longer waiting. */
const answer: {
  <A, E>(read: Atom.Atom<AsyncResult.AsyncResult<A, E>>): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<A, E>
  <A, E>(registry: AtomRegistry.AtomRegistry, read: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Effect.Effect<A, E>
} = dual(2, <A, E>(registry: AtomRegistry.AtomRegistry, read: Atom.Atom<AsyncResult.AsyncResult<A, E>>) =>
  settle.pipe(Effect.andThen(AtomRegistry.getResult(registry, read, { suspendOnWaiting: true })))
)

describe("a model read after a write", () => {
  it.effect("waits for the write by its receipt, and drops the receipt from that read alone once it answered", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const memory = InMemory.make({ manual: true })
        const host = yield* Layer.build(
          Layer.mergeAll(countingOn(memory.layer), judging(O.none()).layer, signing(true))
        )
        const api = Layer.mergeAll(
          CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
          Layer.succeedContext(host)
        )
        const signedIn = Atom.make(memberOf("mem_dana"))
        const dana = yield* registryOnTestClock({ api, initialValues: [provideMember(signedIn)], idleTTL: O.none() })
        const samSession = Atom.make(memberOf("mem_sam"))
        const sam = yield* registryOnTestClock({ api, initialValues: [provideMember(samSession)], idleTTL: O.none() })
        const received: Array<ReadonlyArray<Commit>> = []
        const somethingElse = counting.queried(
          (client, _get, atLeast) =>
            Effect.suspend(() => {
              received.push(atLeast)
              return client.CounterRow({ counterId: counter }, { atLeast })
            }),
          { reactivityKeys: ["something else"], keep: "Unwatched" }
        )
        dana.mount(bump)
        // The first bump, and the store has caught up with it.
        dana.set(bump, { counterId: counter, by: 1 })
        const first = yield* answer(dana, bump)
        yield* memory.control.drain
        dana.mount(row)
        dana.mount(rowAtOnce)
        dana.mount(rowUnwaited)
        const before = yield* Effect.all([answer(dana, row), answer(dana, rowAtOnce), answer(dana, rowUnwaited)], {
          concurrency: 1
        })
        expect(before).toEqual([1, 1, 1])
        // The second bump, and the store is held one event behind it.
        dana.set(bump, { counterId: counter, by: 2 })
        const second = yield* answer(dana, bump)
        expect(second).not.toEqual(first)
        // Asked again under the bump's keys: without the receipt, or from a query that waits for nothing, the old row.
        const stale = yield* Effect.all([answer(dana, rowAtOnce), answer(dana, rowUnwaited)], {
          concurrency: 1
        })
        expect(stale).toEqual([1, 1])
        dana.mount(somethingElse)
        const unrelated = yield* answer(dana, somethingElse)
        expect([unrelated, received]).toEqual([1, [[]]])
        // With it: waiting until the store holds the write, then the new row, the first time it answers.
        expect(dana.get(row).waiting).toBe(true)
        yield* memory.control.drain
        yield* TestClock.adjust("100 millis")
        const after = yield* answer(dana, row)
        expect(after).toBe(3)
        yield* settle
        // Gone from the read that answered with it; still owed by the read that has not asked; never owed by a read
        // under other keys; and none on another member's page.
        expect(row.receiptsOf(dana)).toEqual([])
        expect([
          rowElsewhere.receiptsOf(dana),
          somethingElse.receiptsOf(dana),
          row.receiptsOf(sam),
          rowElsewhere.receiptsOf(sam)
        ]).toEqual([[...first.commits, ...second.commits], [], [], []])
        // The same page signed in as somebody else: what was owed for Dana is not theirs.
        dana.set(signedIn, memberOf("mem_lee"))
        expect(rowElsewhere.receiptsOf(dana)).toEqual([])
      })
    )
  )
})

it.effect(
  "retries a timed-out query with the same receipt, scoped by both record key name and id",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    vi.stubGlobal("window", new EventTarget())
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const memory = InMemory.make({ manual: true })
    const host = yield* Layer.build(Layer.mergeAll(countingOn(memory.layer), judging(O.none()).layer, signing(true)))
    const api = Layer.mergeAll(
      CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
      Layer.succeedContext(host)
    )
    const signedIn = Atom.make(memberOf("mem_dana"))
    const registry = yield* registryOnTestClock({
      api,
      initialValues: [provideMember(signedIn)],
      idleTTL: O.none()
    })
    const recordBump = counting.command<BumpInput>()((client, input, sent) => client.Bump(input, sent), {
      reactivityKeys: O.some({ counters: [counter] }),
      shows: O.none()
    })
    registry.mount(recordBump)
    registry.set(recordBump, { counterId: counter, by: 1 })
    const sent = yield* answer(registry, recordBump)
    const received: Array<ReadonlyArray<Commit>> = []
    const timeout = ConsistencyTimeout.make({
      view: "CounterRows",
      key: counter,
      stream: sent.stream,
      version: sent.version
    })
    const matching = counting.queried(
      (client, _get, atLeast) =>
        Effect.suspend(() => {
          received.push(atLeast)
          return received.length === 1 ? Effect.fail(timeout) : client.CounterRow({ counterId: counter }, { atLeast })
        }),
      { reactivityKeys: { counters: [counter] }, keep: "Page" }
    )
    const unrelated = counting.queried(
      (client, _get, atLeast) => client.CounterRow({ counterId: counter }, { atLeast }),
      {
        reactivityKeys: { imports: [counter] },
        keep: "Unwatched"
      }
    )
    const exactReceived: Array<ReadonlyArray<Commit>> = []
    const exact = counting.queried(
      (client, _get, atLeast) => {
        exactReceived.push(atLeast)
        return client.CounterRow({ counterId: counter }, { atLeast })
      },
      { reactivityKeys: ["counters:c-behind"], keep: "Page" }
    )
    const otherId = counting.queried(
      (client, _get, atLeast) => client.CounterRow({ counterId: counter }, { atLeast }),
      { reactivityKeys: ["counters:c-other"], keep: "Page" }
    )
    registry.mount(matching.back)
    registry.mount(unrelated)
    registry.mount(exact)
    registry.mount(otherId)
    const otherTotal = yield* answer(registry, otherId)
    expect(otherTotal).toBe(0)
    expect(otherId.receiptsOf(registry)).toEqual([])
    expect(exactReceived).toEqual([sent.commits])
    expect(registry.get(exact).waiting).toBe(true)
    expect(AsyncResult.value(registry.get(exact))).toEqual(O.none())
    const stale = yield* answer(registry, unrelated)
    expect(stale).toBe(0)
    expect(unrelated.receiptsOf(registry)).toEqual([])
    expect(AsyncResult.isFailure(registry.get(matching))).toBe(true)
    expect(received).toEqual([sent.commits])
    expect(matching.receiptsOf(registry)).toEqual(sent.commits)
    yield* memory.control.drain
    serverAnswered(200)
    yield* settle
    yield* TestClock.adjust("100 millis")
    const fresh = yield* answer(registry, matching)
    expect(fresh).toBe(1)
    const exactTotal = yield* answer(registry, exact)
    expect(exactTotal).toBe(1)
    yield* settle
    expect(exact.receiptsOf(registry)).toEqual([])
    expect(received).toEqual([sent.commits, sent.commits])
    expect(matching.receiptsOf(registry)).toEqual([])
  })
)

it.effect(
  "drops expired receipts and prunes their acknowledgments while keeping current ones",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const host = yield* Layer.build(
      Layer.mergeAll(countingOn(InMemory.make().layer), judging(O.none()).layer, signing(true))
    )
    const api = CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host)))
    const registry = yield* registryOnTestClock({
      api,
      initialValues: [memberOf("mem_receipts").pipe(Atom.make, provideMember)],
      idleTTL: O.none()
    })
    const received: Array<ReadonlyArray<Commit>> = []
    const queried = counting.queried(
      (client, _get, atLeast) => {
        received.push(atLeast)
        return client.CounterRow({ counterId: counter }, { atLeast })
      },
      { reactivityKeys: counterRows, keep: "Unwatched" }
    )
    const acknowledgmentSizes = () =>
      A.flatMap(A.fromIterable(registry.getNodes().values()), (node) =>
        node.valueOption().pipe(O.filter(HashSet.isHashSet), O.map(HashSet.size), O.toArray)
      )
    registry.mount(bump)
    registry.mount(row)
    yield* answer(registry, row)
    registry.set(bump, { counterId: counter, by: 1 })
    const first = yield* answer(registry, bump)
    yield* answer(registry, row)
    yield* settle
    expect(acknowledgmentSizes()).toEqual([1])
    expect(received).toEqual([])

    yield* TestClock.adjust("299999 millis")
    expect(queried.receiptsOf(registry)).toEqual(first.commits)
    yield* TestClock.adjust("1 millis")
    registry.set(bump, { counterId: counter, by: 1 })
    const second = yield* answer(registry, bump)
    yield* answer(registry, row)
    yield* settle
    expect(row.receiptsOf(registry)).toEqual([])

    registry.mount(queried)
    const current = yield* answer(registry, queried)
    expect(current).toBe(2)
    expect(received).toEqual([second.commits])
    expect(acknowledgmentSizes()).toEqual([1, 1])

    registry.set(bump, { counterId: counter, by: 1 })
    yield* answer(registry, bump)
    yield* answer(registry, row)
    yield* answer(registry, queried)
    yield* settle
    expect(acknowledgmentSizes()).toEqual([2, 2])
    expect(row.receiptsOf(registry)).toEqual([])
    expect(queried.receiptsOf(registry)).toEqual([])
  })
)

describe("a write that answers after the person switched", () => {
  it.effect(
    "keeps its receipt for nobody: the read of whoever is signed in now owes it nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const memory = InMemory.make({ manual: true })
      const host = yield* Layer.build(Layer.mergeAll(countingOn(memory.layer), judging(O.none()).layer, signing(true)))
      const api = Layer.mergeAll(
        CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
        Layer.succeedContext(host)
      )
      const signedIn = Atom.make(memberOf("mem_dana"))
      const page = yield* registryOnTestClock({ api, initialValues: [provideMember(signedIn)], idleTTL: O.none() })
      // The bump is written at once; its answer reaches the page only when the test lets it.
      const answerHeld = yield* Deferred.make<void>()
      const heldBump = counting.command<BumpInput>()(
        (client, input, sent) => client.Bump(input, sent).pipe(Effect.tap(() => Deferred.await(answerHeld))),
        { reactivityKeys: O.some(counterRows), shows: O.none() }
      )
      page.mount(heldBump)
      page.mount(rowElsewhere)
      page.set(heldBump, { counterId: counter, by: 1 })
      yield* settle
      // Dana switches before the answer arrives; then it arrives.
      page.set(signedIn, memberOf("mem_lee"))
      yield* settle
      yield* Deferred.succeed(answerHeld, undefined)
      yield* answer(page, heldBump)
      expect(rowElsewhere.receiptsOf(page)).toEqual([])
    }, Effect.scoped)
  )
})
