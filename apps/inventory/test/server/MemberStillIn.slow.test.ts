/**
 * The member check the session lookup's `memberNow` makes, on D1 with the real migrations and the seeded people: a
 * member is found only in their own organization, and not once they were removed from it. The removal is a real
 * People remove over HTTP, not a row edited by hand. The rule that would hurt if wrong: a member of
 * another organization, or a removed one, found by `memberNow`, which a guarded read is to trust on every push.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { TestFetch } from "./support/app.ts"
import { TestAuth, authStart, browser, settingsLayer, testSettings } from "./support/app.ts"
import { Deliveries, FoundedApp } from "./support/foundedPeople.ts"

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")

/**
 * The session lookup, and the directory it reads, on the same test database the handlers write to: nobody is signed
 * in, only `memberNow` runs.
 */
const Lookup = SessionLookupLive.pipe(
  Layer.provideMerge(MemberDirectoryD1.pipe(Layer.provideMerge(TestAuth(authStart)))),
  Layer.provide(settingsLayer(testSettings))
)

const memberNow: {
  (organizationId: OrganizationId): (id: string) => Effect.Effect<O.Option<Member>, StorageUnavailable, SessionLookup>
  (id: string, organizationId: OrganizationId): Effect.Effect<O.Option<Member>, StorageUnavailable, SessionLookup>
} = dual(
  2,
  (id: string, organizationId: OrganizationId): Effect.Effect<O.Option<Member>, StorageUnavailable, SessionLookup> =>
    Effect.flatMap(SessionLookup, (sessions) => sessions.memberNow({ id: MemberId.make(id), organizationId }))
)

layer(Lookup.pipe(Layer.provideMerge(FoundedApp)), { timeout: "60 seconds" })(
  "a member, as the session lookup finds them now",
  (it) => {
    it.effect(
      "is found in their own organization with their record, and not in another one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, SessionLookup> {
        const dana = yield* memberNow("mem_dana", prairie)
        expect(O.map(dana, (member) => [member.id, member.role, member.organizationId, member.name])).toEqual(
          O.some(["mem_dana", "admin", "org_prairie", "Dana Whitfield"])
        )
        const danaElsewhere = yield* memberNow("mem_dana", northline)
        assertNone(danaElsewhere)
        const elenaHere = yield* memberNow("mem_elena", prairie)
        assertNone(elenaHere)
      })
    )

    it.effect(
      "is not found once an admin removed them, though their row stays",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Deliveries | MemberDirectory | SessionLookup | TestFetch
      > {
        const { settled } = yield* Deliveries
        const admin = browser("203.0.113.18")
        const signedIn = yield* admin.signIn("dana@example-works.test")
        expect(signedIn.status).toBe(200)
        const before = yield* memberNow("mem_marcus", prairie)
        expect(O.map(before, (member) => member.id)).toEqual(O.some("mem_marcus"))
        const removed = yield* admin.send("/api/v1/people/mem_marcus", { method: "DELETE", body: O.none(), extra: {} })
        expect(removed.status).toBe(204)
        yield* settled
        const after = yield* memberNow("mem_marcus", prairie)
        assertNone(after)
        // Removed, not deleted: the row is still there for the audit lines that name them, so it is `removedAt` alone
        // that keeps them out.
        const directory = yield* MemberDirectory
        const row = yield* directory.byId(MemberId.make("mem_marcus"))
        expect(O.map(row, (member) => member.organizationId)).toEqual(O.some("org_prairie"))
      })
    )
  }
)
