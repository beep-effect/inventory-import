/**
 * Real model decisions, a stubbed mailer and a synthetic HTTP transport for the Resend client.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"
import { RuntimeContext } from "alchemy/RuntimeContext"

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
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { OrganizationId, UserId, MemberId } from "@inventory/kernel/Ids"

import { MailOnAdd, mailOnAdd } from "../../src/server/MailOnAdd.policy.ts"
import { MailOnConfirm, mailOnConfirm } from "../../src/server/MailOnConfirm.policy.ts"
import { Mailer, Notice } from "../../src/server/Mailer.external.ts"
import { noticeMailer } from "../../src/server/Mailer.layer.ts"

class PeopleNotices extends Domain.Model("PeopleNotices", {
  aggregates: [Organization, Member, MemberAccount],
  decisions: Access.decisions,
  policies: [MailOnAdd]
}) {}
class ImportNotices extends Domain.Model("ImportNotices", { aggregates: [Import], policies: [MailOnConfirm] }) {}

const organizationId = OrganizationId.make("org_prairie")
const by = MemberId.make("ana")
const userId = UserId.make("u-bo")
const memberId = MemberId.make("bo")
const organization = Organization.ref(organizationId)
const added = {
  organizationId,
  notice: Notice.cases.Added.make({ by, role: "editor" }),
  key: `Organization/${organizationId}/2`
} as const
const accepted = { delivery: "Sent" } as const
const recipient = AccountEmail.decodeOption("bo@example.test")
const editor = AccountEmail.decodeOption("ana@example.test")
const members = Story.make(PeopleNotices, {
  layer: mailOnAdd((scope) =>
    Effect.succeed(scope.organizationId === organizationId && scope.userId === userId ? recipient : O.none())
  ),
  stub: [Mailer]
})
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

it.effect("mails the joined account once, even when an admin repeats the addition", () =>
  members(
    ...join,
    Story.call(Mailer.send, { ...added, to: O.getOrThrow(recipient) }),
    Story.succeed(Mailer.send, accepted),
    Story.when(add),
    Story.then(organization)
  )
)
it.effect("does not send an addition notice without that account in the organization", () =>
  Story.make(PeopleNotices, { layer: mailOnAdd(() => Effect.succeedNone), stub: [Mailer] })(...join)
)

const importId = ImportId.make("00000000-0000-4000-8000-000000000046")
const life = Import.ref(importId)
const counts = { created: 146, updated: 3, already: 0, notImported: 2 }
const written = { plan: "confirm-mail", created: 146, updated: 3, skipped: [] }
const reversed = { removed: 146, restored: 3, kept: 0, keptReplaced: 0 }
const confirmation = [
  Story.given(life, ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 151, columns: "[]", by })),
  Story.provide(
    CatalogActor.CurrentActor,
    CatalogActor.Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
  ),
  Story.when(
    ConfirmImport.Command.make({
      importId,
      planId: written.plan,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      plan: "reviewed",
      ...counts
    })
  ),
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by, ...counts }))
] as const
const notice = [
  Story.call(Mailer.send, {
    organizationId,
    to: O.getOrThrow(editor),
    key: `Import/${importId}/2`,
    notice: Notice.cases.ImportIn.make(counts)
  }),
  Story.succeed(Mailer.send, accepted)
] as const
const resolveImport = mailOnConfirm((scope) =>
  Effect.succeed(scope.organizationId === organizationId && scope.memberId === by ? editor : O.none())
)
const imports = Story.make(ImportNotices, { layer: resolveImport, stub: [Mailer] })
it.effect("mails the confirmation and correction in order with each event's key and counts", () =>
  imports(
    ...confirmation,
    ...notice,
    Story.when(MarkItemsWritten.Command.make({ importId, ...written })),
    Story.then(life, ItemsWritten.Event.make(written)),
    Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
    Story.then(life, ImportTakenBack.Event.make({ change: 2, by, since: 0, ...reversed })),
    Story.call(Mailer.send, {
      organizationId,
      to: O.getOrThrow(editor),
      key: `Import/${importId}/4`,
      notice: Notice.cases.ImportTakenBack.make(reversed)
    }),
    Story.succeed(Mailer.send, accepted)
  )
)
it.effect("redelivering the very same trigger gives the sender the same key", () => {
  const twice = MailOnConfirm.toLayer(
    Effect.map(MailOnConfirm, (handle) => (trigger) => handle(trigger).pipe(Effect.andThen(handle(trigger))))
  ).pipe(Layer.provide(resolveImport))
  return Story.make(ImportNotices, { layer: twice, stub: [Mailer] })(...confirmation, ...notice, ...notice)
})
it.effect("skips an import when the member cannot be resolved in that organization", () =>
  Story.make(ImportNotices, { layer: mailOnConfirm(() => Effect.succeedNone), stub: [Mailer] })(...confirmation)
)

type Delivery = Context.Service.Identifier<typeof Mailer> | RuntimeContext
layer(Layer.merge(noticeMailer(O.none()), RuntimeContext.phantom))("disabled delivery", (it) => {
  it.effect(
    "returns NotSent without a client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const mailer = yield* Mailer
      const to = yield* AccountEmail.decodeEffect("bo@example.test")
      const response = yield* mailer.send({ ...added, to })
      expect(response).toEqual({ delivery: "NotSent" })
    })
  )
})

const headers: Array<string | undefined> = []
const http = HttpClient.make((request) =>
  Effect.sync(() => {
    headers.push(request.headers["idempotency-key"])
    const response =
      headers.length === 1
        ? Response.json({ id: "625f673e-9583-4758-9471-052ec2e970ce" })
        : Response.json({ name: "invalid_idempotent_request", message: "Key reused" }, { status: 409 })
    return HttpClientResponse.fromWeb(request, response)
  })
)
const text = () => ({ subject: "Test", text: "Test notice" })
const configured = noticeMailer(
  O.some({
    key: Redacted.make("synthetic"),
    from: "noreply@example.test",
    allows: (address) => Redacted.value(address) === "bo@example.test",
    words: text,
    http
  })
)
layer(Layer.merge(configured, RuntimeContext.phantom))("restricted delivery", (it) => {
  it.effect(
    "the distilled client sends the event key and accepts a previously used key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Delivery> {
      const to = yield* AccountEmail.decodeEffect("bo@example.test")
      const outside = yield* AccountEmail.decodeEffect("outside@example.test")
      const mailer = yield* Mailer
      const refused = yield* mailer.send({ ...added, to: outside })
      expect(refused).toEqual({ delivery: "NotSent" })
      expect(headers).toEqual([])
      const sent = yield* mailer.send({ ...added, to })
      const retried = yield* mailer.send({ ...added, to })
      expect(sent).toEqual(accepted)
      expect(retried).toEqual(accepted)
      expect(headers).toEqual([added.key, added.key])
    })
  )
})
