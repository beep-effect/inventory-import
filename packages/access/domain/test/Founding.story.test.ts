/**
 * The founding of an organization as a story on the access model in memory: an operator founds it with its first
 * admin, and the organization counts one admin. What a second founding of the same organization answers is not told
 * here yet. The one thing not to break: a story fails on an event no `then` names, so the founding is shown to record
 * exactly its two events.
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

import { memberRef, operator } from "./people.ts"

const story = Story.make(Access)

const meadow = OrganizationId.make("org-meadow")
const founder = { organizationId: meadow, memberId: MemberId.make("mo"), userId: UserId.make("u-mo") }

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
