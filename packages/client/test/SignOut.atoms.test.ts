/**
 * Reads belong to one member and organization (Benjamin: "Keyed reads, and drop them on sign-out"). A sign-out lets go
 * of every read held, at once: none is left in the held map nor in the registry, and the next person to sign in on the
 * tab starts from the skeleton and never sees the first one's rows. A switch of organization keeps the person's reads
 * for the organization they left, so switching back shows its rows at once.
 *
 * On the test's clock (`./TestWorld.fixture`): the server's answer and the hold of a read nobody looks at move only with
 * `TestClock.adjust`. Each test also crosses a time a library reads from the wall clock: the registry's idle sweep
 * (`setTimeout` and `Date.now()` in `effect/reactivity/AtomRegistry.ts`), which is what lets a read go once nothing
 * holds it. That clock is faked with vi for the test's own run (`libraryClockFaked`) and moved by hand where it says so.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type { Scope } from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as TestClock from "effect/testing/TestClock"

import { forgetReads, heldReadMembers, makeApiAtoms } from "@inventory/client/Api.runtime"
import { provideMember } from "@inventory/client/Member.runtime"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member, MemberKey } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { answersAfter, libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/SignOut.atoms.test/RowServer"
) {}

/** Moves the test's clock by `by`, then lets what the answers woke run (`later`'s writes). */
const pass = (by: Duration.Input): Effect.Effect<void> => Effect.andThen(TestClock.adjust(by), settle)

const someone: {
  (organization: string): (id: string) => O.Option<Member>
  (id: string, organization: string): O.Option<Member>
} = dual(2, (id: string, organization: string): O.Option<Member> =>
  O.some(
    Member.make({
      id: MemberId.make(id),
      name: DisplayName.make(id),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )
)

const world = Effect.gen(function* () {
  // The library's wall clock, for the idle sweep, faked before the registry sets any timer.
  yield* libraryClockFaked
  const signedIn = Atom.make(someone("mem_dana", "org_prairie"))
  // Who the server's session says is asking, as the cookie tells it; set when someone signs in.
  let session = "mem_dana in org_prairie"
  // The rows of whoever asks, 20 ms of the test's clock after the request reached it, as a server answers.
  const layer = Layer.sync(RowServer, () => {
    const rows: RowServerShape["rows"] = answersAfter("20 millis")(Effect.sync(() => `rows of ${session}`))
    return RowServer.of({ rows })
  })
  const rows = makeApiAtoms(RowServer).query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
  const registry = yield* registryOnTestClock({
    api: layer,
    initialValues: [provideMember(signedIn)],
    idleTTL: O.some(50)
  })
  const seen = () => registry.get(rows).pipe(AsyncResult.value, assertedValue)
  // Every answer the registry still holds, anywhere.
  const heldValues = () =>
    A.flatMap(A.fromIterable(registry.getNodes().values()), (node) =>
      O.match(node.valueOption(), {
        onNone: (): ReadonlyArray<string> => [],
        onSome: (value) =>
          AsyncResult.isAsyncResult(value) ? value.pipe(AsyncResult.value, O.toArray, A.map(String)) : []
      })
    )
  const signIn = (who: O.Option<Member>) => {
    session = O.match(who, { onNone: () => "nobody", onSome: (one) => `${one.id} in ${one.organizationId}` })
    registry.set(signedIn, who)
  }
  return { registry, rows, seen, heldValues, signIn }
})

describe("signing out", () => {
  it.effect(
    "lets go of every read held, and the next person starts from the skeleton",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      const t = yield* world
      const leave = t.registry.mount(t.rows)
      yield* pass("20 millis")
      expect(t.seen()).toBe("rows of mem_dana in org_prairie")

      // Dana leaves the screen: her rows are kept for her. Past the registry's idle sweep (50 ms, library's clock), so
      // what keeps them is the read's own hold, not a node the registry has not swept yet.
      leave()
      yield* libraryTimePasses("150 millis")
      expect(heldReadMembers()).toContainEqual(O.some(MemberKey.make("mem_dana/org_prairie")))
      expect(t.heldValues()).toContain("rows of mem_dana in org_prairie")

      // She signs out: nothing of hers is held any more, in the held map or the registry. Past the idle sweep again
      // (library's clock), which drops what nothing holds.
      t.signIn(O.none())
      forgetReads()
      yield* libraryTimePasses("150 millis")
      expect(heldReadMembers()).toEqual([])
      expect(t.heldValues()).not.toContain("rows of mem_dana in org_prairie")

      // Marcus signs in on the same tab: the skeleton, then his rows, never hers.
      t.signIn(someone("mem_marcus", "org_prairie"))
      t.registry.mount(t.rows)
      const seen = yield* Effect.forEach(
        A.range(1, 10),
        () =>
          Effect.gen(function* () {
            const value = AsyncResult.value(t.registry.get(t.rows))
            yield* pass("10 millis")
            return value
          }),
        { concurrency: 1 }
      )
      const first = seen[0]
      assertDefined(first)
      assertNone(first)
      expect(seen).not.toContainEqual(O.some("rows of mem_dana in org_prairie"))
      expect(t.seen()).toBe("rows of mem_marcus in org_prairie")
    })
  )

  it.effect(
    "a switch of organization keeps the rows of the one left, shown at once on the way back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      const t = yield* world
      t.registry.mount(t.rows)
      yield* pass("20 millis")
      expect(t.seen()).toBe("rows of mem_dana in org_prairie")
      t.signIn(someone("mem_dana_northline", "org_northline"))
      yield* pass("20 millis")
      expect(t.seen()).toBe("rows of mem_dana_northline in org_northline")
      // Past the registry's idle sweep (50 ms, library's clock): what shows her prairie rows on the way back is the
      // read's own hold, not a node the registry has not swept yet.
      yield* libraryTimePasses("100 millis")
      t.signIn(someone("mem_dana", "org_prairie"))
      // At once: the rows she had there, while they are asked again.
      expect(t.seen()).toBe("rows of mem_dana in org_prairie")
    })
  )
})
