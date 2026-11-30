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
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { provideApi } from "@inventory/client/Api"
import { provideMember } from "@inventory/client/MemberAtoms"
import { makeModelAtoms } from "@inventory/client/Model"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import type { CounterId } from "./Counting.fixture"
import { CounterIds, CountingApi, countingOn, judging, signing } from "./Counting.fixture"

/** A bump's input: the counter and by how much. */
interface BumpInput {
  readonly counterId: CounterId
  readonly by: number
}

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
  keep: "unwatched"
})
/** The same row read by a second screen, which has not asked yet. */
const rowElsewhere = counting.queried((api, _get, atLeast) => api.CounterRow({ counterId: counter }, { atLeast }), {
  reactivityKeys: counterRows,
  keep: "unwatched"
})
/** The row read without the receipts it owes. */
const rowAtOnce = counting.queried((api) => api.CounterRow({ counterId: counter }, { atLeast: [] }), {
  reactivityKeys: counterRows,
  keep: "unwatched"
})
/** The row read from a query that waits for nothing, given the receipts all the same. */
const rowUnwaited = counting.queried(
  (api, _get, atLeast) => api.CounterRowUnwaited({ counterId: counter }, { atLeast }),
  { reactivityKeys: counterRows, keep: "unwatched" }
)
/** A read under keys no bump names. */
const somethingElse = counting.queried((api) => api.CounterRow({ counterId: counter }, { atLeast: [] }), {
  reactivityKeys: ["something else"],
  keep: "unwatched"
})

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

/** What `look` finds, once it finds it: asked every 10 ms, for 5 s at most. */
const until = <A>(look: () => O.Option<A>): Effect.Effect<A, Cause.NoSuchElementError> =>
  Effect.suspend(() => Effect.fromOption(look())).pipe(
    Effect.retry({ schedule: Schedule.spaced("10 millis"), times: 500 })
  )

/** A read's answer once it has one and is not being asked. */
const answer: {
  <A, E>(
    read: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<A, Cause.NoSuchElementError>
  <A, E>(
    registry: AtomRegistry.AtomRegistry,
    read: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  ): Effect.Effect<A, Cause.NoSuchElementError>
} = dual(2, <A, E>(registry: AtomRegistry.AtomRegistry, read: Atom.Atom<AsyncResult.AsyncResult<A, E>>) =>
  until(() => {
    const now = registry.get(read)
    return now.waiting ? O.none() : AsyncResult.value(now)
  })
)

describe("a model read after a write", () => {
  it.live("waits for the write by its receipt, and drops the receipt from that read alone once it answered", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const memory = InMemory.make({ manual: true })
        const host = yield* Layer.build(
          Layer.mergeAll(countingOn(memory.layer), judging(O.none()).layer, signing(true))
        )
        const pageOf = (who: ReturnType<typeof memberOf>) => {
          const signedIn = Atom.make(who)
          const registry = AtomRegistry.make({
            initialValues: [
              provideApi(
                Layer.mergeAll(
                  CountingApi.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(host))),
                  Layer.succeedContext(host)
                )
              ),
              provideMember(signedIn)
            ]
          })
          return { registry, signedIn }
        }
        const danas = pageOf(memberOf("mem_dana"))
        const dana = danas.registry
        const sam = pageOf(memberOf("mem_sam")).registry
        dana.mount(bump)
        // The first bump, and the store has caught up with it.
        dana.set(bump, { counterId: counter, by: 1 })
        const first = yield* until(() => AsyncResult.value(dana.get(bump)))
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
        const second = yield* until(() => O.filter(AsyncResult.value(dana.get(bump)), (now) => now !== first))
        // Asked again under the bump's keys: without the receipt, or from a query that waits for nothing, the old row.
        const stale = yield* Effect.all([answer(dana, rowAtOnce), answer(dana, rowUnwaited)], {
          concurrency: 1
        })
        expect(stale).toEqual([1, 1])
        // With it: waiting until the store holds the write, then the new row, the first time it answers.
        expect(dana.get(row).waiting).toBe(true)
        yield* memory.control.drain
        const after = yield* answer(dana, row)
        expect(after).toBe(3)
        // Gone from the read that answered with it; still owed by the read that has not asked; never owed by a read
        // under other keys; and none on another member's page.
        yield* until(() => O.liftPredicate(row.receiptsOf(dana), A.isReadonlyArrayEmpty))
        expect([
          rowElsewhere.receiptsOf(dana),
          somethingElse.receiptsOf(dana),
          row.receiptsOf(sam),
          rowElsewhere.receiptsOf(sam)
        ]).toEqual([[...first.commits, ...second.commits], [], [], []])
        // The same page signed in as somebody else: what was owed for Dana is not theirs.
        dana.set(danas.signedIn, memberOf("mem_lee"))
        expect(rowElsewhere.receiptsOf(dana)).toEqual([])
      })
    )
  )
})
