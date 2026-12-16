/**
 * What `MemberRows` writes on the memory twin, one write at a time: a write handed twice is made once, even after a later
 * write changed the row, a founding writes no line, a join of a member whose row is stored unlinked or under the same
 * account adopts the row with no new line, a change of role names the member and the roles the event names, a removal
 * keeps the row unlinked and dated, and a change for a member with no row, or an add whose stored row is linked to
 * another account or was removed, stops the write. The same cases run on D1 in the host's
 * MemberRows.slow.test.ts.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import {
  MemberAt,
  MemberRowsMemory,
  MemberRowsState,
  StoredMember,
  memberRowsMemory,
  writeOnce
} from "@inventory/access-domain/People/MemberRowStore.memory"
import { MemberRowStore } from "@inventory/access-domain/People/MemberRowStore.port"
import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
import { MemberRowsMark } from "@inventory/access-domain/People/values/MemberRowsMark.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"

const organizationId = OrganizationId.make("prairie")
const ana = MemberId.make("ana")
const cy = MemberId.make("cy")
const at = DateTime.makeUnsafe("2026-12-16T09:00:00Z")
const place = (seq: number) => WritePlace.make({ stream: "Organization/prairie", seq })

const founded = MemberRowWrite.cases.Founded.make({
  place: place(1),
  at,
  organizationId,
  name: "Prairie Supply",
  founder: ana,
  account: UserId.make("usr_ana")
})
const joined = MemberRowWrite.cases.Joined.make({
  place: place(2),
  at,
  organizationId,
  memberId: cy,
  account: UserId.make("usr_cy"),
  role: "editor",
  by: ana
})
const removed = MemberRowWrite.cases.Removed.make({
  place: place(3),
  at,
  organizationId,
  memberId: cy,
  role: "editor",
  by: ana
})

const roleChanged = ({ seq, from, to }: { readonly seq: number; readonly from: Role; readonly to: Role }) =>
  MemberRowWrite.cases.RoleChanged.make({ place: place(seq), at, organizationId, memberId: cy, from, to, by: ana })

/** No rows, no lines, no marks. */
const empty = MemberRowsState.make({})

/** The state after each write in turn, each made once, from `start`. */
const after = ({
  writes,
  start
}: {
  readonly writes: ReadonlyArray<MemberRowWrite>
  readonly start: MemberRowsState
}) =>
  Effect.reduce(
    writes,
    () => start,
    (state, write) => writeOnce({ state, write })
  )

const rowOf = ({ state, memberId }: { readonly state: MemberRowsState; readonly memberId: MemberId }) =>
  HashMap.get(state.members, MemberAt.make({ organizationId, memberId }))

/** A row the record never had, as a seeded person's is: stored before the model knew them, linked to `account`. */
const seededRow = (account: O.Option<UserId>) =>
  StoredMember.make({
    account,
    name: "Cy Seeded",
    role: "viewer",
    createdAt: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
    removedAt: O.none()
  })

/** Cy's row stored before the record names them, linked to `account`. */
const storedWith = (account: O.Option<UserId>) =>
  MemberRowsState.make({
    members: HashMap.make([MemberAt.make({ organizationId, memberId: cy }), seededRow(account)])
  })

/** Cy's stored row as the join adopts it: linked to their account, at the join's role, its seeded name kept. */
const adoptedByCy = (row: StoredMember): boolean =>
  O.contains(row.account, UserId.make("usr_cy")) &&
  O.isNone(row.removedAt) &&
  row.role === "editor" &&
  row.name === "Cy Seeded"

