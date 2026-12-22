/**
 * Notify the person who confirmed or took back an import.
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
import { Import } from "./Import.aggregate.ts"
import * as ImportState from "./Import.state.ts"
import { ImportMailer } from "./ImportMailer.external.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"
import { ImportNotice } from "./values/ImportNotice.value.ts"

/**
 * Send a private notice about a confirmation or its reversal
 *
 * **Details**
 *
 * Both events use the stream and their own sequence. A redelivery keeps the same key, and the
 * correction cannot be mistaken for a retry of the confirmation.
 *
 * @category models
 */
export class MailOnConfirm extends Domain.Policy(
  "MailOnConfirm",
  { from: Import, on: [ImportConfirmed.Event, ImportTakenBack.Event] },
  $I.named("MailOnConfirm", { description: "Send a private notice about a confirmation or its reversal" })
) {}

/**
 * Look up the acting member in the import's organization before passing the event counts to the sender.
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
      const imports = yield* Import
      const mailer = yield* ImportMailer
      return Effect.fn("MailOnConfirm.deliver")(function* ({
        source,
        event,
        envelope
      }: TriggerOf<typeof MailOnConfirm>): Effect.fn.Return<void, never, RuntimeContext> {
        const state = yield* imports.get(source)
        if (ImportState.guards.Unstaged(state)) return
        const scope = O.all({
          organizationId: OrganizationId.decodeOption(state.organizationId),
          memberId: MemberId.decodeOption(event.by)
        })
        if (O.isNone(scope)) return
        const address = yield* addressOf(scope.value).pipe(storageInBackground)
        if (O.isNone(address)) return
        const delivery = {
          organizationId: scope.value.organizationId,
          to: address.value,
          key: `${envelope.stream}/${envelope.seq}`
        }
        if (ImportConfirmed.Event.is(event)) {
          const { created, updated, already, notImported } = event
          yield* mailer.send({
            ...delivery,
            notice: ImportNotice.cases.ImportIn.make({ created, updated, already, notImported })
          })
        } else {
          const { removed, restored, kept, keptReplaced } = event
          yield* mailer.send({
            ...delivery,
            notice: ImportNotice.cases.ImportTakenBack.make({ removed, restored, kept, keptReplaced })
          })
        }
      })
    })
  )
