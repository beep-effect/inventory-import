/**
 * Notify the confirmer when the items have been written or taken back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import type { Email } from "@beep/schema/Email"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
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
 * Both events use the stream and their own sequence. A redelivery keeps the same key, and the
 * correction cannot be mistaken for a retry of the confirmation.
 *
 * decision: 2026-12-23-the-confirmer-receives-the-import-correction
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
  readonly by: string
  readonly notice: ImportNotice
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
        by: pressed.by,
        notice: ImportNotice.cases.ImportIn.make({
          created: event.created,
          updated: event.updated,
          already: pressed.already + (pressed.created - event.created),
          notImported: pressed.notImported + (pressed.updated - event.updated)
        })
      }))
    )
  }
  const { removed, restored, kept, keptReplaced } = event
  return O.filter(state.correction, (pressed) => pressed.takeBack === event.takeBack).pipe(
    O.map(({ by }) => ({
      organizationId,
      by,
      notice: ImportNotice.cases.ImportTakenBack.make({ removed, restored, kept, keptReplaced })
    }))
  )
}

/**
 * Resolve the confirmer in the import's organization at delivery and send the final counts.
 *
 * @see {@link MailOnConfirm} for the two events
 * @category layers
 */
export const mailOnConfirm = (
  addressOf: (scope: {
    readonly organizationId: OrganizationId
    readonly memberId: MemberId
  }) => Effect.Effect<O.Option<Email>, StorageUnavailable>
) =>
  MailOnConfirm.toLayer(
    Effect.gen(function* () {
      const mailer = yield* ImportMailer
      return Effect.fn("MailOnConfirm.deliver")(function* (
        trigger: TriggerOf<typeof MailOnConfirm>
      ): Effect.fn.Return<void, never, RuntimeContext> {
        const recipient = noticeOf(trigger)
        if (O.isNone(recipient)) return
        const scope = O.all({
          organizationId: OrganizationId.decodeOption(recipient.value.organizationId),
          memberId: MemberId.decodeOption(recipient.value.by)
        })
        if (O.isNone(scope)) return
        const address = yield* addressOf(scope.value).pipe(storageInBackground)
        if (O.isNone(address)) return
        const { stream, seq } = trigger.envelope
        yield* mailer.send({
          organizationId: scope.value.organizationId,
          to: address.value,
          key: `${stream}/${seq}`,
          notice: recipient.value.notice
        })
      })
    })
  )
