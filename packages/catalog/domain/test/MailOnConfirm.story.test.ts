/**
 * Exercise the notice policy against real commands with a stubbed mailer.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { Email } from "@beep/schema/Email"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import {
  ImportNoticeRecipient,
  ImportNoticeRecipientState
} from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { NoticeRecipientsShape } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipients, NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"
import { DisplayName } from "@inventory/kernel/Text"

import { MailOnConfirm, MailOnConfirmLive } from "../src/Import/MailOnConfirm.policy.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"

class ImportNotices extends Domain.Model("ImportNotices", {
  aggregates: [Import],
  views: [ImportNoticeRecipient],
  policies: [MailOnConfirm]
}) {}

const organizationId = OrganizationId.make("org_prairie")
const organizationName = DisplayName.make("Example Works (test)")
const by = MemberId.make("ana")
// Recorded history carries the time the story starts at. Each confirmation a story makes has a time of its own.
const servedAt = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z")
const pressedAt = DateTime.makeUnsafe("2026-01-01T14:05:00.000Z")
const pressedAgainAt = DateTime.makeUnsafe("2026-01-02T08:30:00.000Z")
const accepted = { delivery: "Sent" } as const
const sent = Story.succeed(ImportMailer.send, accepted)
const editor = S.decodeOption(Email)("ana@example.test")
const otherEditor = S.decodeOption(Email)("bo@example.test")
const importId = ImportId.make("00000000-0000-4000-8000-000000000046")
const life = Import.ref(importId)
const counts = { created: 146, updated: 3, already: 0, notImported: 2 }
const written = {
  plan: "confirm-mail",
  created: 145,
  updated: 2,
  skipped: [
    ItemWriteSkip.make({ row: RowKey.make("row-2"), why: "AlreadyThere" }),
    ItemWriteSkip.make({ row: RowKey.make("row-3"), why: "ChangedSince" })
  ]
}
const taker = MemberId.make("bo")
const walkCounts = { removed: 144, restored: 2, kept: 1, keptReplaced: 0 }
const walked = {
  takeBack: 2,
  ...walkCounts,
  keptRows: [ItemKept.make({ row: RowKey.make("row-4"), why: "CreatedChangedSince" })]
}
// The operator is empty text when Ana acts herself.
const confirmedThrough = (operator: string) =>
  [
    Story.given(
      life,
      ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 151, columns: columnsByHeading, by })
    ),
    Story.provide(
      CatalogActor.CurrentActor,
      CatalogActor.Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none(), operator })
    ),
    Story.clock(pressedAt),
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
    Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by, ...counts, operator })),
    Story.when(MarkItemsWritten.Command.make({ importId, ...written })),
    Story.then(life, ItemsWritten.Event.make(written))
  ] as const
const confirmation = confirmedThrough("")
const notice = [
  Story.call(ImportMailer.send, {
    organizationId,
    organizationName,
    to: O.getOrThrow(editor),
    key: `ImportNoticeRecipient/${importId}/1`,
    notice: ImportNotice.cases.ImportIn.make({ created: 145, updated: 2, already: 1, notImported: 3 })
  }),
  Story.succeed(ImportMailer.send, accepted)
] as const
const address = (member: MemberId) => (member === by ? editor : member === taker ? otherEditor : O.none())
const recipientsBy = (addressOf: typeof address) =>
  Layer.sync(NoticeRecipients, () => {
    const recipientOf: NoticeRecipientsShape["recipientOf"] = (asked) =>
      Effect.succeed(
        asked.organizationId === organizationId
          ? O.map(addressOf(asked.memberId), (email) => ({ email, organizationName }))
          : O.none()
      )
    return NoticeRecipients.of({ recipientOf })
  })
const mailed = MailOnConfirmLive.pipe(Layer.provide(recipientsBy(address)))
const imports = Story.make(ImportNotices, { layer: mailed, stub: [ImportMailer] })
const correction = [
  Story.provide(
    CatalogActor.CurrentActor,
    CatalogActor.Actor.make({ organizationId, memberId: taker, name: "Bo", role: "editor", agent: O.none() })
  ),
  Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
  Story.then(
    life,
    ImportTakenBack.Event.make({
      change: 2,
      by: taker,
      since: 0,
      removed: 145,
      restored: 2,
      kept: 0,
      keptReplaced: 0
    })
  ),
  Story.when(MarkItemsTakenBack.Command.make({ importId, ...walked })),
  Story.then(life, ItemsTakenBack.Event.make({ by: taker, ...walked }))
] as const
const correctionNotice = [
  Story.call(ImportMailer.send, {
    organizationId,
    organizationName,
    to: O.getOrThrow(editor),
    key: `ImportNoticeRecipient/${importId}/2/ana`,
    notice: ImportNotice.cases.ImportTakenBack.make({ confirmedAt: pressedAt, ...walkCounts })
  }),
  Story.succeed(ImportMailer.send, accepted)
] as const

it.effect("mails Ana the final counts for her confirmation and Bo's take-back in order", () =>
  imports(...confirmation, ...notice, ...correction, ...correctionNotice)
)
it.effect("keeps who confirmed and when until the import is taken back", () =>
  imports(
    ...confirmation,
    ...notice,
    Story.view(ImportNoticeRecipient, life, (state) =>
      expect(A.map(state.standing, (standing) => [standing.by, DateTime.formatIso(standing.at)])).toEqual([
        [by, DateTime.formatIso(pressedAt)]
      ])
    ),
    ...correction,
    ...correctionNotice,
    Story.view(ImportNoticeRecipient, life, (state) => expect(state.standing).toEqual([]))
  )
)
it.effect("stores no operator name for a plan an operator confirmed as Ana, and mails her the same notice", () =>
  imports(
    ...confirmedThrough("Casey Operator"),
    Story.view(ImportNoticeRecipient, life, (state) =>
      expect(ImportNoticeRecipientState.encodeOption(state)).toEqual(
        O.some({
          organizationId,
          confirmation: { change: 1, plan: written.plan, by, ...counts },
          standing: [{ by, at: DateTime.formatIso(pressedAt) }],
          correction: null
        })
      )
    ),
    ...notice
  )
)
it.effect(
  "mails nothing about an import that finished before the policy was served, and corrects it when it is taken back later",
  () =>
    imports(
      Story.given(
        life,
        ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 151, columns: columnsByHeading, by }),
        ImportConfirmed.Event.make({ change: 1, plan: written.plan, by, ...counts }),
        ItemsWritten.Event.make(written)
      ),
      Story.view(ImportNoticeRecipient, life, (state) =>
        expect(A.map(state.standing, (standing) => standing.by)).toEqual([by])
      ),
      ...correction,
      Story.call(ImportMailer.send, {
        organizationId,
        organizationName,
        to: O.getOrThrow(editor),
        key: `ImportNoticeRecipient/${importId}/2/ana`,
        notice: ImportNotice.cases.ImportTakenBack.make({ confirmedAt: servedAt, ...walkCounts })
      }),
      sent
    )
)
it.effect("redelivering the very same trigger gives the sender the same key", () => {
  const twice = MailOnConfirm.toLayer(
    Effect.map(MailOnConfirm, (handle) => (trigger) => handle(trigger).pipe(Effect.andThen(handle(trigger))))
  ).pipe(Layer.provide(mailed))
  return Story.make(ImportNotices, { layer: twice, stub: [ImportMailer] })(
    ...confirmation,
    ...notice,
    ...notice,
    ...correction,
    ...correctionNotice,
    ...correctionNotice
  )
})
it.effect("skips an import when the member cannot be resolved in that organization", () =>
  Story.make(ImportNotices, {
    layer: MailOnConfirmLive.pipe(Layer.provide(NoticeRecipientsEmpty)),
    stub: [ImportMailer]
  })(...confirmation, ...correction)
)

// The next plan imports one more row. Its result belongs only to the member who pressed it.
const confirmAgain = ({
  member,
  seen,
  sequence
}: {
  readonly member: MemberId
  readonly seen: number
  readonly sequence: number
}) => {
  const plan = "confirm-again"
  const totals = { created: 1, updated: 0, already: 150, notImported: 0 }
  const completed = { plan, created: 1, updated: 0, skipped: [] }
  return [
    Story.provide(
      CatalogActor.CurrentActor,
      CatalogActor.Actor.make({
        organizationId,
        memberId: member,
        name: member === by ? "Ana" : "Bo",
        role: "editor",
        agent: O.none()
      })
    ),
    Story.clock(pressedAgainAt),
    Story.when(ReopenImport.Command.make({ importId, seen })),
    Story.then(life, ImportReopened.Event.make({ change: seen + 1, by: member })),
    Story.when(
      ConfirmImport.Command.make({
        importId,
        planId: plan,
        seen: seen + 1,
        planAt: seen + 1,
        shown: "again",
        plan: "again",
        ...totals
      })
    ),
    Story.then(life, ImportConfirmed.Event.make({ change: seen + 2, plan, by: member, ...totals })),
    Story.when(MarkItemsWritten.Command.make({ importId, ...completed })),
    Story.then(life, ItemsWritten.Event.make(completed)),
    Story.call(ImportMailer.send, {
      organizationId,
      organizationName,
      to: O.getOrThrow(address(member)),
      key: `ImportNoticeRecipient/${importId}/${sequence}`,
      notice: ImportNotice.cases.ImportIn.make(totals)
    }),
    Story.succeed(ImportMailer.send, accepted)
  ] as const
}

const reverseAll = ({
  seen,
  since,
  removed,
  restored
}: {
  readonly seen: number
  readonly since: number
  readonly removed: number
  readonly restored: number
}) => {
  const change = seen + 1
  const totals = { removed, restored, kept: 0, keptReplaced: 0 }
  const completed = { takeBack: change, ...totals, keptRows: [] }
  return [
    Story.provide(
      CatalogActor.CurrentActor,
      CatalogActor.Actor.make({
        organizationId,
        memberId: taker,
        name: "Bo",
        role: "editor",
        agent: O.none()
      })
    ),
    Story.when(TakeBackImport.Command.make({ importId, seen, kept: 0, keptReplaced: 0 })),
    Story.then(life, ImportTakenBack.Event.make({ change, by: taker, since, ...totals })),
    Story.when(MarkItemsTakenBack.Command.make({ importId, ...completed })),
    Story.then(life, ItemsTakenBack.Event.make({ by: taker, ...completed }))
  ] as const
}

const bothPlans = [
  ...confirmation,
  ...notice,
  ...confirmAgain({ member: taker, seen: 1, sequence: 2 }),
  ...reverseAll({ seen: 3, since: 0, removed: 146, restored: 2 })
] as const
const bothCounts = { removed: 146, restored: 2, kept: 0, keptReplaced: 0 }
const forAna = Story.call(ImportMailer.send, {
  organizationId,
  organizationName,
  to: O.getOrThrow(editor),
  key: `ImportNoticeRecipient/${importId}/3/ana`,
  notice: ImportNotice.cases.ImportTakenBack.make({ confirmedAt: pressedAt, ...bothCounts })
})
const forBo = Story.call(ImportMailer.send, {
  organizationId,
  organizationName,
  to: O.getOrThrow(otherEditor),
  key: `ImportNoticeRecipient/${importId}/3/bo`,
  notice: ImportNotice.cases.ImportTakenBack.make({ confirmedAt: pressedAgainAt, ...bothCounts })
})
it.effect("corrects both Ana's and Bo's results when one take-back reverses their two plans", () =>
  imports(...bothPlans, forAna, sent, forBo, sent)
)

it.effect("mails Ana nothing once she has left, sends nobody her copy, and still corrects Bo's result", () => {
  // The lookup finds nobody for a member who left, as the access host's own test shows for a removed member.
  const withoutAna = recipientsBy((member) => O.filter(address(member), () => member !== by))
  return Story.make(ImportNotices, {
    layer: MailOnConfirmLive.pipe(Layer.provide(withoutAna)),
    stub: [ImportMailer]
  })(
    ...confirmation,
    ...confirmAgain({ member: taker, seen: 1, sequence: 2 }),
    ...reverseAll({ seen: 3, since: 0, removed: 146, restored: 2 }),
    forBo,
    sent
  )
})

it.effect("sends Ana only one correction for two plans she confirmed", () =>
  imports(
    ...confirmation,
    ...notice,
    ...confirmAgain({ member: by, seen: 1, sequence: 2 }),
    ...reverseAll({ seen: 3, since: 0, removed: 146, restored: 2 }),
    forAna,
    sent
  )
)

it.effect("a second take-back corrects only Bo's new plan after Ana's was already reversed", () =>
  imports(
    ...confirmation,
    ...notice,
    ...correction,
    ...correctionNotice,
    ...confirmAgain({ member: taker, seen: 2, sequence: 3 }),
    // Two are in force, and the one the first take-back kept is not reached again.
    ...reverseAll({ seen: 4, since: 2, removed: 1, restored: 0 }),
    Story.call(ImportMailer.send, {
      organizationId,
      organizationName,
      to: O.getOrThrow(otherEditor),
      key: `ImportNoticeRecipient/${importId}/4/bo`,
      notice: ImportNotice.cases.ImportTakenBack.make({
        confirmedAt: pressedAgainAt,
        removed: 1,
        restored: 0,
        kept: 0,
        keptReplaced: 0
      })
    }),
    sent
  )
)

it.effect("tries Bo even when Ana's send fails and keeps both keys when the host retries", () => {
  const retry = MailOnConfirm.toLayer(MailOnConfirm, { retry: Schedule.once }).pipe(Layer.provide(mailed))
  return Story.make(ImportNotices, { layer: retry, stub: [ImportMailer] })(
    ...bothPlans,
    forAna,
    Story.die(ImportMailer.send, Invariant.make({ message: "The transport failed" })),
    forBo,
    sent,
    forAna,
    sent,
    forBo,
    sent
  )
})
