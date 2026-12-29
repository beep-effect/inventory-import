/**
 * The add of a person as stories on the {@link Access} model in memory. Taken: an admin adds a person with an
 * account, as an editor or as an admin, the organization counts them and their account is claimed; the same add
 * sent again, or an admin adding themselves as they are, records nothing; a person removed is added again under a
 * new member id; one account is added to two organizations, each apart. The model refuses four kinds of add.
 * {@link AlreadyMember} names the member and their current role when the same id is used with another role.
 * {@link AddedUnderAnotherId} names the member who holds the account when the add uses a new id.
 * {@link MemberIdTaken} covers an id used by another account or by a removed member.
 * {@link OrganizationNotFounded} covers an organization no one founded.
 * Two admins adding one account at once: the second is told who holds it, and sent
 * again under that id is answered as the member stands, or told the role they hold; when the holder is removed
 * before that, the add sent again is refused the id, and the add under a fresh id joins. The refusals the add
 * shares with a change of role and a removal (an operator, an editor, an agent, a sender naming another member, a
 * sender the record no longer holds as an admin, another organization) are told in `Members.story.test.ts`, beside
 * theirs. The one thing not to break: a story fails on a rejection no `rejected` names and on an event no `then`
 * names, so a refused add is shown to record nothing.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"

import { Story } from "@alchemy.run/domain/Story"

import { Access } from "@inventory/access-domain/Access.model"
import { CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import * as MemberState from "@inventory/access-domain/Member/Member.state"
import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
import * as LeaveCounted from "@inventory/access-domain/Organization/events/LeaveCounted.event"
import { OrganizationNotFounded } from "@inventory/access-domain/People/Membership.rejection"
import {
  AddedUnderAnotherId,
  AlreadyMember,
  MemberIdTaken
} from "@inventory/access-domain/People/commands/AddMember.command"
import { MemberId } from "@inventory/kernel/Ids"

import {
  accessHandlersInMemory,
  addOf,
  ana,
  bo,
  claimRef,
  claimed,
  cy,
  dee,
  eve,
  hal,
  harborHistory,
  joined,
  memberRef,
  prairie,
  prairieHistory,
  released,
  removalOf,
  sessionOf,
  una,
  unfounded
} from "./people.ts"

const story = Story.make(Access, { layer: accessHandlersInMemory })

const prairieRef = Organization.ref(prairie)

it.effect(
  "an admin adds a person with an account: they join with the role asked, the organization counts them, and their account is claimed",
  () =>
    story(
      ...prairieHistory,
      Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
      Story.when(addOf({ who: eve, role: "editor", by: ana })),
      Story.then(memberRef(eve), joined({ who: eve, role: "editor" })),
      Story.then(
        prairieRef,
        JoinCounted.Event.make({ memberId: eve.memberId, userId: eve.userId, role: "editor", by: ana.memberId })
      ),
      Story.then(claimRef(eve), claimed(eve)),
      Story.state(
        memberRef(eve),
        MemberState.In.make({ organizationId: prairie, memberId: eve.memberId, userId: eve.userId, role: "editor" })
      ),
      Story.state(prairieRef, OrganizationState.Founded.make({ admins: 2 })),
      Story.state(claimRef(eve), MemberAccountState.Held.make({ memberId: eve.memberId }))
    )
)

it.effect("an admin adds an admin: the organization counts one admin more", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
    Story.when(addOf({ who: eve, role: "admin", by: cy })),
    Story.then(memberRef(eve), joined({ who: eve, role: "admin" })),
    Story.then(
      prairieRef,
      JoinCounted.Event.make({ memberId: eve.memberId, userId: eve.userId, role: "admin", by: cy.memberId })
    ),
    Story.then(claimRef(eve), claimed(eve)),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 3 }))
  )
)

it.effect("the same add sent again, or an admin adding themselves as they are, records nothing", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(addOf({ who: bo, role: "editor", by: ana })),
    Story.when(addOf({ who: ana, role: "admin", by: ana })),
    Story.then(memberRef(bo)),
    Story.then(memberRef(ana)),
    Story.then(prairieRef),
    Story.then(claimRef(bo)),
    Story.then(claimRef(ana)),
    Story.state(memberRef(bo), { role: "editor" }),
    Story.state(prairieRef, OrganizationState.Founded.make({ admins: 2 }))
  )
)

it.effect("an add under the id of a member who is in with another role is refused, naming the role they hold", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(addOf({ who: bo, role: "admin", by: ana })),
    Story.rejected(AlreadyMember.make({ memberId: bo.memberId, role: "editor" })),
    Story.then(memberRef(bo)),
    Story.then(prairieRef),
    Story.state(memberRef(bo), { role: "editor" })
  )
)

it.effect("an add under a new id of an account a member holds is refused, naming that member", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(addOf({ who: { ...bo, memberId: MemberId.make("bo-again") }, role: "editor", by: ana })),
    Story.rejected(AddedUnderAnotherId.make({ memberId: bo.memberId })),
    Story.then(memberRef({ ...bo, memberId: MemberId.make("bo-again") })),
    Story.then(claimRef(bo)),
    Story.then(prairieRef),
    Story.state(claimRef(bo), MemberAccountState.Held.make({ memberId: bo.memberId }))
  )
)

it.effect(
  "two admins add one account at once: the second is told who holds it, and sent again under that id is answered as the member stands, or told the role they hold",
  () =>
    story(
      ...prairieHistory,
      Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
      Story.when(addOf({ who: eve, role: "editor", by: ana })),
      Story.then(memberRef(eve), joined({ who: eve, role: "editor" })),
      Story.then(
        prairieRef,
        JoinCounted.Event.make({ memberId: eve.memberId, userId: eve.userId, role: "editor", by: ana.memberId })
      ),
      Story.then(claimRef(eve), claimed(eve)),
      // cy's screen made its own member id for eve before ana's add landed.
      Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
      Story.when(addOf({ who: { ...eve, memberId: MemberId.make("eve-by-cy") }, role: "editor", by: cy })),
      Story.rejected(AddedUnderAnotherId.make({ memberId: eve.memberId })),
      // Sent again under the member who holds the account: the same role is the same add.
      Story.when(addOf({ who: eve, role: "editor", by: cy })),
      // Another role is not changed by an add: it names the role they hold.
      Story.when(addOf({ who: eve, role: "admin", by: cy })),
      Story.rejected(AlreadyMember.make({ memberId: eve.memberId, role: "editor" })),
      Story.then(memberRef({ ...eve, memberId: MemberId.make("eve-by-cy") })),
      Story.then(memberRef(eve)),
      Story.then(claimRef(eve)),
      Story.then(prairieRef),
      Story.state(prairieRef, OrganizationState.Founded.make({ admins: 2 }))
    )
)

it.effect(
  "an admin told who holds an account sends again under that id after the holder was removed: refused the id, the add under a fresh id joins",
  () =>
    story(
      ...prairieHistory,
      Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
      Story.when(addOf({ who: eve, role: "editor", by: ana })),
      Story.then(memberRef(eve), joined({ who: eve, role: "editor" })),
      Story.then(
        prairieRef,
        JoinCounted.Event.make({ memberId: eve.memberId, userId: eve.userId, role: "editor", by: ana.memberId })
      ),
      Story.then(claimRef(eve), claimed(eve)),
      Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
      Story.when(addOf({ who: { ...eve, memberId: MemberId.make("eve-by-cy") }, role: "editor", by: cy })),
      Story.rejected(AddedUnderAnotherId.make({ memberId: eve.memberId })),
      // ana removes eve before cy's add is sent again under the id it was told.
      Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
      Story.when(removalOf({ who: eve, by: ana })),
      Story.then(memberRef(eve), MemberRemoved.Event.make({})),
      Story.then(prairieRef, LeaveCounted.Event.make({ memberId: eve.memberId, role: "editor", by: ana.memberId })),
      Story.then(claimRef(eve), released(eve)),
      Story.provide(CurrentActor, sessionOf({ who: cy, role: "admin" })),
      Story.when(addOf({ who: eve, role: "editor", by: cy })),
      Story.rejected(MemberIdTaken.make({})),
      // The holder was removed in the meantime, so the add is sent once more under a fresh id.
      Story.when(addOf({ who: { ...eve, memberId: MemberId.make("eve-by-cy-2") }, role: "editor", by: cy })),
      Story.then(
        memberRef({ ...eve, memberId: MemberId.make("eve-by-cy-2") }),
        joined({ who: { ...eve, memberId: MemberId.make("eve-by-cy-2") }, role: "editor" })
      ),
      Story.then(
        prairieRef,
        JoinCounted.Event.make({
          memberId: MemberId.make("eve-by-cy-2"),
          userId: eve.userId,
          role: "editor",
          by: cy.memberId
        })
      ),
      Story.then(claimRef(eve), claimed({ memberId: MemberId.make("eve-by-cy-2") })),
      Story.then(memberRef({ ...eve, memberId: MemberId.make("eve-by-cy") })),
      Story.then(memberRef(eve)),
      Story.state(claimRef(eve), MemberAccountState.Held.make({ memberId: MemberId.make("eve-by-cy-2") }))
    )
)

it.effect("a person removed is added again under a new member id: they join, and their account is claimed again", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(addOf({ who: { ...dee, memberId: MemberId.make("dee-again") }, role: "viewer", by: ana })),
    Story.then(
      memberRef({ ...dee, memberId: MemberId.make("dee-again") }),
      joined({ who: { ...dee, memberId: MemberId.make("dee-again") }, role: "viewer" })
    ),
    Story.then(
      prairieRef,
      JoinCounted.Event.make({
        memberId: MemberId.make("dee-again"),
        userId: dee.userId,
        role: "viewer",
        by: ana.memberId
      })
    ),
    Story.then(claimRef(dee), claimed({ memberId: MemberId.make("dee-again") })),
    Story.then(memberRef(dee)),
    Story.state(memberRef(dee), { status: "Removed" }),
    Story.state(claimRef(dee), MemberAccountState.Held.make({ memberId: MemberId.make("dee-again") }))
  )
)

it.effect("one account is added to two organizations, each apart", () =>
  story(
    ...prairieHistory,
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(addOf({ who: { ...hal, organizationId: prairie }, role: "editor", by: ana })),
    Story.then(
      memberRef({ ...hal, organizationId: prairie }),
      joined({ who: { ...hal, organizationId: prairie }, role: "editor" })
    ),
    Story.then(
      prairieRef,
      JoinCounted.Event.make({ memberId: hal.memberId, userId: hal.userId, role: "editor", by: ana.memberId })
    ),
    Story.then(claimRef({ ...hal, organizationId: prairie }), claimed(hal)),
    Story.then(claimRef(hal)),
    Story.state(claimRef(hal), MemberAccountState.Held.make({ memberId: hal.memberId }))
  )
)

it.effect("an add under the id of another account, or of a member removed, is refused, and nothing is recorded", () =>
  story(
    ...prairieHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    // bo's member id with cy's account.
    Story.when(addOf({ who: { ...bo, userId: cy.userId }, role: "editor", by: ana })),
    Story.rejected(MemberIdTaken.make({})),
    // dee's old member id, with dee's own account.
    Story.when(addOf({ who: dee, role: "editor", by: ana })),
    Story.rejected(MemberIdTaken.make({})),
    Story.then(memberRef(bo)),
    Story.then(memberRef(dee)),
    Story.then(prairieRef)
  )
)

it.effect("an add to an organization no one founded is refused as not set up, and nothing is recorded", () =>
  story(
    Story.provide(CurrentActor, sessionOf({ who: una, role: "admin" })),
    Story.when(addOf({ who: { ...eve, organizationId: unfounded }, role: "editor", by: una })),
    Story.rejected(OrganizationNotFounded.make({})),
    Story.then(memberRef({ ...eve, organizationId: unfounded })),
    Story.then(Organization.ref(unfounded))
  )
)