describe("MemberRows on the memory twin", () => {
  it.effect(
    "a founding writes the organization and its first admin, and no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded], start: empty })
      state.organizations.pipe(HashMap.has(organizationId), assertTrue)
      rowOf({ state, memberId: ana }).pipe(
        O.exists((row) => row.role === "admin"),
        assertTrue
      )
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
    })
  )

  it.effect(
    "a join handed twice writes one row and one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded, joined, joined], start: empty })
      expect(HashMap.size(state.members)).toBe(2)
      expect(A.map(state.lines, (line) => line.fact)).toEqual([
        ActivityFact.cases.PersonAdded.make({ name: "usr_cy", role: "editor" })
      ])
    })
  )

  it.effect(
    "a removal keeps the row, unlinked and dated, and writes its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded, joined, removed, removed], start: empty })
      rowOf({ state, memberId: cy }).pipe(
        O.exists((row) => O.isNone(row.account) && O.isSome(row.removedAt)),
        assertTrue
      )
      expect(A.map(state.lines, (line) => ActivityFact.guards.PersonRemoved(line.fact))).toEqual([false, true])
    })
  )

  it.effect(
    "a join handed again after the member's removal leaves the row removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded, joined, removed, joined], start: empty })
      rowOf({ state, memberId: cy }).pipe(
        O.exists((row) => O.isNone(row.account) && O.isSome(row.removedAt)),
        assertTrue
      )
      expect(A.map(state.lines, (line) => ActivityFact.guards.PersonAdded(line.fact))).toEqual([true, false])
    })
  )

  it.effect(
    "a change of role handed again after a later change leaves the later role and one line each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const first = roleChanged({ seq: 3, from: "editor", to: "viewer" })
      const back = roleChanged({ seq: 4, from: "viewer", to: "editor" })
      const state = yield* after({ writes: [founded, joined, first, back, first], start: empty })
      rowOf({ state, memberId: cy }).pipe(
        O.exists((row) => row.role === "editor"),
        assertTrue
      )
      expect(
        A.map(
          A.filter(state.lines, (line) => ActivityFact.guards.RoleChanged(line.fact)),
          (line) => line.fact
        )
      ).toEqual([
        ActivityFact.cases.RoleChanged.make({ name: "usr_cy", from: "editor", to: "viewer" }),
        ActivityFact.cases.RoleChanged.make({ name: "usr_cy", from: "viewer", to: "editor" })
      ])
    })
  )

  it.effect(
    "a join of a member whose row is stored under the same account adopts the row and writes no new line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded, joined], start: storedWith(O.some(UserId.make("usr_cy"))) })
      rowOf({ state, memberId: cy }).pipe(O.exists(adoptedByCy), assertTrue)
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
    })
  )

  it.effect(
    "a join of a member whose stored row links no account adopts the row and writes no new line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after({ writes: [founded, joined], start: storedWith(O.none()) })
      rowOf({ state, memberId: cy }).pipe(O.exists(adoptedByCy), assertTrue)
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
    })
  )

  it.effect(
    "a join of a member whose stored row was removed stops the write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const removedRow = StoredMember.make({
        account: O.none(),
        name: "Cy Seeded",
        role: "viewer",
        createdAt: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
        removedAt: O.some(DateTime.makeUnsafe("2026-12-01T00:00:00Z"))
      })
      const stored = MemberRowsState.make({
        members: HashMap.make([MemberAt.make({ organizationId, memberId: cy }), removedRow])
      })
      const exit = yield* Effect.exit(after({ writes: [founded, joined], start: stored }))
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
    })
  )

  it.effect(
    "a founding whose founder's stored row is linked to another account stops the write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const linked = MemberRowsState.make({
        members: HashMap.make([
          MemberAt.make({ organizationId, memberId: ana }),
          seededRow(O.some(UserId.make("usr_other")))
        ])
      })
      const exit = yield* Effect.exit(after({ writes: [founded], start: linked }))
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
    })
  )

  it.effect(
    "a change of role for a member with no row stops the write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const changed = MemberRowWrite.cases.RoleChanged.make({
        place: place(2),
        at,
        organizationId,
        memberId: cy,
        from: "editor",
        to: "viewer",
        by: ana
      })
      const exit = yield* Effect.exit(after({ writes: [founded, changed], start: empty }))
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
    })
  )
})

layer(memberRowsMemory)("MemberRows through the memory twin's store", (it) => {
  it.effect(
    "a join of a member whose stored row is linked to another account stops the write and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | MemberRowsMemory> {
      const { ref } = yield* MemberRowsMemory
      const { write } = yield* MemberRowStore
      const before = yield* after({ writes: [founded], start: storedWith(O.some(UserId.make("usr_other"))) })
      yield* Ref.set(ref, before)
      const exit = yield* Effect.exit(write(joined))
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      const state = yield* Ref.get(ref)
      rowOf({ state, memberId: cy }).pipe(
        O.exists((row) => O.contains(row.account, UserId.make("usr_other"))),
        assertTrue
      )
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
      state.marks.pipe(HashSet.has(MemberRowsMark.make({ organizationId, place: joined.place })), assertFalse)
    })
  )
})
