/**
 * Exercise the notice policy against real commands with a stubbed mailer.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { Email } from "@beep/schema/Email"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportNoticeRecipient } from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { MailOnConfirm, mailOnConfirm } from "../src/Import/MailOnConfirm.policy.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"

class ImportNotices extends Domain.Model("ImportNotices", {
  aggregates: [Import],
  views: [ImportNoticeRecipient],
  policies: [MailOnConfirm]
}) {}

const organizationId = OrganizationId.make("org_prairie")
const by = MemberId.make("ana")
const accepted = { delivery: "Sent" } as const
const editor = S.decodeOption(Email)("ana@example.test")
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
const reversed = { removed: 144, restored: 2, kept: 1, keptReplaced: 0 }
const walked = {
  takeBack: 2,
  ...reversed,
  keptRows: [ItemKept.make({ row: RowKey.make("row-4"), why: "CreatedChangedSince" })]
}
const confirmation = [
  Story.given(
    life,
    ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 151, columns: columnsByHeading, by })
  ),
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
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by, ...counts })),
  Story.when(MarkItemsWritten.Command.make({ importId, ...written })),
  Story.then(life, ItemsWritten.Event.make(written))
] as const
const notice = [
  Story.call(ImportMailer.send, {
    organizationId,
    to: O.getOrThrow(editor),
    key: `ImportNoticeRecipient/${importId}/1`,
    notice: ImportNotice.cases.ImportIn.make({ created: 145, updated: 2, already: 1, notImported: 3 })
  }),
  Story.succeed(ImportMailer.send, accepted)
] as const
const resolveImport = mailOnConfirm((scope) =>
  Effect.succeed(scope.organizationId === organizationId && scope.memberId === by ? editor : O.none())
)
const imports = Story.make(ImportNotices, { layer: resolveImport, stub: [ImportMailer] })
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
    to: O.getOrThrow(editor),
    key: `ImportNoticeRecipient/${importId}/2`,
    notice: ImportNotice.cases.ImportTakenBack.make(reversed)
  }),
  Story.succeed(ImportMailer.send, accepted)
] as const

it.effect("mails Ana the final counts for her confirmation and Bo's take-back in order", () =>
  imports(...confirmation, ...notice, ...correction, ...correctionNotice)
)
it.effect("redelivering the very same trigger gives the sender the same key", () => {
  const twice = MailOnConfirm.toLayer(
    Effect.map(MailOnConfirm, (handle) => (trigger) => handle(trigger).pipe(Effect.andThen(handle(trigger))))
  ).pipe(Layer.provide(resolveImport))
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
  Story.make(ImportNotices, { layer: mailOnConfirm(() => Effect.succeedNone), stub: [ImportMailer] })(
    ...confirmation,
    ...correction
  )
)
