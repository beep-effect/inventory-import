/**
 * Properties and examples for {@link keepsAnAdmin} and the dependency limits imposed by {@link handlersOf}.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { expectTypeOf } from "vitest"

import { handlersOf } from "@inventory/access-domain/Access.ports"
import { AdminCandidate, keepsAnAdmin } from "@inventory/access-domain/People/LastAdmin.rules"
import { listPeople } from "@inventory/access-domain/People/People.handler"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../src/internal/identity.ts"

const runs = { arbitrary: { runs: 100 } }
const Candidates = S.Array(AdminCandidate).check(S.isMaxLength(6))
const NextRole = S.Option(Role)
const admins = (members: ReadonlyArray<AdminCandidate>) =>
  A.countBy(members, (member) => member.role === "admin" && member.linked)

describe("keepsAnAdmin", () => {
  it.prop(
    "a linked admin can change or leave exactly when a linked admin remains",
    [Arbitrary.schema(Candidates), Arbitrary.schema(NextRole)],
    ([rows, next]) => {
      const member = MemberId.make("mem_target")
      const target = AdminCandidate.make({ memberId: member, role: "admin", linked: true })
      const others = A.map(rows, (row, index) =>
        AdminCandidate.make(Struct.assign(row, { memberId: MemberId.make(`mem_${index}`) }))
      )
      const members = A.prepend(others, target)
      const after = A.filterMap(
        members,
        Filter.fromPredicateOption((each) =>
          each.memberId === member
            ? O.map(next, (role) => AdminCandidate.make(Struct.assign(each, { role })))
            : O.some(each)
        )
      )
      expect(keepsAnAdmin({ members, member, next })).toBe(admins(after) > 0)
    },
    runs
  )

  it("a member who is not an admin can always change or go; the only admin cannot", () => {
    const dana = MemberId.make("mem_dana")
    const sam = MemberId.make("mem_sam")
    const one: ReadonlyArray<AdminCandidate> = [
      AdminCandidate.make({ memberId: dana, role: "admin", linked: true }),
      AdminCandidate.make({ memberId: sam, role: "editor", linked: true })
    ]
    expect(keepsAnAdmin({ members: one, member: sam, next: O.none() })).toBe(true)
    expect(keepsAnAdmin({ members: one, member: dana, next: O.some("editor") })).toBe(false)
    expect(keepsAnAdmin({ members: one, member: dana, next: O.none() })).toBe(false)
    expect(keepsAnAdmin({ members: one, member: dana, next: O.some("admin") })).toBe(true)
    // A second admin with no account cannot sign in, so does not count.
    const unlinked: ReadonlyArray<AdminCandidate> = [
      ...one,
      AdminCandidate.make({ memberId: MemberId.make("mem_x"), role: "admin", linked: false })
    ]
    expect(keepsAnAdmin({ members: unlinked, member: dana, next: O.none() })).toBe(false)
    // Where the only admin has no account yet, an editor's change takes no admin away: it is never the rule's to stop.
    const noSignIn: ReadonlyArray<AdminCandidate> = [
      AdminCandidate.make({ memberId: MemberId.make("mem_x"), role: "admin", linked: false }),
      AdminCandidate.make({ memberId: sam, role: "editor", linked: true })
    ]
    expect(keepsAnAdmin({ members: noSignIn, member: sam, next: O.some("viewer") })).toBe(true)
    expect(keepsAnAdmin({ members: noSignIn, member: sam, next: O.none() })).toBe(true)
    const two = [...one, AdminCandidate.make({ memberId: MemberId.make("mem_other"), role: "admin", linked: true })]
    expect(keepsAnAdmin({ members: two, member: dana, next: O.none() })).toBe(true)
  })
})

describe("handlersOf", () => {
  /** A service outside the ports. */
  interface ElsewhereShape {
    /** A number it holds. */
    readonly n: number
  }
  class Elsewhere extends Context.Service<Elsewhere, ElsewhereShape>()($I.id("Elsewhere")) {}
  const outside = Effect.fnUntraced(function* (): Effect.fn.Return<number, never, Elsewhere> {
    const elsewhere = yield* Elsewhere
    return elsewhere.n
  })
  /** Whether {@link handlersOf} takes these handlers, decided by the compiler. */
  type Fits<Handlers> = [Handlers] extends [Parameters<typeof handlersOf>[0]] ? "fits" : "refused"

  it("takes a handler that stays on the ports, and refuses one that reaches for another service", () => {
    expectTypeOf<Fits<{ readonly listPeople: typeof listPeople }>>().toEqualTypeOf<"fits">()
    expectTypeOf<Fits<{ readonly outside: typeof outside }>>().toEqualTypeOf<"refused">()
    expect(R.keys(handlersOf({ listPeople }))).toEqual(["listPeople"])
  })
})
