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

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { Mailer, Notice } from "./Mailer.external.ts"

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
  }) => Effect.Effect<O.Option<AccountEmail>, StorageUnavailable>
) =>
  MailOnConfirm.toLayer(
    Effect.gen(function* () {
      const imports = yield* Import
      const mailer = yield* Mailer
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
            notice: Notice.cases.ImportIn.make({ created, updated, already, notImported })
          })
        } else {
          const { removed, restored, kept, keptReplaced } = event
          yield* mailer.send({
            ...delivery,
            notice: Notice.cases.ImportTakenBack.make({ removed, restored, kept, keptReplaced })
          })
        }
      })
    })
  )
