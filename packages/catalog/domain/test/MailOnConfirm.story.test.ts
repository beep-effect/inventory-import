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
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { OrganizationId, MemberId } from "@inventory/kernel/Ids"

import { MailOnConfirm, mailOnConfirm } from "../src/Import/MailOnConfirm.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"
class ImportNotices extends Domain.Model("ImportNotices", { aggregates: [Import], policies: [MailOnConfirm] }) {}

const organizationId = OrganizationId.make("org_prairie")
const by = MemberId.make("ana")
const accepted = { delivery: "Sent" } as const
const editor = S.decodeOption(Email)("ana@example.test")
const importId = ImportId.make("00000000-0000-4000-8000-000000000046")
const life = Import.ref(importId)
const counts = { created: 146, updated: 3, already: 0, notImported: 2 }
const written = { plan: "confirm-mail", created: 146, updated: 3, skipped: [] }
const reversed = { removed: 146, restored: 3, kept: 0, keptReplaced: 0 }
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
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by, ...counts }))
] as const
const notice = [
  Story.call(ImportMailer.send, {
    organizationId,
    to: O.getOrThrow(editor),
    key: `Import/${importId}/2`,
    notice: ImportNotice.cases.ImportIn.make(counts)
  }),
  Story.succeed(ImportMailer.send, accepted)
] as const
const resolveImport = mailOnConfirm((scope) =>
  Effect.succeed(scope.organizationId === organizationId && scope.memberId === by ? editor : O.none())
)
const imports = Story.make(ImportNotices, { layer: resolveImport, stub: [ImportMailer] })
it.effect("mails the confirmation and correction in order with each event's key and counts", () =>
  imports(
    ...confirmation,
    ...notice,
    Story.when(MarkItemsWritten.Command.make({ importId, ...written })),
    Story.then(life, ItemsWritten.Event.make(written)),
    Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
    Story.then(life, ImportTakenBack.Event.make({ change: 2, by, since: 0, ...reversed })),
    Story.call(ImportMailer.send, {
      organizationId,
      to: O.getOrThrow(editor),
      key: `Import/${importId}/4`,
      notice: ImportNotice.cases.ImportTakenBack.make(reversed)
    }),
    Story.succeed(ImportMailer.send, accepted)
  )
)
it.effect("redelivering the very same trigger gives the sender the same key", () => {
  const twice = MailOnConfirm.toLayer(
    Effect.map(MailOnConfirm, (handle) => (trigger) => handle(trigger).pipe(Effect.andThen(handle(trigger))))
  ).pipe(Layer.provide(resolveImport))
  return Story.make(ImportNotices, { layer: twice, stub: [ImportMailer] })(...confirmation, ...notice, ...notice)
})
it.effect("skips an import when the member cannot be resolved in that organization", () =>
  Story.make(ImportNotices, { layer: mailOnConfirm(() => Effect.succeedNone), stub: [ImportMailer] })(...confirmation)
)
