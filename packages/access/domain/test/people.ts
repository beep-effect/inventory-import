/**
 * The people of the access model's stories: {@link prairie} and {@link harbor}, their members, the sessions they
 * send from, and the history each story starts with ({@link prairieHistory} and {@link harborHistory}).
 * Prairie's admins are {@link ana} and {@link cy}, who became an admin after joining. Its editor is {@link bo}.
 * Harbor's admin is {@link hal} and its editor is {@link ivy}. Each current member holds their account's claim.
 * Prairie released the claim for {@link dee} on removal. {@link eve} has an account and no history in Prairie,
 * so a story can add her. {@link una} is an admin of {@link unfounded}, an organization no one founded.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { Story } from "@alchemy.run/domain/Story"

import { AccessHandlers } from "@inventory/access-domain/Access.model"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import type { OperatorPresence } from "@inventory/access-domain/Actor/Actor.context"
import { Actor } from "@inventory/access-domain/Actor/Actor.context"
import { Operator } from "@inventory/access-domain/Actor/Operator.context"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
import * as RoleChanged from "@inventory/access-domain/Member/events/RoleChanged.event"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
import * as AccountReleased from "@inventory/access-domain/MemberAccount/events/AccountReleased.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
import * as LeaveCounted from "@inventory/access-domain/Organization/events/LeaveCounted.event"
import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
import * as RoleChangeCounted from "@inventory/access-domain/Organization/events/RoleChangeCounted.event"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"

/**
 * {@link AccessHandlers} over {@link AccessModelStoresMemory}: `MemberRows` writes the people's rows and lines
 * through them, and `People` and `AuditTrail` read them back. What every story of the model, and Verify's, is
 * given.
 */
export const accessHandlersInMemory = AccessHandlers.pipe(Layer.provide(AccessModelStoresMemory))

/** The organization with two admins, {@link ana} and {@link cy}. */
export const prairie = OrganizationId.make("org-prairie")
/** The organization with one admin, {@link hal}. */
export const harbor = OrganizationId.make("org-harbor")
/** An organization with no recorded founding, even though a session names {@link una} as its admin. */
export const unfounded = OrganizationId.make("org-unfounded")

/** The {@link Operator} who founds organizations. */
export const operator = Operator.make({ userId: UserId.make("u-op") })

/** A member of the stories: their organization, their id there, and their account. */
type Person = { readonly organizationId: OrganizationId; readonly memberId: MemberId; readonly userId: UserId }

/** A member of the stories, by organization, member id and account. */
const person = ({ organizationId, id }: { readonly organizationId: OrganizationId; readonly id: string }): Person => ({
  organizationId,
  memberId: MemberId.make(id),
  userId: UserId.make(`u-${id}`)
})

/** The first admin of {@link prairie}. */
export const ana = person({ organizationId: prairie, id: "ana" })
/** The editor of {@link prairie}. */
export const bo = person({ organizationId: prairie, id: "bo" })
/** The second admin of {@link prairie}, made one after joining as an editor. */
export const cy = person({ organizationId: prairie, id: "cy" })
/** The member removed from {@link prairie}. */
export const dee = person({ organizationId: prairie, id: "dee" })
/** The only admin of {@link harbor}. */
export const hal = person({ organizationId: harbor, id: "hal" })
/** The editor of {@link harbor}. */
export const ivy = person({ organizationId: harbor, id: "ivy" })
/** A person with an account who has yet to join {@link prairie}. */
export const eve = person({ organizationId: prairie, id: "eve" })
/** A session's admin in {@link unfounded}, the organization no one founded. */
export const una = person({ organizationId: unfounded, id: "una" })

/** The {@link Member} instance: `<organizationId>/<memberId>`. */
export const memberRef = (who: Pick<Person, "organizationId" | "memberId">) =>
  Member.ref(`${who.organizationId}/${who.memberId}`)

/** The {@link MemberAccount} claim for `who` in their organization: `<organizationId>/<userId>`. */
export const claimRef = (who: Pick<Person, "organizationId" | "userId">) =>
  MemberAccount.ref(`${who.organizationId}/${who.userId}`)

/** The {@link AccountClaimed.Event} for `who` taking their account's claim. */
export const claimed = (who: Pick<Person, "memberId">) => AccountClaimed.Event.make({ memberId: who.memberId })

