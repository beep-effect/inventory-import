/**
 * The people of the access model's stories: two organizations, their members, the sessions they send from, and the
 * history each story starts with. Prairie has two admins (ana and cy, cy made one after joining), an editor (bo) and
 * a member removed (dee); Harbor has one admin (hal) and an editor (ivy).
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Story } from "@alchemy.run/domain/Story"

import type { OperatorPresence } from "@inventory/access-domain/Actor/Actor.context"
import { Actor } from "@inventory/access-domain/Actor/Actor.context"
import { Operator } from "@inventory/access-domain/Actor/Operator.context"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
import * as RoleChanged from "@inventory/access-domain/Member/events/RoleChanged.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as LeaveCounted from "@inventory/access-domain/Organization/events/LeaveCounted.event"
import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
import * as RoleChangeCounted from "@inventory/access-domain/Organization/events/RoleChangeCounted.event"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"

/** The organization with two admins. */
export const prairie = OrganizationId.make("org-prairie")
/** The organization with one admin. */
export const harbor = OrganizationId.make("org-harbor")

/** The operator who founds organizations. */
export const operator = Operator.make({ userId: UserId.make("u-op") })

/** A member of the stories: their organization, their id there, and their account. */
type Person = { readonly organizationId: OrganizationId; readonly memberId: MemberId; readonly userId: UserId }

/** A member of the stories, by organization, member id and account. */
const person = ({ organizationId, id }: { readonly organizationId: OrganizationId; readonly id: string }): Person => ({
  organizationId,
  memberId: MemberId.make(id),
  userId: UserId.make(`u-${id}`)
})

/** Prairie's first admin. */
export const ana = person({ organizationId: prairie, id: "ana" })
/** Prairie's editor. */
export const bo = person({ organizationId: prairie, id: "bo" })
/** Prairie's second admin, made one after joining as an editor. */
export const cy = person({ organizationId: prairie, id: "cy" })
/** Prairie's member who was removed. */
export const dee = person({ organizationId: prairie, id: "dee" })
/** Harbor's only admin. */
export const hal = person({ organizationId: harbor, id: "hal" })
/** Harbor's editor. */
export const ivy = person({ organizationId: harbor, id: "ivy" })

/** The instance of a member: `<organizationId>/<memberId>`. */
export const memberRef = (who: Pick<Person, "organizationId" | "memberId">) =>
  Member.ref(`${who.organizationId}/${who.memberId}`)

/** The session `who` sends from, as their own person, with the role it says. */
export const sessionOf = ({ who, role }: { readonly who: Person; readonly role: Role }): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    role,
    agent: O.none(),
    operator: "None"
  })

/** A session of `who` as an admin with an operator at the keyboard, acting as them or under their own name. */
export const operatorAs = ({
  who,
  operator
}: {
  readonly who: Person
  readonly operator: Exclude<OperatorPresence, "None">
}): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    role: "admin",
    agent: O.none(),
    operator
  })

/** A session of `who` as an admin, with an agent acting for them. */
export const agentFor = (who: Person): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    role: "admin",
    agent: O.some(AgentRun.make({ agent: "Assistant", maxRole: "admin" })),
    operator: "None"
  })

/** The event of `who` joining with `role`. */
export const joined = ({ who, role }: { readonly who: Person; readonly role: Role }) =>
  MemberJoined.Event.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    userId: who.userId,
    role
  })

/** Prairie's history: founded with ana, bo joined, cy joined and made an admin, dee joined and removed. */
export const prairieHistory = [
  Story.given(
    Organization.ref(prairie),
    OrganizationFounded.Event.make({ name: "Prairie Supply", by: operator.userId }),
    RoleChangeCounted.Event.make({ memberId: cy.memberId, from: "editor", to: "admin", by: ana.memberId }),
    LeaveCounted.Event.make({ memberId: dee.memberId, role: "editor", by: ana.memberId })
  ),
  Story.given(memberRef(ana), joined({ who: ana, role: "admin" })),
  Story.given(memberRef(bo), joined({ who: bo, role: "editor" })),
  Story.given(memberRef(cy), joined({ who: cy, role: "editor" }), RoleChanged.Event.make({ role: "admin" })),
  Story.given(memberRef(dee), joined({ who: dee, role: "editor" }), MemberRemoved.Event.make({}))
] as const

/** Harbor's history: founded with hal, ivy joined. */
export const harborHistory = [
  Story.given(Organization.ref(harbor), OrganizationFounded.Event.make({ name: "Harbor Goods", by: operator.userId })),
  Story.given(memberRef(hal), joined({ who: hal, role: "admin" })),
  Story.given(memberRef(ivy), joined({ who: ivy, role: "editor" }))
] as const
