/**
 * The founding of an organization as a story on the access model in memory: an operator founds it with its first
 * admin, and the organization counts one admin. Refused: a founding with the operator's own account as the first
 * admin, a second founding of an organization founded already, and a founding whose first admin is a member already.
 * The same founding pressed twice is answered as the first, with nothing more recorded. The one thing not to break: a
 * story fails on a rejection no `rejected` names and on an event no `then` names, so the founding is shown to record
 * exactly its two events and a refused one nothing.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"

import { Story } from "@alchemy.run/domain/Story"

import { Access } from "@inventory/access-domain/Access.model"
import { CurrentOperator } from "@inventory/access-domain/Actor/Operator.context"
import * as MemberState from "@inventory/access-domain/Member/Member.state"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import { hal, harbor, harborHistory, joined, memberRef, operator } from "./people.ts"

const story = Story.make(Access)

const meadow = OrganizationId.make("org-meadow")
const founder = { organizationId: meadow, memberId: MemberId.make("mo"), userId: UserId.make("u-mo") }
const foundMeadow = FoundOrganization.Command.make({
  organizationId: meadow,
  name: "Meadow Supply",
  memberId: founder.memberId,
  userId: founder.userId
})

it.effect("an operator founds an organization: it counts one admin, and the account named joins as that admin", () =>
  story(
    Story.provide(CurrentOperator, operator),
    Story.when(
      FoundOrganization.Command.make({
        organizationId: meadow,
        name: "Meadow Supply",
        memberId: founder.memberId,
        userId: founder.userId
      })
    ),
    Story.then(
      Organization.ref(meadow),
      OrganizationFounded.Event.make({ name: "Meadow Supply", by: operator.userId })
    ),
    Story.then(
      memberRef(founder),
      MemberJoined.Event.make({
        organizationId: meadow,
        memberId: founder.memberId,
        userId: founder.userId,
        role: "admin"
      })
    ),
    Story.state(Organization.ref(meadow), OrganizationState.Founded.make({ admins: 1 })),
    Story.state(
      memberRef(founder),
      MemberState.In.make({
        organizationId: meadow,
        memberId: founder.memberId,
        userId: founder.userId,
        role: "admin"
      })
    )
  )
)

it.effect("the operator's own account as the first admin is refused, and nothing is recorded", () =>
  story(
    Story.provide(CurrentOperator, operator),
    Story.when(
      FoundOrganization.Command.make({
        organizationId: meadow,
        name: "Meadow Supply",
        memberId: founder.memberId,
        userId: operator.userId
      })
    ),
    Story.rejected(FoundOrganization.FounderIsTheOperator.make({})),
    Story.then(Organization.ref(meadow)),
    Story.then(memberRef(founder))
  )
)

it.effect("an organization founded already is refused a second founding, and nothing is recorded", () =>
  story(
    ...harborHistory,
    Story.provide(CurrentOperator, operator),
    // Another first admin, under the id of an organization that is founded.
    Story.when(
      FoundOrganization.Command.make({
        organizationId: harbor,
        name: "Harbor Goods Again",
        memberId: founder.memberId,
        userId: founder.userId
      })
    ),
    Story.rejected(FoundOrganization.AlreadyFounded.make({})),
    Story.then(Organization.ref(harbor)),
    Story.then(memberRef({ organizationId: harbor, memberId: founder.memberId })),
    // Its first admin again: the same answer.
    Story.when(
      FoundOrganization.Command.make({
        organizationId: harbor,
        name: "Harbor Goods",
        memberId: hal.memberId,
        userId: hal.userId
      })
    ),
    Story.rejected(FoundOrganization.AlreadyFounded.make({})),
    Story.then(Organization.ref(harbor)),
    Story.then(memberRef(hal)),
    Story.state(Organization.ref(harbor), OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("a founding whose first admin is a member already is refused, and nothing is recorded", () =>
  story(
    // A member record under an organization no founding was recorded for.
    Story.given(memberRef(founder), joined({ who: founder, role: "editor" })),
    Story.provide(CurrentOperator, operator),
    Story.when(foundMeadow),
    Story.rejected(FoundOrganization.AlreadyFounded.make({})),
    Story.then(Organization.ref(meadow)),
    Story.then(memberRef(founder)),
    Story.state(memberRef(founder), { role: "editor" })
  )
)

it.effect("the same founding pressed twice is answered as the first, and nothing more is recorded", () =>
  story(
    Story.provide(CurrentOperator, operator),
    Story.when(foundMeadow, { commandId: "found-meadow" }),
    Story.then(
      Organization.ref(meadow),
      OrganizationFounded.Event.make({ name: "Meadow Supply", by: operator.userId })
    ),
    Story.then(memberRef(founder), joined({ who: founder, role: "admin" })),
    Story.when(foundMeadow, { commandId: "found-meadow" }),
    Story.then(Organization.ref(meadow)),
    Story.then(memberRef(founder)),
    Story.state(Organization.ref(meadow), OrganizationState.Founded.make({ admins: 1 }))
  )
)
