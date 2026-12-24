/**
 * Notify the account named by an accepted member addition.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import { storageInBackground } from "@inventory/kernel/Storage"

import { Organization } from "../Organization/Organization.aggregate.ts"
import * as JoinCounted from "../Organization/events/JoinCounted.event.ts"
import { $I } from "../internal/identity.ts"
import { Mailer } from "./Mailer.external.ts"

/**
 * Notify an account that an administrator added it to an organization
 *
 * **Details**
 *
 * The organization records a join only for a new addition. Founding also records a MemberJoined event
 * on the member, so using that event instead would notify the founder too.
 *
 * @category models
 */
export class MailOnAdd extends Domain.Policy(
  "MailOnAdd",
  { from: Organization, on: [JoinCounted.Event] },
  $I.named("MailOnAdd", { description: "Notify an account that an administrator added it to an organization" })
) {}

/**
 * Resolve the added member in their own organization and skip one who has no address there.
 *
 * @see {@link MailOnAdd} for the event that causes this call
 * @category layers
 */
export const MailOnAddLive = MailOnAdd.toLayer(
  Effect.gen(function* () {
    const mailer = yield* Mailer
    const recipients = yield* NoticeRecipients
    return Effect.fn("MailOnAdd.added")(function* ({
      source,
      event,
      envelope
    }: TriggerOf<typeof MailOnAdd>): Effect.fn.Return<void, never, Effect.Services<ReturnType<typeof mailer.added>>> {
      const organizationId = source.id
      const recipient = yield* recipients
        .recipientOf({ organizationId, memberId: event.memberId })
        .pipe(storageInBackground)
      if (O.isNone(recipient)) return
      yield* mailer.added({
        to: recipient.value.email,
        organizationId,
        organizationName: recipient.value.organizationName,
        role: event.role,
        by: event.by,
        key: `${envelope.stream}/${envelope.seq}`
      })
    })
  })
)
