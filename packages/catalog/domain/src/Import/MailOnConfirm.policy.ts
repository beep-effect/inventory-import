/**
 * Notify the confirmer of a completed write and every affected confirmer of a completed take-back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import { storageInBackground } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { ImportMailer } from "./ImportMailer.external.ts"
import { ImportNoticeRecipient } from "./ImportNoticeRecipient.view.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"
import { ImportNotice } from "./values/ImportNotice.value.ts"

/**
 * Send a private notice about a confirmation or its reversal
 *
 * **Details**
 *
 * A written plan has one recipient. A take-back can reverse several members' plans, so each
 * correction key includes the member id as well as the stream and sequence. A retry keeps each key.
 *
 * decision: 2026-12-23-the-confirmer-receives-the-import-correction
 * decision: 2026-12-24-a-departed-member-gets-no-import-mail
 *
 * @category models
 */
export class MailOnConfirm extends Domain.Policy(
  "MailOnConfirm",
  { from: ImportNoticeRecipient, on: [ItemsWritten.Event, ItemsTakenBack.Event] },
  $I.named("MailOnConfirm", { description: "Send a private notice about a confirmation or its reversal" })
) {}

// Use the press attached to this completion. A later read of the aggregate can already see another plan.
const noticeOf = ({
  state: source,
  event
}: TriggerOf<typeof MailOnConfirm>): O.Option<{
  readonly organizationId: string
  readonly copies: ReadonlyArray<{ readonly by: string; readonly notice: ImportNotice }>
}> => {
  const recipient = O.fromNullOr(source)
  if (O.isNone(recipient)) return O.none()
  const state = recipient.value
  if (O.isNone(state.organizationId)) return O.none()
  const organizationId = state.organizationId.value
  if (ItemsWritten.Event.is(event)) {
    return O.filter(state.confirmation, (pressed) => pressed.plan === event.plan).pipe(
      O.map((pressed) => ({
        organizationId,
        copies: [
          {
            by: pressed.by,
            notice: ImportNotice.cases.ImportIn.make({
              created: event.created,
              updated: event.updated,
              already: pressed.already + (pressed.created - event.created),
              notImported: pressed.notImported + (pressed.updated - event.updated)
            })
          }
        ]
      }))
    )
  }
  const { removed, restored, kept, keptReplaced } = event
  return O.filter(state.correction, (pressed) => pressed.takeBack === event.takeBack).pipe(
    O.map(({ confirmers }) => ({
      organizationId,
      copies: A.map(confirmers, ({ by, at }) => ({
        by,
        notice: ImportNotice.cases.ImportTakenBack.make({ confirmedAt: at, removed, restored, kept, keptReplaced })
      }))
    }))
  )
}

/**
 * Resolve each confirmer in the import's organization at delivery and send the final counts.
 *
 * @see {@link MailOnConfirm} for the two events
 * @category layers
 */
export const MailOnConfirmLive = MailOnConfirm.toLayer(
  Effect.gen(function* () {
    const mailer = yield* ImportMailer
    const recipients = yield* NoticeRecipients
    return Effect.fn("MailOnConfirm.deliver")(function* (
      trigger: TriggerOf<typeof MailOnConfirm>
    ): Effect.fn.Return<void, never, RuntimeContext> {
      const due = noticeOf(trigger)
      if (O.isNone(due)) return
      const organizationId = OrganizationId.decodeOption(due.value.organizationId)
      if (O.isNone(organizationId)) return
      const { stream, seq } = trigger.envelope
      const eventKey = `${stream}/${seq}`
      const send = Effect.fnUntraced(function* ({
        by,
        notice
      }: (typeof due.value.copies)[number]): Effect.fn.Return<void, never, RuntimeContext> {
        const memberId = MemberId.decodeOption(by)
        if (O.isNone(memberId)) return
        const recipient = yield* recipients
          .recipientOf({ organizationId: organizationId.value, memberId: memberId.value })
          .pipe(storageInBackground)
        if (O.isNone(recipient)) return
        yield* mailer.send({
          organizationId: organizationId.value,
          organizationName: recipient.value.organizationName,
          to: recipient.value.email,
          key: ImportNotice.guards.ImportTakenBack(notice) ? `${eventKey}/${memberId.value}` : eventKey,
          notice
        })
      })
      // Try everyone even when one recipient lookup or send fails. Fail the delivery afterwards
      // so the host retries it with the same keys for everyone who already received their copy.
      const attempts = yield* Effect.forEach(due.value.copies, (copy) => Effect.exit(send(copy)), { concurrency: 1 })
      yield* Exit.asVoidAll(attempts)
    })
  })
)
