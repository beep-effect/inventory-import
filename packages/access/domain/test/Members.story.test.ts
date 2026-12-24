/**
 * The change of a member's role and the removal of a member as stories on the {@link Access} model in memory, with
 * the refusals the add of a person shares with them. Taken: an admin makes an editor an admin, demotes another
 * admin while one is left, removes an editor, and removes or demotes themselves while another admin is left; the
 * role a member holds already records nothing; a removal releases the member's account, so the person can be added
 * again, and leaves a claim another member holds as it is. Refused, every act where it applies: an operator of
 * either kind, an editor, an admin's agent, a sender naming another member, a sender the record no longer holds as
 * an admin (demoted or removed, the refusal holding the role the record holds now), another organization, a member
 * removed or never joined, a removal naming another account than the member's, and the only admin demoted or
 * removed. The one thing not to break: a story fails on a rejection no `rejected` names and on an event no `then`
 * names, so a refused act is shown to record nothing.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"

import { Story } from "@alchemy.run/domain/Story"

import { Access } from "@inventory/access-domain/Access.model"
import { CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import * as MemberState from "@inventory/access-domain/Member/Member.state"
import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
import * as RoleChanged from "@inventory/access-domain/Member/events/RoleChanged.event"
import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import * as LeaveCounted from "@inventory/access-domain/Organization/events/LeaveCounted.event"
import * as RoleChangeCounted from "@inventory/access-domain/Organization/events/RoleChangeCounted.event"
import {
  LastAdmin,
  NotPermitted,
  OperatorNotPermitted,
  PersonNotFound
} from "@inventory/access-domain/People/Membership.rejection"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import { MemberId, UserId } from "@inventory/kernel/Ids"

import {
  accessHandlersInMemory,
  addOf,
  agentFor,
  ana,
  bo,
  claimRef,
  claimed,
  cy,
  dee,
  eve,
  hal,
  harbor,
  harborHistory,
  memberRef,
  operatorAs,
  prairie,
  prairieHistory,
  released,
  removalOf,
  sessionOf
} from "./people.ts"

const story = Story.make(Access, { layer: accessHandlersInMemory })

const prairieRef = Organization.ref(prairie)
const harborRef = Organization.ref(harbor)

it.effect("an admin makes an editor an admin: the member holds it, and the organization counts three admins", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: ana.memberId, role: "admin" })
    ),
    Story.then(memberRef(bo), RoleChanged.Event.make({ role: "admin" })),
    Story.then(
      prairieRef,
      RoleChangeCounted.Event.make({ memberId: bo.memberId, from: "editor", to: "admin", by: ana.memberId })
    ),
    Story.state(memberRef(bo), { role: "admin" }),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 3 }))
  )
)

it.effect("an admin demotes another admin while one is left: the organization counts one admin", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: cy.memberId, by: ana.memberId, role: "editor" })
    ),
    Story.then(memberRef(cy), RoleChanged.Event.make({ role: "editor" })),
    Story.then(
      prairieRef,
      RoleChangeCounted.Event.make({ memberId: cy.memberId, from: "admin", to: "editor", by: ana.memberId })
    ),
    Story.state(memberRef(cy), { role: "editor" }),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("the role a member holds already is asked again: nothing is recorded", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: ana.memberId, role: "editor" })
    ),
    Story.then(memberRef(bo)),
    Story.then(prairieRef),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 2 }))
  )
)

it.effect("an admin removes an editor: the member is marked removed, and the count of admins stays two", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.then(memberRef(bo), MemberRemoved.Event.make({})),
    Story.then(prairieRef, LeaveCounted.Event.make({ memberId: bo.memberId, role: "editor", by: ana.memberId })),
    Story.then(claimRef(bo), released(bo)),
    Story.state(claimRef(bo), MemberAccountState.Free.make({})),
    Story.state(
      memberRef(bo),
      MemberState.Removed.make({ organizationId: prairie, memberId: bo.memberId, userId: bo.userId })
    ),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 2 }))
  )
)

it.effect("a second removal is refused and leaves the released account claim alone", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.then(memberRef(bo), MemberRemoved.Event.make({})),
    Story.then(prairieRef, LeaveCounted.Event.make({ memberId: bo.memberId, role: "editor", by: ana.memberId })),
    Story.then(claimRef(bo), released(bo)),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.rejected(PersonNotFound.make({})),
    Story.then(memberRef(bo)),
    Story.then(prairieRef),
    Story.then(claimRef(bo)),
    Story.state(claimRef(bo), MemberAccountState.Free.make({}))
  )
)

it.effect("an admin removes themselves while another admin is left", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(removalOf({ who: ana, by: ana })),
    Story.then(memberRef(ana), MemberRemoved.Event.make({})),
    Story.then(prairieRef, LeaveCounted.Event.make({ memberId: ana.memberId, role: "admin", by: ana.memberId })),
    Story.then(claimRef(ana), released(ana)),
    Story.state(claimRef(ana), MemberAccountState.Free.make({})),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("an admin demotes themselves while another admin is left", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: ana.memberId, by: ana.memberId, role: "editor" })
    ),
    Story.then(memberRef(ana), RoleChanged.Event.make({ role: "editor" })),
    Story.then(
      prairieRef,
      RoleChangeCounted.Event.make({ memberId: ana.memberId, from: "admin", to: "editor", by: ana.memberId })
    ),
    Story.state(memberRef(ana), { role: "editor" }),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("an operator acting as an admin is refused every act, and nothing is recorded", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, operatorAs({ who: ana, operator: "Impersonating" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: ana.memberId, role: "admin" })
    ),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.when(addOf({ who: eve, role: "editor", by: ana })),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.then(memberRef(eve)),
    Story.then(memberRef(bo)),
    Story.then(prairieRef)
  )
)

it.effect("a named operator under their own membership is refused every act, and nothing is recorded", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, operatorAs({ who: ana, operator: "Named" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: ana.memberId, role: "admin" })
    ),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.when(addOf({ who: eve, role: "editor", by: ana })),
    Story.rejected(OperatorNotPermitted.make({})),
    Story.then(memberRef(eve)),
    Story.then(memberRef(bo)),
    Story.then(prairieRef)
  )
)

it.effect("an editor is refused, holding editor", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: bo, role: "editor" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: cy.memberId, by: bo.memberId, role: "viewer" })
    ),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.when(removalOf({ who: cy, by: bo })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.when(addOf({ who: eve, role: "viewer", by: bo })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.then(memberRef(eve)),
    Story.then(memberRef(cy))
  )
)

it.effect("an agent acting for an admin is refused, holding admin", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, agentFor(ana)),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "admin" })),
    Story.when(addOf({ who: eve, role: "editor", by: ana })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "admin" })),
    Story.then(memberRef(eve)),
    Story.then(memberRef(bo))
  )
)

it.effect("a sender naming another member as themselves is refused", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: cy.memberId, role: "admin" })
    ),
    Story.rejected(NotPermitted.make({ required: "admin", held: "admin" })),
    Story.when(addOf({ who: eve, role: "editor", by: cy })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "admin" })),
    Story.then(memberRef(eve)),
    Story.then(memberRef(bo))
  )
)

it.effect("a session that still says admin is refused when the record holds the sender as an editor", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: bo, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: cy.memberId, by: bo.memberId, role: "viewer" })
    ),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.when(addOf({ who: eve, role: "editor", by: bo })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.then(memberRef(eve)),
    Story.then(memberRef(cy))
  )
)

it.effect("a session that still says admin is refused when the record holds the sender as removed, holding none", () =>
  story(
    ...prairieHistory,
    // dee's screen still says admin: the record holds them as no member.
    Story.provide(CurrentActor, sessionOf({ who: dee, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: dee.memberId, role: "admin" })
    ),
    Story.rejected(NotPermitted.make({ required: "admin", held: "none" })),
    Story.when(removalOf({ who: bo, by: dee })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "none" })),
    Story.when(addOf({ who: eve, role: "editor", by: dee })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "none" })),
    Story.then(memberRef(eve)),
    Story.then(memberRef(bo)),
    Story.then(prairieRef)
  )
)

it.effect("an admin demoted a moment ago is refused a removal, holding the role the record holds now", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: cy.memberId, by: ana.memberId, role: "viewer" })
    ),
    Story.then(memberRef(cy), RoleChanged.Event.make({ role: "viewer" })),
    Story.then(
      prairieRef,
      RoleChangeCounted.Event.make({ memberId: cy.memberId, from: "admin", to: "viewer", by: ana.memberId })
    ),
    // cy's screen still says admin: the refusal holds what the record holds now.
    Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
    Story.when(removalOf({ who: bo, by: cy })),
    Story.rejected(NotPermitted.make({ required: "admin", held: "viewer" })),
    Story.then(memberRef(bo)),
    Story.then(prairieRef)
  )
)

it.effect("a member of another organization is not found, and no one is added to it", () =>
  story(
    ...prairieHistory,
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: harbor, memberId: hal.memberId, by: ana.memberId, role: "viewer" })
    ),
    Story.rejected(PersonNotFound.make({})),
    Story.when(addOf({ who: { ...eve, organizationId: harbor }, role: "editor", by: ana })),
    Story.rejected(PersonNotFound.make({})),
    Story.then(memberRef({ ...eve, organizationId: harbor })),
    Story.then(memberRef(hal)),
    Story.then(harborRef)
  )
)

it.effect("a member removed, or never joined, is not found", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: dee.memberId, by: ana.memberId, role: "admin" })
    ),
    Story.rejected(PersonNotFound.make({})),
    Story.when(
      removalOf({
        who: { organizationId: prairie, memberId: MemberId.make("nobody"), userId: UserId.make("u-nobody") },
        by: ana
      })
    ),
    Story.rejected(PersonNotFound.make({})),
    Story.then(memberRef(dee)),
    Story.then(prairieRef)
  )
)

it.effect("a removal naming another account than the member's is not found, and nothing is recorded", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    // bo's member id with cy's account: cy's claim is not bo's to release.
    Story.when(removalOf({ who: { ...bo, userId: cy.userId }, by: ana })),
    Story.rejected(PersonNotFound.make({})),
    Story.then(memberRef(bo)),
    Story.then(claimRef(cy)),
    Story.then(prairieRef),
    Story.state(claimRef(cy), MemberAccountState.Held.make({ memberId: cy.memberId }))
  )
)

it.effect("a removal leaves a claim another member holds as it is, and records nothing on it", () =>
  story(
    ...prairieHistory,
    // A state no add reaches: bo is in, and bo's account is held under another member id.
    Story.given(claimRef(bo), released(bo), claimed({ memberId: MemberId.make("bo-other") })),
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(removalOf({ who: bo, by: ana })),
    Story.then(memberRef(bo), MemberRemoved.Event.make({})),
    Story.then(prairieRef, LeaveCounted.Event.make({ memberId: bo.memberId, role: "editor", by: ana.memberId })),
    Story.then(claimRef(bo)),
    Story.state(claimRef(bo), MemberAccountState.Held.make({ memberId: MemberId.make("bo-other") }))
  )
)

it.effect("the only admin may not demote themselves", () =>
  story(
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: hal, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: harbor, memberId: hal.memberId, by: hal.memberId, role: "editor" })
    ),
    Story.rejected(LastAdmin.make({})),
    Story.then(memberRef(hal)),
    Story.state(harborRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("the only admin may not remove themselves", () =>
  story(
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: hal, role: "admin" })),
    Story.when(removalOf({ who: hal, by: hal })),
    Story.rejected(LastAdmin.make({})),
    Story.then(memberRef(hal)),
    Story.state(harborRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)

it.effect("two admins demote each other: the second is refused as no longer an admin, and one admin is left", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: cy.memberId, by: ana.memberId, role: "editor" })
    ),
    Story.then(memberRef(cy), RoleChanged.Event.make({ role: "editor" })),
    Story.then(
      prairieRef,
      RoleChangeCounted.Event.make({ memberId: cy.memberId, from: "admin", to: "editor", by: ana.memberId })
    ),
    // cy's screen still says admin: the record is what is read.
    Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: ana.memberId, by: cy.memberId, role: "editor" })
    ),
    Story.rejected(NotPermitted.make({ required: "admin", held: "editor" })),
    Story.then(memberRef(ana)),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 1 }))
  )
)
