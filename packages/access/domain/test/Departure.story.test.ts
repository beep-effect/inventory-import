/**
 * Record a departure and exercise the access rewrites, apart from host storage and projection cleanup.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
import { ForgetMember } from "@inventory/access-domain/Member/ForgetMember.rewrite"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { ForgetMemberAccount } from "@inventory/access-domain/MemberAccount/ForgetMemberAccount.rewrite"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import { ForgetOrganization } from "@inventory/access-domain/Organization/ForgetOrganization.rewrite"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import * as OrganizationLeft from "@inventory/access-domain/Organization/events/OrganizationLeft.event"
import { UserId } from "@inventory/kernel/Ids"

import {
  ana,
  bo,
  claimRef,
  cy,
  dee,
  hal,
  harbor,
  harborHistory,
  ivy,
  memberRef,
  prairie,
  prairieHistory,
  unfounded
} from "./people.ts"

class AccessDeparture extends Domain.Model("AccessDeparture", {
  aggregates: [Organization, Member, MemberAccount],
  rewrites: [ForgetOrganization, ForgetMember, ForgetMemberAccount]
}) {}
const story = Story.make(AccessDeparture)

/** Another operator than the one who founded the organizations, so the event cannot take its `by` from their history. */
const closing = Operator.make({ userId: UserId.make("u-closing") })

const forget = (who: typeof ana) =>
  [
    Story.rewrite(memberRef(who), ForgetMember.make({})),
    Story.rewrite(claimRef(who), ForgetMemberAccount.make({})),
    Story.state(memberRef(who), (state) => expect(state).toEqual(Member.definition.initial)),
    Story.state(claimRef(who), (state) => expect(state).toEqual(MemberAccount.definition.initial))
  ] as const

it.effect(
  "deletes former and current members, claims and the founding while the second organization keeps its people",
  () =>
    story(
      ...prairieHistory,
      ...harborHistory,
      ...forget(ana),
      ...forget(bo),
      ...forget(cy),
      ...forget(dee),
      Story.rewrite(Organization.ref(prairie), ForgetOrganization.make({})),
      Story.state(Organization.ref(prairie), (state) => expect(state).toEqual(Organization.definition.initial)),
      Story.state(Organization.ref(harbor), { admins: 1 }),
      Story.state(memberRef(hal), { organizationId: harbor, role: "admin", userId: hal.userId }),
      Story.state(memberRef(ivy), { organizationId: harbor, role: "editor", userId: ivy.userId }),
      Story.state(claimRef(hal), { memberId: hal.memberId }),
      Story.state(claimRef(ivy), { memberId: ivy.memberId })
    )
)

it.effect("records that an organization left and which operator confirmed it, and nothing on the one that stays", () =>
  story(
    ...prairieHistory,
    ...harborHistory,
    Story.provide(CurrentOperator, closing),
    Story.when(RemoveOrganization.Command.make({ organizationId: prairie })),
    Story.then(Organization.ref(prairie), OrganizationLeft.Event.make({ by: closing.userId })),
    // The counts stay as they were until the rewrites erase the histories they came from.
    Story.state(Organization.ref(prairie), { admins: 2 }),
    Story.then(Organization.ref(harbor)),
    Story.state(Organization.ref(harbor), { admins: 1 })
  )
)

it.effect("records the departure of an organization stored before anyone's founding was recorded", () =>
  story(
    Story.provide(CurrentOperator, closing),
    Story.when(RemoveOrganization.Command.make({ organizationId: unfounded })),
    Story.then(Organization.ref(unfounded), OrganizationLeft.Event.make({ by: closing.userId }))
  )
)
