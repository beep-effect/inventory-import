/**
 * The session the Api tests run behind: the server half of `Session`, which in a test reads who is signed in from one
 * header naming a person below, and refuses a call with none or with a name it does not know. The hosted half is the
 * kernel's session port, implemented once in the access context's host (Benjamin, 2026-11-26, "A port in the kernel").
 * And the usage model in memory, with its view's `validate` over a member record the test keeps, in which a person can
 * be removed.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Headers from "effect/http/Headers"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Session, SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import { AllowanceTodayLive } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { Usage } from "@inventory/usage-domain/Usage.model"

/** Three people: an editor and a viewer of one organization, and an admin of another. */
export const ana: Actor = Actor.make({
  organizationId: OrganizationId.make("org_prairie"),
  memberId: MemberId.make("ana"),
  role: "editor"
})
export const vic: Actor = Actor.make({
  organizationId: OrganizationId.make("org_prairie"),
  memberId: MemberId.make("vic"),
  role: "viewer"
})
export const hal: Actor = Actor.make({
  organizationId: OrganizationId.make("org_harbor"),
  memberId: MemberId.make("hal"),
  role: "admin"
})

const people = HashMap.make([ana.memberId, ana], [vic.memberId, vic], [hal.memberId, hal])

/** The header a test call names its person in. */
const header = "x-test-person"

/** The headers of a call made as `actor`. */
export const as = (actor: Actor) => ({ headers: { [header]: actor.memberId } })

/** `Session` as the tests run it: the person the header names, or `NotSignedIn`. */
export const SessionTest = Layer.succeed(Session, (effect, { headers }) =>
  O.match(
    O.flatMap(Headers.get(headers, header), (name) =>
      O.flatMap(MemberId.makeOption(name), (id) => HashMap.get(people, id))
    ),
    {
      onNone: () => Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })),
      onSome: (actor) => Effect.provideService(effect, CurrentActor, actor)
    }
  )
)

/** The member record as the kernel's `Member`, for a person the tests name: their ids and role, and made-up names. */
const recordOf = (member: Pick<Member, "id" | "organizationId" | "role">) =>
  Member.make({
    id: member.id,
    name: `Member ${member.id}`,
    role: member.role,
    organizationId: member.organizationId,
    organizationName: `Organization ${member.organizationId}`
  })

/**
 * The organization's record as the tests keep it: who is still in, and a way to remove somebody, which a guarded read
 * notices at its key's next change.
 */
export interface RosterShape {
  /** Takes `actor` off the record: a guarded read notices at its key's next change. */
  readonly remove: (actor: Actor) => Effect.Effect<void>
  /** Whether the record still holds this member. */
  readonly has: (memberId: MemberId) => Effect.Effect<boolean>
}

/** The organization's record as the tests keep it (`RosterShape`). */
export class Roster extends Context.Service<Roster, RosterShape>()("@inventory/usage-domain/test/session/Roster") {}

/** The three people of `people`, all still in, and nobody else. */
export const RosterTest = Layer.effect(
  Roster,
  Effect.gen(function* () {
    const stillIn = yield* Ref.make(people.pipe(HashMap.keys, HashSet.fromIterable))
    const has: RosterShape["has"] = Effect.fn("Roster.has")(function* (memberId): Effect.fn.Return<boolean> {
      const members = yield* Ref.get(stillIn)
      return HashSet.has(members, memberId)
    })
    const remove: RosterShape["remove"] = Effect.fn("Roster.remove")(function* (actor: Actor): Effect.fn.Return<void> {
      yield* Ref.update(stillIn, HashSet.remove(actor.memberId))
    })
    return Roster.of({ has, remove })
  })
)

/** A refusal for every session a test asks to read: the test session names who acts. */
const noSession = Effect.fn("SessionLookup.verdictOf")(function* (): Effect.fn.Return<never, NotSignedIn> {
  return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
})

/**
 * The kernel's `SessionLookup` over `Roster`: a member is still in while the roster holds them, in the organization
 * the test named them in. Its `verdictOf` refuses every call: the test session (`SessionTest`) names who acts.
 */
export const SessionLookupTest = Layer.effect(
  SessionLookup,
  Effect.gen(function* () {
    const roster = yield* Roster
    const verdictOf: SessionLookupShape["verdictOf"] = noSession
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
      function* (asked): Effect.fn.Return<O.Option<Member>> {
        const stillIn = yield* roster.has(asked.id)
        if (!stillIn) return O.none()
        return HashMap.get(people, asked.id).pipe(
          O.filter((actor) => actor.organizationId === asked.organizationId),
          O.map((actor) => recordOf({ ...asked, role: actor.role }))
        )
      }
    )
    return SessionLookup.of({ verdictOf, memberNow })
  })
)

/**
 * The kernel's `SessionLookup` for a story and for Verify, where any person may act and no read is guarded by a
 * session: every member asked about is still in. Its `verdictOf` refuses every call.
 */
export const EveryoneStillIn = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = noSession
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (asked): Effect.fn.Return<O.Option<Member>> {
      return yield* Effect.succeedSome(recordOf({ ...asked, role: "viewer" }))
    }
  )
  return SessionLookup.of({ verdictOf, memberNow })
})

/** The view's `validate`, on a member record where everyone is still in: what a story and Verify are given. */
export const AllowanceTodayAnyone = AllowanceTodayLive.pipe(Layer.provide(EveryoneStillIn))

const memoryOnTestClock = Layer.unwrap(
  Clock.clockWith((clock) => Effect.succeed(InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }).layer))
)

/** The usage model in memory, its view's `validate` given, and the test session in front of it. */
export const UsageTest = Layer.merge(SessionTest, SessionSaidPerCall).pipe(
  Layer.provideMerge(
    Usage.layer(AllowanceTodayLive).pipe(
      Layer.provide(memoryOnTestClock),
      Layer.provide(SessionLookupTest),
      Layer.provideMerge(RosterTest)
    )
  )
)
