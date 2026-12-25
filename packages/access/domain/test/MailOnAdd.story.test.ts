/**
 * Exercise the notice policy against real commands with a stubbed mailer.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Access } from "@inventory/access-domain/Access.model"
import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { NoticeRecipientsShape } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipients, NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"
import { DisplayName } from "@inventory/kernel/Text"

import { MailOnAdd, MailOnAddLive } from "../src/People/MailOnAdd.policy.ts"

class PeopleNotices extends Domain.Model("PeopleNotices", {
  aggregates: [Organization, Member, MemberAccount],
  decisions: Access.decisions,
  policies: [MailOnAdd]
}) {}
const organizationId = OrganizationId.make("org_prairie")
const by = MemberId.make("ana")
const userId = UserId.make("u-bo")
const memberId = MemberId.make("bo")
const organization = Organization.ref(organizationId)
const organizationName = DisplayName.make("Example Works (test)")
const added = {
  organizationId,
  organizationName,
  by,
  role: "editor",
  key: `Organization/${organizationId}/2`
} as const
const accepted = { delivery: "Sent" } as const
const recipient = AccountEmail.decodeOption("bo@example.test")
const recipients = Layer.sync(NoticeRecipients, () => {
  const recipientOf: NoticeRecipientsShape["recipientOf"] = (asked) =>
    Effect.succeed(
      asked.organizationId === organizationId && asked.memberId === memberId
        ? O.map(recipient, (email) => ({ email, organizationName }))
        : O.none()
    )
  return NoticeRecipients.of({ recipientOf })
})
const mailed = MailOnAddLive.pipe(Layer.provide(recipients))
const members = Story.make(PeopleNotices, { layer: mailed, stub: [Mailer] })
const input = { organizationId, memberId, userId, role: "editor" } as const
const add = AddMember.Command.make({ ...input, by })
const join = [
  Story.given(
    organization,
    OrganizationFounded.Event.make({
      name: "Prairie",
      founder: by,
      account: UserId.make("u-ana"),
      by: UserId.make("u-operator")
    })
  ),
  Story.given(
    Member.ref(`${organizationId}/${by}`),
    MemberJoined.Event.make({ organizationId, memberId: by, userId: UserId.make("u-ana"), role: "admin" })
  ),
  Story.provide(
    CurrentActor,
    Actor.make({ organizationId, memberId: by, role: "admin", operator: "None", agent: O.none() })
  ),
  Story.when(add),
  Story.then(Member.ref(`${organizationId}/${memberId}`), MemberJoined.Event.make(input)),
  Story.then(organization, JoinCounted.Event.make({ memberId, userId, role: "editor", by })),
  Story.then(MemberAccount.ref(`${organizationId}/${userId}`), AccountClaimed.Event.make({ memberId }))
] as const

const asked = Story.call(Mailer.added, { ...added, to: O.getOrThrow(recipient) })
const unanswered = "the mail service did not answer"
const broken = Story.die(Mailer.added, Invariant.make({ message: unanswered }))

it.effect("mails the joined account once, even when an admin repeats the addition", () =>
  members(...join, asked, Story.succeed(Mailer.added, accepted), Story.when(add), Story.then(organization))
)
it.effect("does not send an addition notice without that account in the organization", () =>
  Story.make(PeopleNotices, {
    layer: MailOnAddLive.pipe(Layer.provide(NoticeRecipientsEmpty)),
    stub: [Mailer]
  })(...join)
)
it.effect("mails nobody who joined before the policy was served", () =>
  members(
    join[0],
    Story.given(organization, JoinCounted.Event.make({ memberId, userId, role: "editor", by })),
    Story.then(organization)
  )
)
it.effect("mails under the same key when the event is delivered again after a failed send", () => {
  // The memory host delivers an event once, so the platform's next delivery is written out here.
  const deliveredAgain = MailOnAdd.toLayer(MailOnAdd, { retry: Schedule.once }).pipe(Layer.provide(mailed))
  return Story.make(PeopleNotices, { layer: deliveredAgain, stub: [Mailer] })(
    ...join,
    asked,
    broken,
    asked,
    Story.succeed(Mailer.added, accepted),
    Story.then(organization)
  )
})
it.effect(
  "asks the mailer once on each delivery and leaves a failed send to the next one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const failure = yield* members(...join, asked, broken, Story.then(organization)).pipe(
      // A retry of the policy's own would sleep before it asked again, so the clock runs for as long as the story does.
      Effect.raceFirst(Effect.forever(TestClock.adjust("1 second"))),
      Effect.flip,
      Effect.orDie
    )
    expect(failure.reason).toContain(unanswered)
    expect(failure.events[`Organization/${organizationId}`]).toEqual(["OrganizationFounded", "JoinCounted"])
  })
)
