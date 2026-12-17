/**
 * The founding of an organization as a story on the {@link Access} model in memory: an operator founds it with its
 * first admin ({@link FoundOrganization.Command}). The organization counts one admin, the site's view
 * ({@link OrganizationRecord}) reads founded, and the first admin's account is claimed in it.
 * Refused: a founding with the operator's own account as the first admin, a second
 * founding of an organization founded already, a founding whose first admin is a member already, and one whose
 * first admin's account a member holds there already. The same founding pressed twice is answered as the first,
 * with nothing more recorded, and the founder added again as they stand records nothing. The one thing not to
 * break: a story fails on a rejection no `rejected` names and on an event no `then` names, so the founding is shown
 * to record exactly its three events and a refused one nothing.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"

import { Story } from "@alchemy.run/domain/Story"

import { Access } from "@inventory/access-domain/Access.model"
import { CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import { CurrentOperator } from "@inventory/access-domain/Actor/Operator.context"
import * as MemberState from "@inventory/access-domain/Member/Member.state"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import { OrganizationRecord } from "@inventory/access-domain/Organization/OrganizationRecord.view"
import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import {
  accessHandlersInMemory,
  addOf,
  claimRef,
  claimed,
  hal,
  harbor,
  harborHistory,
  joined,
  memberRef,
  operator,
  sessionOf
} from "./people.ts"

const story = Story.make(Access, { layer: accessHandlersInMemory })

const meadow = OrganizationId.make("org-meadow")
const founder = { organizationId: meadow, memberId: MemberId.make("mo"), userId: UserId.make("u-mo") }
const foundMeadow = FoundOrganization.Command.make({
  organizationId: meadow,
  name: "Meadow Supply",
  memberId: founder.memberId,
  userId: founder.userId
})

it.effect(
  "an operator founds an organization: it counts one admin, the account named joins as that admin, and their account is claimed",
  () =>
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
        OrganizationFounded.Event.make({
          name: "Meadow Supply",
          founder: founder.memberId,
          account: founder.userId,
          by: operator.userId
        })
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
      // The site's server reads the founding through the view before it sends a people act to the model.
      Story.view(OrganizationRecord, Organization.ref(meadow), OrganizationState.Founded.make({ admins: 1 })),
      Story.then(claimRef(founder), claimed(founder)),
      Story.state(
        memberRef(founder),
        MemberState.In.make({
          organizationId: meadow,
          memberId: founder.memberId,
          userId: founder.userId,
          role: "admin"
        })
      ),
      Story.state(claimRef(founder), MemberAccountState.Held.make({ memberId: founder.memberId }))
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
    Story.then(memberRef(founder)),
    Story.then(claimRef({ ...founder, userId: operator.userId }))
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
    Story.then(claimRef(founder)),
    Story.state(memberRef(founder), { role: "editor" })
  )
)

it.effect(
  "a founding whose first admin's account a member holds there already is refused, and nothing is recorded",
  () =>
    story(
      // The account is held under another member id, in an organization no founding was recorded for.
      Story.given(claimRef(founder), claimed({ memberId: MemberId.make("other") })),
      Story.provide(CurrentOperator, operator),
      Story.when(foundMeadow),
      Story.rejected(FoundOrganization.AlreadyFounded.make({})),
      Story.then(Organization.ref(meadow)),
      Story.then(memberRef(founder)),
      Story.then(claimRef(founder)),
      Story.state(claimRef(founder), MemberAccountState.Held.make({ memberId: MemberId.make("other") }))
    )
)

it.effect("the same founding pressed twice is answered as the first, and nothing more is recorded", () =>
  story(
    Story.provide(CurrentOperator, operator),
    Story.when(foundMeadow, { commandId: "found-meadow" }),
    Story.then(
      Organization.ref(meadow),
      OrganizationFounded.Event.make({
        name: "Meadow Supply",
        founder: founder.memberId,
        account: founder.userId,
        by: operator.userId
      })
    ),
    Story.then(memberRef(founder), joined({ who: founder, role: "admin" })),
    Story.then(claimRef(founder), claimed(founder)),
    Story.when(foundMeadow, { commandId: "found-meadow" }),
    Story.then(Organization.ref(meadow)),
    Story.then(memberRef(founder)),
    Story.then(claimRef(founder)),
    Story.state(Organization.ref(meadow), OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("the founder added again by themselves, as they stand, is answered with nothing recorded", () =>
  story(
    Story.provide(CurrentOperator, operator),
    Story.when(foundMeadow),
    Story.then(
      Organization.ref(meadow),
      OrganizationFounded.Event.make({
        name: "Meadow Supply",
        founder: founder.memberId,
        account: founder.userId,
        by: operator.userId
      })
    ),
    Story.then(memberRef(founder), joined({ who: founder, role: "admin" })),
    Story.then(claimRef(founder), claimed(founder)),
    Story.provide(CurrentActor, sessionOf({ who: founder, role: "admin" })),
    Story.when(addOf({ who: founder, role: "admin", by: founder })),
    Story.then(Organization.ref(meadow)),
    Story.then(memberRef(founder)),
    Story.then(claimRef(founder)),
    Story.state(Organization.ref(meadow), OrganizationState.Founded.make({ admins: 1 }))
  )
)
