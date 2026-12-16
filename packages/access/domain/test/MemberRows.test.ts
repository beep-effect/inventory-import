/**
 * What `MemberRows` writes on the memory twin, one write at a time: a write handed twice is made once, even after a later
 * write changed the row, a founding writes no line, a join of a member whose row is stored adopts the row with no new
 * line, a change of role names the member and the roles the event names, a removal keeps the row unlinked and dated,
 * and a change for a member with no row stops the write. The same cases run on D1 in the host's
 * MemberRows.slow.test.ts.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import {
  MemberAt,
  MemberRowsState,
  StoredMember,
  writeOnce
} from "@inventory/access-domain/People/MemberRowStore.memory"
import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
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

/** The state after each write in turn, each made once, from `start` (no rows when none is given). */
const after = (writes: ReadonlyArray<MemberRowWrite>, start: MemberRowsState = MemberRowsState.make({})) =>
  Effect.reduce(writes, start, (state, write) => writeOnce({ state, write }))

const rowOf = ({ state, memberId }: { readonly state: MemberRowsState; readonly memberId: MemberId }) =>
  HashMap.get(state.members, MemberAt.make({ organizationId, memberId }))

describe("MemberRows on the memory twin", () => {
  it.effect(
    "a founding writes the organization and its first admin, and no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after([founded])
      assertTrue(HashMap.has(state.organizations, organizationId))
      assertTrue(O.exists(rowOf({ state, memberId: ana }), (row) => row.role === "admin"))
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
    })
  )

  it.effect(
    "a join handed twice writes one row and one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after([founded, joined, joined])
      expect(HashMap.size(state.members)).toBe(2)
      expect(A.map(state.lines, (line) => line.fact)).toEqual([
        ActivityFact.cases.PersonAdded.make({ name: "usr_cy", role: "editor" })
      ])
    })
  )

  it.effect(
    "a removal keeps the row, unlinked and dated, and writes its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after([founded, joined, removed, removed])
      assertTrue(O.exists(rowOf({ state, memberId: cy }), (row) => O.isNone(row.account) && O.isSome(row.removedAt)))
      expect(A.map(state.lines, (line) => ActivityFact.guards.PersonRemoved(line.fact))).toEqual([false, true])
    })
  )

  it.effect(
    "a join handed again after the member's removal leaves the row removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* after([founded, joined, removed, joined])
      assertTrue(O.exists(rowOf({ state, memberId: cy }), (row) => O.isNone(row.account) && O.isSome(row.removedAt)))
      expect(A.map(state.lines, (line) => ActivityFact.guards.PersonAdded(line.fact))).toEqual([true, false])
    })
  )

  it.effect(
    "a change of role handed again after a later change leaves the later role and one line each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const first = roleChanged({ seq: 3, from: "editor", to: "viewer" })
      const back = roleChanged({ seq: 4, from: "viewer", to: "editor" })
      const state = yield* after([founded, joined, first, back, first])
      assertTrue(O.exists(rowOf({ state, memberId: cy }), (row) => row.role === "editor"))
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
    "a join of a member whose row is stored adopts the row and writes no new line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // A row the record never had, as a seeded person's is: stored before the model knew them.
      const seeded = MemberRowsState.make({
        members: HashMap.make([
          MemberAt.make({ organizationId, memberId: cy }),
          StoredMember.make({
            account: O.some(UserId.make("usr_cy")),
            name: "Cy Seeded",
            role: "viewer",
            createdAt: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
            removedAt: O.none()
          })
        ])
      })
      const state = yield* after([founded, joined], seeded)
      assertTrue(
        O.exists(
          rowOf({ state, memberId: cy }),
          (row) => O.isSome(row.account) && O.isNone(row.removedAt) && row.role === "editor" && row.name === "Cy Seeded"
        )
      )
      assertTrue(A.isReadonlyArrayEmpty(state.lines))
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
      const exit = yield* Effect.exit(after([founded, changed]))
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
    })
  )
})
