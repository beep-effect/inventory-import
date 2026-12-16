/**
 * The organization's people as the People page reads them, asked as a question of the access model: everyone who is
 * in, by name, with each person's role. One answer, not paged: an organization's people are a few dozen.
 *
 * **Details**
 *
 * Who may read it: every member, whatever their role, of their own organization. A query's handler does its own
 * check: the organization is the signed-in member's, read from the session and never from the input, so nobody reads
 * another organization's people.
 *
 * Where it reads: the rows {@link MemberRows} writes, through {@link PeopleList}, so `waitsFor` names it: asked
 * with the receipt of an add, a change of role or a removal, it answers once that change is in the rows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { MemberRows } from "./MemberRows.projection.ts"
import { PeopleList } from "./PeopleList.port.ts"

/**
 * Everyone in the caller's organization, with each person's role
 *
 * **Details**
 *
 * Asked with the commits of a command's receipt as `atLeast`, it waits until {@link MemberRows} has written that
 * command's events, and fails `ConsistencyTimeout` after 10 seconds when it has not, with the command still
 * committed.
 *
 * @see {@link PeopleLive} for how the query limits reads to the signed-in member’s organization
 * @category models
 */
export class People extends Domain.Query(
  "People",
  {
    success: S.Array(Person),
    waitsFor: [MemberRows],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("People", { description: "Everyone in the caller's organization, with each person's role" })
) {}

/**
 * The handler of {@link People}: the organization of whoever is signed in, then its people.
 *
 * @see {@link PeopleList} for the read required from the host
 * @category layers
 */
export const PeopleLive = People.toLayer(
  Effect.gen(function* () {
    const people = yield* PeopleList
    return Effect.fn("People.read")(function* (): Effect.fn.Return<
      ReadonlyArray<Person>,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      return yield* people.list(actor.organizationId)
    })
  })
)