/** The {@link AccountReleased.Event} recorded when removing `who`. */
export const released = (who: Pick<Person, "memberId">) => AccountReleased.Event.make({ memberId: who.memberId })

/** The {@link Actor} that represents `who`, as their own person, with the role it says. */
export const sessionOf = ({ who, role }: { readonly who: Person; readonly role: Role }): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    role,
    agent: O.none(),
    operator: "None"
  })

/** A session of `who` as an admin with {@link OperatorPresence} set, acting as them or under their own name. */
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

/** A session of `who` as an admin, with an {@link AgentRun} acting for them. */
export const agentFor = (who: Person): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    role: "admin",
    agent: O.some(AgentRun.make({ agent: "Assistant", maxRole: "admin" })),
    operator: "None"
  })

/** The {@link MemberJoined.Event} for `who` joining with `role`. */
export const joined = ({ who, role }: { readonly who: Person; readonly role: Role }) =>
  MemberJoined.Event.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    userId: who.userId,
    role
  })

/** The {@link AddMember.Command} for `who`, as a member of their organization with `role`, sent by `by`. */
export const addOf = ({ who, role, by }: { readonly who: Person; readonly role: Role; readonly by: Person }) =>
  AddMember.Command.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    by: by.memberId,
    userId: who.userId,
    role
  })

/** The {@link RemoveMember.Command} removing `who` from their organization, sent by `by`, naming `who`'s account. */
export const removalOf = ({ who, by }: { readonly who: Person; readonly by: Person }) =>
  RemoveMember.Command.make({
    organizationId: who.organizationId,
    memberId: who.memberId,
    by: by.memberId,
    userId: who.userId
  })

/**
 * {@link prairie} was founded with {@link ana}, who added {@link bo}, {@link cy} and {@link dee}.
 * Each member claimed an account. Cy became an admin and Dee's claim was released on removal.
 */
export const prairieHistory = [
  Story.given(
    Organization.ref(prairie),
    OrganizationFounded.Event.make({
      name: "Prairie Supply",
      founder: ana.memberId,
      account: ana.userId,
      by: operator.userId
    }),
    JoinCounted.Event.make({ memberId: bo.memberId, userId: bo.userId, role: "editor", by: ana.memberId }),
    JoinCounted.Event.make({ memberId: cy.memberId, userId: cy.userId, role: "editor", by: ana.memberId }),
    JoinCounted.Event.make({ memberId: dee.memberId, userId: dee.userId, role: "editor", by: ana.memberId }),
    RoleChangeCounted.Event.make({ memberId: cy.memberId, from: "editor", to: "admin", by: ana.memberId }),
    LeaveCounted.Event.make({ memberId: dee.memberId, role: "editor", by: ana.memberId })
  ),
  Story.given(memberRef(ana), joined({ who: ana, role: "admin" })),
  Story.given(memberRef(bo), joined({ who: bo, role: "editor" })),
  Story.given(memberRef(cy), joined({ who: cy, role: "editor" }), RoleChanged.Event.make({ role: "admin" })),
  Story.given(memberRef(dee), joined({ who: dee, role: "editor" }), MemberRemoved.Event.make({})),
  Story.given(claimRef(ana), claimed(ana)),
  Story.given(claimRef(bo), claimed(bo)),
  Story.given(claimRef(cy), claimed(cy)),
  Story.given(claimRef(dee), claimed(dee), released(dee))
] as const

/** {@link harbor} was founded with {@link hal}, who added {@link ivy}. Both accounts were claimed. */
export const harborHistory = [
  Story.given(
    Organization.ref(harbor),
    OrganizationFounded.Event.make({
      name: "Harbor Goods",
      founder: hal.memberId,
      account: hal.userId,
      by: operator.userId
    }),
    JoinCounted.Event.make({ memberId: ivy.memberId, userId: ivy.userId, role: "editor", by: hal.memberId })
  ),
  Story.given(memberRef(hal), joined({ who: hal, role: "admin" })),
  Story.given(memberRef(ivy), joined({ who: ivy, role: "editor" })),
  Story.given(claimRef(hal), claimed(hal)),
  Story.given(claimRef(ivy), claimed(ivy))
] as const
