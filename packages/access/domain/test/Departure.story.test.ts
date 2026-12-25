/**
 * Exercise the access rewrites on two organizations, apart from host storage and projection cleanup.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { ForgetMember } from "@inventory/access-domain/Member/ForgetMember.rewrite"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { ForgetMemberAccount } from "@inventory/access-domain/MemberAccount/ForgetMemberAccount.rewrite"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import { ForgetOrganization } from "@inventory/access-domain/Organization/ForgetOrganization.rewrite"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"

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
  prairieHistory
} from "./people.ts"

class AccessDeparture extends Domain.Model("AccessDeparture", {
  aggregates: [Organization, Member, MemberAccount],
  rewrites: [ForgetOrganization, ForgetMember, ForgetMemberAccount]
}) {}
const story = Story.make(AccessDeparture)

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
